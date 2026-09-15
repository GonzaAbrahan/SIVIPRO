import {safeDownloadName} from "@/lib/request-policy.mjs";
import {api} from "@/lib/api";
import {get} from "@vercel/blob";
import {eq} from "drizzle-orm";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {documentos,recepciones} from "@/lib/schema";
export const runtime="nodejs";
async function handleGET(_req:Request,{params}:{params:Promise<{id:string}>}){const access=await requireRoles(["administrador","bascula","tecnico","tesoreria","consejo","socio"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});const {id}=await params;const [doc]=await getDb().select().from(documentos).where(eq(documentos.id,id)).limit(1);if(!doc)return Response.json({error:"Documento no encontrado"},{status:404});if(access.usuario.rol==="socio"){if(!access.usuario.productorId||!doc.recepcionId)return Response.json({error:"Documento no autorizado"},{status:403});const [receipt]=await getDb().select({productorId:recepciones.productorId}).from(recepciones).where(eq(recepciones.id,doc.recepcionId)).limit(1);if(!receipt||receipt.productorId!==access.usuario.productorId)return Response.json({error:"Documento no autorizado"},{status:403})}const result=await get(doc.url,{access:"private",useCache:false});if(!result||result.statusCode!==200)return Response.json({error:"Archivo no disponible"},{status:404});return new Response(result.stream,{headers:{"Content-Type":result.blob.contentType||doc.tipoMime||"application/octet-stream","Content-Disposition":`attachment; filename="${safeDownloadName(doc.nombre)}"`,"X-Content-Type-Options":"nosniff","Cache-Control":"private, no-store"}})}


export const GET=api(handleGET);
