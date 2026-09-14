import {eq} from "drizzle-orm";
import {z} from "zod";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {auditoria,fincas,productores} from "@/lib/schema";
export const runtime="nodejs";
const input=z.object({
 productorId:z.string().uuid(),codigo:z.string().min(1).max(40),nombre:z.string().min(2).max(180),
 domicilio:z.string().max(1000).optional(),distrito:z.string().max(100).optional(),
 departamento:z.string().max(100).optional(),provincia:z.string().max(100).optional(),
 superficieTotal:z.string().optional(),superficieVid:z.string().optional(),superficieFrutales:z.string().optional(),
 latitud:z.string().optional(),longitud:z.string().optional(),riego:z.string().max(80).optional()
});
export async function GET(){
 const access=await requireRoles(["administrador","tecnico","bascula","tesoreria","consejo"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 return Response.json(await getDb().select().from(fincas));
}
export async function POST(req:Request){
 const access=await requireRoles(["administrador","tecnico"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 try{
  const data=input.parse(await req.json());const db=getDb();
  const [owner]=await db.select({id:productores.id}).from(productores).where(eq(productores.id,data.productorId)).limit(1);
  if(!owner)return Response.json({error:"El productor seleccionado no existe"},{status:409});
  const [created]=await db.insert(fincas).values(data).returning();
  await db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"fincas",entidadId:created.id,accion:"alta",despues:created});
  return Response.json(created,{status:201});
 }catch(error){console.error("[fincas] create failed",error);return Response.json({error:"No se pudo guardar la finca"},{status:400});}
}
