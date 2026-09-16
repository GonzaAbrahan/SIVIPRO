import {api} from "@/lib/api";
import {asc,eq} from "drizzle-orm";
import {NextResponse} from "next/server";
import {getDb} from "@/lib/db";
import {productos} from "@/lib/schema";

export const runtime="nodejs";

async function handleGET(){
 try{
  const rows=await getDb().select({
   id:productos.id,sku:productos.sku,slug:productos.slug,marca:productos.marca,nombre:productos.nombre,
   descripcion:productos.descripcion,categoria:productos.categoria,presentacion:productos.presentacion,
   precioCentavos:productos.precioCentavos,stock:productos.stock,imagenUrl:productos.imagenUrl,destacado:productos.destacado,origenUrl:productos.origenUrl,disponibilidadExterna:productos.disponibilidadExterna,sincronizadoEn:productos.sincronizadoEn
  }).from(productos).where(eq(productos.publicado,true)).orderBy(asc(productos.marca),asc(productos.nombre));
  return NextResponse.json({productos:rows});
 }catch(error){
  console.error("tienda_productos_get_error");
  return NextResponse.json({error:"No fue posible consultar el catálogo."},{status:503});
 }
}


export const GET=api(handleGET);
