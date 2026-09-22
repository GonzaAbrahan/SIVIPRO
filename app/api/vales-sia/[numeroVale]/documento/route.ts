import {safeDownloadName} from "@/lib/request-policy.mjs";
import {api} from "@/lib/api";
import {get} from "@vercel/blob";
import {eq} from "drizzle-orm";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {productores,valesSiaDocumentos} from "@/lib/schema";

export const runtime="nodejs";
const allRoles=["administrador","bascula","tecnico","tesoreria","consejo","socio"] as const;
const digits=(value:string|null|undefined)=>(value||"").replace(/\D/g,"");

async function handleGET(_request:Request,{params}:{params:Promise<{numeroVale:string}>}){
 const access=await requireRoles([...allRoles]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const {numeroVale}=await params;
 const db=getDb();
 const [documento]=await db.select().from(valesSiaDocumentos).where(eq(valesSiaDocumentos.numeroVale,numeroVale)).limit(1);
 if(!documento)return Response.json({error:"El vale todavía no tiene un PDF asociado."},{status:404});
 if(access.usuario.rol==="socio"){
  if(!access.usuario.productorId)return Response.json({error:"Documento no autorizado"},{status:403});
  const [productor]=await db.select({cuit:productores.cuit}).from(productores).where(eq(productores.id,access.usuario.productorId)).limit(1);
  if(!productor?.cuit||digits(productor.cuit)!==digits(documento.productorCuit))return Response.json({error:"Documento no autorizado"},{status:403});
 }
 const result=await get(documento.blobPath,{access:"private",useCache:false});
 if(!result||result.statusCode!==200)return Response.json({error:"Archivo no disponible"},{status:404});
 return new Response(result.stream,{headers:{
  "Content-Type":"application/pdf",
  "Content-Disposition":`inline; filename="${safeDownloadName(documento.nombre)}"`,
  "X-Content-Type-Options":"nosniff",
  "Cache-Control":"private, no-store"
 }});
}

export const GET=api(handleGET);
