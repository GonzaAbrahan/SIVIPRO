import {desc,eq} from "drizzle-orm";
import {z} from "zod";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {auditoria,fincas,productores,recepciones} from "@/lib/schema";
export const runtime="nodejs";
const input=z.object({
 productorId:z.string().uuid(),fincaId:z.string().uuid().nullable().optional(),oblea:z.string().max(50).optional(),
 numeroVale:z.string().min(1).max(50),fechaHora:z.coerce.date(),variedad:z.string().min(2).max(100),
 codigoVariedad:z.string().max(30).optional(),organica:z.boolean().default(false),
 pesoBruto:z.number().int().positive(),tara:z.number().int().nonnegative(),tenorAzucar:z.string().optional(),
 patente:z.string().max(20).optional(),modeloVehiculo:z.string().max(60).optional(),
 conductor:z.string().max(180).optional(),tipoCosecha:z.string().max(50).optional(),
 modalidad:z.string().max(50).optional(),observaciones:z.string().max(2000).optional()
}).refine(v=>v.pesoBruto>v.tara,{message:"El peso bruto debe ser mayor que la tara"});
export async function GET(){
 const access=await requireRoles(["administrador","bascula","tecnico","tesoreria","consejo"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 return Response.json(await getDb().select({id:recepciones.id,productorId:recepciones.productorId,productor:productores.nombre,fincaId:recepciones.fincaId,finca:fincas.nombre,oblea:recepciones.oblea,numeroVale:recepciones.numeroVale,fechaHora:recepciones.fechaHora,variedad:recepciones.variedad,pesoBruto:recepciones.pesoBruto,tara:recepciones.tara,pesoNeto:recepciones.pesoNeto,tenorAzucar:recepciones.tenorAzucar,tipoCosecha:recepciones.tipoCosecha,modalidad:recepciones.modalidad}).from(recepciones).innerJoin(productores,eq(recepciones.productorId,productores.id)).leftJoin(fincas,eq(recepciones.fincaId,fincas.id)).orderBy(desc(recepciones.fechaHora)));
}
export async function POST(req:Request){
 const access=await requireRoles(["administrador","bascula"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 try{
  const parsed=input.parse(await req.json());const db=getDb();
  const [owner]=await db.select({id:productores.id}).from(productores).where(eq(productores.id,parsed.productorId)).limit(1);
  if(!owner)return Response.json({error:"El productor seleccionado no existe"},{status:409});
  if(parsed.fincaId){const [farm]=await db.select({id:fincas.id,productorId:fincas.productorId}).from(fincas).where(eq(fincas.id,parsed.fincaId)).limit(1);if(!farm||farm.productorId!==parsed.productorId)return Response.json({error:"La finca no pertenece al productor"},{status:409});}
  const [created]=await db.insert(recepciones).values({...parsed,pesoNeto:parsed.pesoBruto-parsed.tara}).returning();
  await db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"recepciones",entidadId:created.id,accion:"alta",despues:created});
  return Response.json(created,{status:201});
 }catch(error){console.error("[recepciones] create failed",error);return Response.json({error:"No se pudo guardar la recepción"},{status:400});}
}
