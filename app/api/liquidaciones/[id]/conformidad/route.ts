import {api} from "@/lib/api";
import {eq} from "drizzle-orm";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {auditoria,liquidacionesSia} from "@/lib/schema";

export const runtime="nodejs";

async function handlePATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const access=await requireRoles(["socio"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 if(!access.usuario.productorId)return Response.json({error:"Tu cuenta no está vinculada a un productor."},{status:409});
 const body=await request.json().catch(()=>null) as {estado?:string;observacion?:string}|null;
 if(body?.estado!=="conforme"&&body?.estado!=="observado")return Response.json({error:"Estado de conformidad inválido."},{status:400});
 const observacion=(body.observacion||"").trim().slice(0,1000);
 if(body.estado==="observado"&&!observacion)return Response.json({error:"Indica el motivo de la observación."},{status:400});
 const {id}=await params,db=getDb();
 const [liquidacion]=await db.select().from(liquidacionesSia).where(eq(liquidacionesSia.id,id)).limit(1);
 if(!liquidacion||liquidacion.productorId!==access.usuario.productorId)return Response.json({error:"Liquidación no encontrada o no autorizada."},{status:404});
 const ahora=new Date();
 const [actualizada]=await db.update(liquidacionesSia).set({estadoConformidad:body.estado,observacion:body.estado==="observado"?observacion:null,revisadoPor:access.usuario.proveedorId,revisadoEn:ahora,actualizadoEn:ahora}).where(eq(liquidacionesSia.id,id)).returning({id:liquidacionesSia.id,estadoConformidad:liquidacionesSia.estadoConformidad,observacion:liquidacionesSia.observacion,revisadoEn:liquidacionesSia.revisadoEn});
 await db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"liquidaciones_sia",entidadId:liquidacion.id,accion:"conformidad",antes:{estado:liquidacion.estadoConformidad,observacion:liquidacion.observacion},despues:{estado:body.estado,observacion:body.estado==="observado"?observacion:null}});
 return Response.json(actualizada);
}

export const PATCH=api(handlePATCH);
