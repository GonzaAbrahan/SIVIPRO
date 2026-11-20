import {api} from "@/lib/api";
import {requireRoles} from "@/lib/authz";
import { getDb } from "@/lib/db";
import { auditoria,productores } from "@/lib/schema";
import { z } from "zod";
export const runtime="nodejs";
const input=z.object({numeroSocio:z.string().max(30).optional(),nombre:z.string().trim().min(2).max(180),cuit:z.string().regex(/^(?:\d{11}|\d{2}-\d{8}-\d)$/),inv:z.string().max(40).optional(),telefono:z.string().max(50).optional(),whatsappOptIn:z.boolean().optional().default(false),email:z.string().email().max(180).optional(),domicilio:z.string().max(1000).optional()});
async function handleGET(){const access=await requireRoles(["administrador","tecnico","bascula","tesoreria","consejo"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});return Response.json(await getDb().select().from(productores));}
async function handlePOST(req:Request){const access=await requireRoles(["administrador","tecnico"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});try{const data=input.parse(await req.json());const id=crypto.randomUUID();const [[created]]=await getDb().batch([getDb().insert(productores).values({...data,whatsappOptInAt:data.whatsappOptIn?new Date():null,id}).returning(),getDb().insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"productores",entidadId:id,accion:"alta",despues:data})]);return Response.json(created,{status:201});}catch(error){console.error("[productores] create failed");return Response.json({error:"No se pudo guardar el productor"},{status:400});}}


export const GET=api(handleGET);
export const POST=api(handlePOST);
