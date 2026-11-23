import {get} from "@vercel/blob";
import {eq} from "drizzle-orm";
import {safeDownloadName} from "@/lib/request-policy.mjs";
import {api} from "@/lib/api";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {liquidacionesDocumentos} from "@/lib/schema";
export const runtime="nodejs";
export const GET=api(async(_request:Request,{params}:{params:Promise<{id:string}>})=>{
 const a=await requireRoles(["administrador","tesoreria","consejo","socio"]);if(!a.ok)return Response.json({error:a.error},{status:a.status});
 const {id}=await params,[doc]=await getDb().select().from(liquidacionesDocumentos).where(eq(liquidacionesDocumentos.id,id)).limit(1);
 if(!doc)return Response.json({error:"Comprobante no encontrado."},{status:404});
 if(a.usuario.rol==="socio"&&doc.productorId!==a.usuario.productorId)return Response.json({error:"Documento no autorizado."},{status:403});
 const result=await get(doc.blobPath,{access:"private",useCache:false});if(!result||result.statusCode!==200)return Response.json({error:"Archivo no disponible."},{status:404});
 return new Response(result.stream,{headers:{"Content-Type":"application/pdf","Content-Disposition":`inline; filename="${safeDownloadName(doc.nombreArchivo)}"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
});
