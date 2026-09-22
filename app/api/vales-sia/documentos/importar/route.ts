import {createHash} from "node:crypto";
import {fileSignatureMatches} from "@/lib/request-policy.mjs";
import {api} from "@/lib/api";
import {del,put} from "@vercel/blob";
import {eq} from "drizzle-orm";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {auditoria,valesSia,valesSiaDocumentos} from "@/lib/schema";

export const runtime="nodejs";
const digits=(value:string)=>(value||"").replace(/\D/g,"");

async function handlePOST(request:Request){
 const access=await requireRoles(["administrador"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const form=await request.formData();
 const file=form.get("file"),numeroVale=String(form.get("numeroVale")||"").trim(),oblea=String(form.get("oblea")||"").trim(),productorCuit=digits(String(form.get("productorCuit")||""));
 if(!(file instanceof File)||!numeroVale||!oblea||productorCuit.length<11)return Response.json({error:"Datos del PDF incompletos."},{status:400});
 if(file.type!=="application/pdf"||file.size===0||file.size>3*1024*1024)return Response.json({error:"El archivo debe ser un PDF de hasta 3 MB."},{status:415});
 const bytes=Buffer.from(await file.arrayBuffer());
 if(!fileSignatureMatches(bytes.slice(0,16),"application/pdf"))return Response.json({error:"El contenido no es un PDF válido."},{status:415});
 const db=getDb();
 const [[vale],[existing]]=await Promise.all([
  db.select({obleaInv:valesSia.obleaInv}).from(valesSia).where(eq(valesSia.numeroVale,numeroVale)).limit(1),
  db.select({id:valesSiaDocumentos.id}).from(valesSiaDocumentos).where(eq(valesSiaDocumentos.numeroVale,numeroVale)).limit(1)
 ]);
 if(!vale)return Response.json({error:"El vale no existe en el histórico SIA."},{status:404});
 if(vale.obleaInv!==oblea)return Response.json({error:"La oblea del PDF no coincide con el vale."},{status:409});
 if(existing)return Response.json({status:"existente",numeroVale});
 const sha256=createHash("sha256").update(bytes).digest("hex"),nombre=`vale-${numeroVale}.pdf`;
 const blob=await put(`vales-sia/2026/vale-${numeroVale}-oblea-${oblea}.pdf`,bytes,{access:"private",addRandomSuffix:false,allowOverwrite:false,contentType:"application/pdf"});
 let stored=false;
 try{
  const documentId=crypto.randomUUID();
  const [[created]]=await db.batch([
   db.insert(valesSiaDocumentos).values({id:documentId,numeroVale,obleaInv:oblea,productorCuit,nombre,blobPath:blob.pathname,sha256,tipoMime:"application/pdf"}).returning({id:valesSiaDocumentos.id,numeroVale:valesSiaDocumentos.numeroVale}),
   db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"vales_sia_documentos",entidadId:documentId,accion:"alta",despues:{numeroVale,oblea,tamano:file.size}})
  ]);
  stored=true;
  return Response.json({status:"importado",...created},{status:201});
 }finally{if(!stored)await del(blob.pathname).catch(()=>console.error("[vales-sia] cleanup required"))}
}

export const POST=api(handlePOST);
