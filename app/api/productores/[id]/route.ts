import {api} from "@/lib/api";
import {eq} from "drizzle-orm";
import {z} from "zod";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {auditoria,productores} from "@/lib/schema";

export const runtime="nodejs";

const changes=z.object({
 numeroSocio:z.string().max(30).nullable().optional(),
 nombre:z.string().min(2).max(180).optional(),
 cuit:z.string().min(11).max(13).optional(),
 inv:z.string().max(40).nullable().optional(),
 telefono:z.string().max(50).nullable().optional(),
 whatsappOptIn:z.boolean().optional(),
 email:z.string().email().max(180).nullable().optional(),
 domicilio:z.string().max(1000).nullable().optional(),
 estado:z.enum(["activo","inactivo"]).optional()
}).refine(value=>Object.keys(value).length>0,"No hay cambios");

async function handlePATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 const access=await requireRoles(["administrador","tecnico"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 try{
  const {id}=await params;
  const data=changes.parse(await req.json());
  const db=getDb();
  const [before]=await db.select().from(productores).where(eq(productores.id,id)).limit(1);
  if(!before)return Response.json({error:"Productor no encontrado"},{status:404});
  const [[updated]]=await db.batch([db.update(productores).set({...data,whatsappOptInAt:data.whatsappOptIn===undefined?undefined:data.whatsappOptIn?new Date():null,actualizadoEn:new Date()}).where(eq(productores.id,id)).returning(),db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"productores",entidadId:id,accion:data.estado==="inactivo"?"baja_logica":"modificacion",antes:before,despues:data})]);
  return Response.json(updated);
 }catch(error){
  console.error("[productores] update failed");
  return Response.json({error:"No se pudo actualizar el productor"},{status:400});
 }
}

async function handleDELETE(_req:Request,{params}:{params:Promise<{id:string}>}){
 const access=await requireRoles(["administrador"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const {id}=await params;
 const db=getDb();
 const [before]=await db.select().from(productores).where(eq(productores.id,id)).limit(1);
 if(!before)return Response.json({error:"Productor no encontrado"},{status:404});
 if(before.estado==="inactivo")return Response.json(before);
 const [[updated]]=await db.batch([db.update(productores).set({estado:"inactivo",actualizadoEn:new Date()}).where(eq(productores.id,id)).returning(),db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"productores",entidadId:id,accion:"baja_logica",antes:before,despues:{estado:"inactivo"}})]);
 return Response.json(updated);
}


export const PATCH=api(handlePATCH);
export const DELETE=api(handleDELETE);
