import {auth} from "@clerk/nextjs/server";
import { getDb } from "@/lib/db";
import { auditoria,productores } from "@/lib/schema";
import { z } from "zod";
export const runtime="nodejs";
const input=z.object({numeroSocio:z.string().optional(),nombre:z.string().min(2),cuit:z.string().min(11),inv:z.string().optional(),telefono:z.string().optional(),email:z.string().email().optional(),domicilio:z.string().optional()});
export async function GET(){const {userId}=await auth();if(!userId)return Response.json({error:"No autorizado"},{status:401});return Response.json(await getDb().select().from(productores));}
export async function POST(req:Request){const {userId}=await auth();if(!userId)return Response.json({error:"No autorizado"},{status:401});try{const data=input.parse(await req.json());const [created]=await getDb().insert(productores).values(data).returning();await getDb().insert(auditoria).values({entidad:"productores",entidadId:created.id,accion:"alta",despues:created});return Response.json(created,{status:201});}catch(error){console.error("[productores] create failed",error);return Response.json({error:"No se pudo guardar el productor"},{status:400});}}
