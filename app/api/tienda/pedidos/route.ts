import {api} from "@/lib/api";
import {inArray} from "drizzle-orm";
import {NextResponse} from "next/server";
import {z} from "zod";
import {getDb} from "@/lib/db";
import {pedidoItems,pedidos,productos} from "@/lib/schema";

export const runtime="nodejs";

const orderSchema=z.object({
 clienteNombre:z.string().trim().min(3).max(180),
 clienteEmail:z.string().trim().email().max(180),
 clienteTelefono:z.string().trim().min(6).max(50),
 localidad:z.string().trim().min(2).max(120),
 domicilio:z.string().trim().max(500).optional(),
 observaciones:z.string().trim().max(1000).optional(),
 items:z.array(z.object({productoId:z.string().uuid(),cantidad:z.number().int().min(1).max(99)})).min(1).max(40)
});

async function handlePOST(request:Request){
 try{
  const parsed=orderSchema.safeParse(await request.json());
  if(!parsed.success)return NextResponse.json({error:"Datos del pedido inválidos.",detalles:parsed.error.flatten()},{status:400});
  const {items,...customer}=parsed.data;
  const quantities=new Map<string,number>();
  for(const item of items)quantities.set(item.productoId,(quantities.get(item.productoId)??0)+item.cantidad);
  const db=getDb();
  const rows=await db.select().from(productos).where(inArray(productos.id,[...quantities.keys()]));
  if(rows.length!==quantities.size)return NextResponse.json({error:"Uno o más productos no existen."},{status:409});
  for(const product of rows){
   const quantity=quantities.get(product.id)!;
   if(!product.publicado||product.precioCentavos===null)return NextResponse.json({error:`El producto ${product.nombre} no está habilitado para venta.`},{status:409});
   if(product.stock<quantity)return NextResponse.json({error:`Stock insuficiente para ${product.nombre}.`},{status:409});
  }
  const subtotal=rows.reduce((sum,p)=>sum+(p.precioCentavos??0)*quantities.get(p.id)!,0);
  const numero=`PED-${new Date().toISOString().slice(0,10).replaceAll("-","")}-${crypto.randomUUID().slice(0,8).toUpperCase()}`;
  const created=await db.transaction(async tx=>{
   const [order]=await tx.insert(pedidos).values({
    numero,estado:"pendiente_pago",clienteNombre:customer.clienteNombre,clienteEmail:customer.clienteEmail,
    clienteTelefono:customer.clienteTelefono,localidad:customer.localidad,domicilio:customer.domicilio,
    observaciones:customer.observaciones,subtotalCentavos:subtotal,totalCentavos:subtotal
   }).returning({id:pedidos.id,numero:pedidos.numero,estado:pedidos.estado,totalCentavos:pedidos.totalCentavos});
   await tx.insert(pedidoItems).values(rows.map(p=>({
    pedidoId:order.id,productoId:p.id,sku:p.sku,nombre:p.nombre,cantidad:quantities.get(p.id)!,
    precioUnitarioCentavos:p.precioCentavos!,subtotalCentavos:p.precioCentavos!*quantities.get(p.id)!
   })));
   return order;
  });
  return NextResponse.json({pedido:created},{status:201});
 }catch(error){
  console.error("tienda_pedidos_post_error");
  return NextResponse.json({error:"No fue posible crear el pedido."},{status:500});
 }
}


export const POST=api(handlePOST);
