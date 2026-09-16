import {fileSignatureMatches,safeDownloadName} from "@/lib/request-policy.mjs";
import {api} from "@/lib/api";
import {put,del} from "@vercel/blob";
import {eq} from "drizzle-orm";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {auditoria,documentos,recepciones} from "@/lib/schema";
export const runtime="nodejs";
const allowed=new Set(["image/jpeg","image/png","image/webp","application/pdf"]);
async function handleGET(_req:Request,{params}:{params:Promise<{id:string}>}){const access=await requireRoles(["administrador","bascula","tecnico","tesoreria","consejo"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});const {id}=await params;return Response.json(await getDb().select({id:documentos.id,nombre:documentos.nombre,tipoMime:documentos.tipoMime,creadoEn:documentos.creadoEn}).from(documentos).where(eq(documentos.recepcionId,id)))}
async function handlePOST(req:Request,{params}:{params:Promise<{id:string}>}){const access=await requireRoles(["administrador","bascula"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});try{const {id}=await params;const db=getDb();const [receipt]=await db.select({id:recepciones.id}).from(recepciones).where(eq(recepciones.id,id)).limit(1);if(!receipt)return Response.json({error:"Recepción no encontrada"},{status:404});const form=await req.formData();const file=form.get("file");if(!(file instanceof File))return Response.json({error:"Seleccione un archivo"},{status:400});if(!allowed.has(file.type))return Response.json({error:"Solo se permiten JPG, PNG, WEBP o PDF"},{status:415});if(file.size===0||file.size>3*1024*1024)return Response.json({error:"El archivo debe contener entre 1 byte y 3 MB"},{status:413});if(!fileSignatureMatches(new Uint8Array(await file.slice(0,16).arrayBuffer()),file.type))return Response.json({error:"El contenido no coincide con el formato del archivo"},{status:415});const safe=safeDownloadName(file.name);const blob=await put(`recepciones/${id}/${safe}`,file,{access:"private",addRandomSuffix:true});let stored=false;try{const documentId=crypto.randomUUID();const [[created]]=await db.batch([db.insert(documentos).values({id:documentId,recepcionId:id,nombre:safe,url:blob.pathname,tipoMime:file.type}).returning(),db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"documentos",entidadId:documentId,accion:"alta",despues:{recepcionId:id,nombre:safe,tipoMime:file.type,tamano:file.size}})]);stored=true;return Response.json({id:created.id,nombre:created.nombre,tipoMime:created.tipoMime},{status:201})}finally{if(!stored)await del(blob.pathname).catch(()=>console.error("[documentos] cleanup required"));}}catch(error){console.error("[documentos] upload failed");return Response.json({error:"No se pudo almacenar el comprobante"},{status:500})}}


export const GET=api(handleGET);
export const POST=api(handlePOST);
