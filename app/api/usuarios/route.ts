import {api} from "@/lib/api";
import {asc,eq} from "drizzle-orm";
import {z} from "zod";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {auditoria,productores,usuarios} from "@/lib/schema";
export const runtime="nodejs";
const changes=z.object({rol:z.enum(["administrador","bascula","tecnico","tesoreria","consejo","socio"]),productorId:z.string().uuid().nullable().optional(),activo:z.boolean().optional()}).refine(v=>v.rol==="socio"?Boolean(v.productorId):true,{message:"El rol productor requiere vincular un productor del padrón"});
async function handleGET(){const access=await requireRoles(["administrador"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});return Response.json(await getDb().select({id:usuarios.id,email:usuarios.email,nombre:usuarios.nombre,rol:usuarios.rol,activo:usuarios.activo,productorId:usuarios.productorId,productor:productores.nombre,ultimoAcceso:usuarios.ultimoAcceso}).from(usuarios).leftJoin(productores,eq(usuarios.productorId,productores.id)).orderBy(asc(usuarios.nombre)))}
async function handlePATCH(req:Request){const access=await requireRoles(["administrador"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});try{const body=await req.json();const id=z.string().uuid().parse(body.id);const data=changes.parse(body);const db=getDb();const [before]=await db.select().from(usuarios).where(eq(usuarios.id,id)).limit(1);if(!before)return Response.json({error:"Usuario no encontrado"},{status:404});if(before.rol==="administrador"&&(data.rol!=="administrador"||data.activo===false))return Response.json({error:"La baja de administradores requiere revisión del responsable del sistema."},{status:409});if(data.rol==="socio"&&data.productorId){const [owner]=await db.select({estado:productores.estado}).from(productores).where(eq(productores.id,data.productorId)).limit(1);if(!owner||owner.estado!=="activo")return Response.json({error:"Seleccione un productor activo"},{status:409});}const productorId=data.rol==="socio"?data.productorId??null:null;const update={rol:data.rol,productorId,activo:data.activo??before.activo,actualizadoEn:new Date()};const [[updated]]=await db.batch([db.update(usuarios).set(update).where(eq(usuarios.id,id)).returning(),db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"usuarios",entidadId:id,accion:"asignacion_permisos",antes:before,despues:update})]);return Response.json(updated)}catch(error){console.error("[usuarios] update failed");return Response.json({error:error instanceof z.ZodError?error.issues[0]?.message:"No se pudo actualizar el usuario"},{status:400})}}


export const GET=api(handleGET);
export const PATCH=api(handlePATCH);
