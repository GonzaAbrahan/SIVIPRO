import {get} from "@vercel/blob";
import {eq} from "drizzle-orm";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {documentos} from "@/lib/schema";
export const runtime="nodejs";
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){const access=await requireRoles(["administrador","bascula","tecnico","tesoreria","consejo","socio"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});const {id}=await params;const [doc]=await getDb().select().from(documentos).where(eq(documentos.id,id)).limit(1);if(!doc)return Response.json({error:"Documento no encontrado"},{status:404});const result=await get(doc.url,{access:"private",useCache:true});if(!result||result.statusCode!==200)return Response.json({error:"Archivo no disponible"},{status:404});return new Response(result.stream,{headers:{"Content-Type":result.blob.contentType||doc.tipoMime||"application/octet-stream","Content-Disposition":`inline; filename="${doc.nombre.replace(/"/g,"")}"`,"X-Content-Type-Options":"nosniff","Cache-Control":"private, max-age=300"}})}
