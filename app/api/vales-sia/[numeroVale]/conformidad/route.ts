import {api} from "@/lib/api";
import {and,eq} from "drizzle-orm";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {auditoria,productores,valesSiaDocumentos} from "@/lib/schema";

export const runtime="nodejs";
const digits=(value:string|null|undefined)=>(value||"").replace(/\D/g,"");

async function handlePATCH(request:Request,{params}:{params:Promise<{numeroVale:string}>}){
 const access=await requireRoles(["socio"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 if(!access.usuario.productorId)return Response.json({error:"Tu cuenta no está vinculada a un productor."},{status:409});
 const body=await request.json().catch(()=>null) as {estado?:string;observacion?:string}|null;
 if(body?.estado!=="conforme"&&body?.estado!=="observado")return Response.json({error:"Estado de conformidad inválido."},{status:400});
 const observacion=(body.observacion||"").trim().slice(0,1000);
 if(body.estado==="observado"&&!observacion)return Response.json({error:"Indica el motivo de la observación."},{status:400});
 const db=getDb();
 const [productor]=await db.select({cuit:productores.cuit}).from(productores).where(eq(productores.id,access.usuario.productorId)).limit(1);
 if(!productor?.cuit)return Response.json({error:"El productor no tiene CUIT registrado."},{status:409});
 const {numeroVale}=await params;
 const [documento]=await db.select().from(valesSiaDocumentos).where(and(eq(valesSiaDocumentos.numeroVale,numeroVale),eq(valesSiaDocumentos.productorCuit,digits(productor.cuit)))).limit(1);
 if(!documento)return Response.json({error:"Vale no encontrado o no autorizado."},{status:404});
 const ahora=new Date();
 const [actualizado]=await db.update(valesSiaDocumentos).set({estadoConformidad:body.estado,observacion:body.estado==="observado"?observacion:null,revisadoPor:access.usuario.proveedorId,revisadoEn:ahora,actualizadoEn:ahora}).where(eq(valesSiaDocumentos.id,documento.id)).returning({numeroVale:valesSiaDocumentos.numeroVale,estadoConformidad:valesSiaDocumentos.estadoConformidad,observacion:valesSiaDocumentos.observacion,revisadoEn:valesSiaDocumentos.revisadoEn});
 await db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"vales_sia_documentos",entidadId:documento.id,accion:"conformidad",antes:{estado:documento.estadoConformidad,observacion:documento.observacion},despues:{estado:body.estado,observacion:body.estado==="observado"?observacion:null}});
 return Response.json(actualizado);
}

export const PATCH=api(handlePATCH);
