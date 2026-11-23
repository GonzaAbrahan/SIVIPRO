import {createHash} from "node:crypto";
import {PDFDocument} from "pdf-lib";
import {put} from "@vercel/blob";
import {and,desc,eq,like} from "drizzle-orm";
import {z} from "zod";
import {api} from "@/lib/api";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {liquidacionesDocumentos,productores} from "@/lib/schema";

export const runtime="nodejs";
const roles=["administrador","tesoreria","consejo","socio"] as const;
export const GET=api(async(request:Request)=>{
 const a=await requireRoles([...roles]);if(!a.ok)return Response.json({error:a.error},{status:a.status});
 if(a.usuario.rol==="socio"&&!a.usuario.productorId)return Response.json({error:"Cuenta no vinculada a un productor."},{status:403});
 const url=new URL(request.url),periodo=url.searchParams.get("periodo")||"",anio=url.searchParams.get("anio")||"",mes=url.searchParams.get("mes")||"",tipo=url.searchParams.get("tipo")||"",productorId=url.searchParams.get("productorId")||"";
 const conditions=[];
 if(a.usuario.rol==="socio")conditions.push(eq(liquidacionesDocumentos.productorId,a.usuario.productorId!));
 else if(productorId)conditions.push(eq(liquidacionesDocumentos.productorId,productorId));
 if(periodo)conditions.push(eq(liquidacionesDocumentos.periodo,periodo));else if(anio&&mes)conditions.push(eq(liquidacionesDocumentos.periodo,anio+mes));else if(anio)conditions.push(like(liquidacionesDocumentos.periodo,anio+"%"));else if(mes)conditions.push(like(liquidacionesDocumentos.periodo,"%"+mes));
 if(tipo)conditions.push(eq(liquidacionesDocumentos.tipoComprobante,tipo));
 const db=getDb(),q=db.select({id:liquidacionesDocumentos.id,productorId:liquidacionesDocumentos.productorId,productor:productores.nombre,tipo:liquidacionesDocumentos.tipoComprobante,boca:liquidacionesDocumentos.boca,numero:liquidacionesDocumentos.numero,periodo:liquidacionesDocumentos.periodo,fechaEmision:liquidacionesDocumentos.fechaEmision,totalCentavos:liquidacionesDocumentos.totalCentavos,nombreArchivo:liquidacionesDocumentos.nombreArchivo,creadoEn:liquidacionesDocumentos.creadoEn}).from(liquidacionesDocumentos).innerJoin(productores,eq(liquidacionesDocumentos.productorId,productores.id)).$dynamic();
 const rows=await q.where(conditions.length?and(...conditions):undefined).orderBy(desc(liquidacionesDocumentos.periodo),desc(liquidacionesDocumentos.numero));
 return Response.json(rows);
});
export const POST=api(async(request:Request)=>{
 const a=await requireRoles(["administrador","tesoreria"]);if(!a.ok)return Response.json({error:a.error},{status:a.status});
 if(!process.env.BLOB_READ_WRITE_TOKEN)return Response.json({error:"Falta configurar el almacenamiento privado de documentos."},{status:503});
 const form=await request.formData(),file=form.get("archivo"),productorId=String(form.get("productorId")||""),tipo=String(form.get("tipo")||""),boca=String(form.get("boca")||"").trim(),numero=String(form.get("numero")||"").trim(),periodo=String(form.get("periodo")||""),fecha=String(form.get("fechaEmision")||""),total=Number(form.get("totalCentavos")||0),paginaOriginal=Number(form.get("paginaOriginal")||1),paginaDuplicado=Number(form.get("paginaDuplicado")||2);
 const valid=z.object({productorId:z.string().uuid(),tipo:z.enum(["36","37"]),boca:z.string().min(1).max(10),numero:z.string().min(1).max(30),periodo:z.string().regex(/^\d{6}$/),fecha:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),total:z.number().int().nonnegative(),paginaOriginal:z.number().int().positive(),paginaDuplicado:z.number().int().positive()}).safeParse({productorId, tipo,boca,numero,periodo,fecha,total,paginaOriginal,paginaDuplicado});
 if(!valid.success||paginaDuplicado<=paginaOriginal||!(file instanceof File))return Response.json({error:"Revisá los datos del comprobante y el PDF."},{status:400});
 if(file.type!=="application/pdf"||file.size<8||file.size>20*1024*1024)return Response.json({error:"El archivo debe ser PDF y no superar 20 MB."},{status:413});
 const sourceBytes=Buffer.from(await file.arrayBuffer());if(sourceBytes.subarray(0,5).toString("ascii")!=="%PDF-")return Response.json({error:"El contenido no es un PDF válido."},{status:415});
 let pdf:PDFDocument;try{pdf=await PDFDocument.load(sourceBytes)}catch{return Response.json({error:"No se pudo leer el PDF."},{status:415})}
 if(paginaDuplicado!==paginaOriginal+1||paginaDuplicado>pdf.getPageCount())return Response.json({error:"Indicá dos páginas consecutivas: ORIGINAL y DUPLICADO."},{status:422});
 const single=await PDFDocument.create(),pages=await single.copyPages(pdf,[paginaOriginal-1,paginaDuplicado-1]);pages.forEach(p=>single.addPage(p));
 const bytes=Buffer.from(await single.save());
 const sha=createHash("sha256").update(bytes).digest("hex"),db=getDb();
 const [producer]=await db.select({id:productores.id}).from(productores).where(eq(productores.id,productorId)).limit(1);if(!producer)return Response.json({error:"Productor inexistente."},{status:404});
 const path=`liquidaciones-originales/${periodo}/${tipo}-${boca}-${numero}-${sha.slice(0,12)}.pdf`;
 const blob=await put(path,bytes,{access:"private",addRandomSuffix:false,contentType:"application/pdf"});
 try{
  const [created]=await db.insert(liquidacionesDocumentos).values({productorId:productorId,tipoComprobante:tipo,boca,numero,periodo,fechaEmision:fecha,totalCentavos:total,blobPath:blob.pathname,sha256:sha,nombreArchivo:file.name.slice(0,240),paginaOriginal,paginaDuplicado,tamanoBytes:bytes.length,usuarioId:a.usuario.proveedorId}).returning({id:liquidacionesDocumentos.id});
  return Response.json({ok:true,id:created.id},{status:201});
 }catch(error){const {del}=await import("@vercel/blob");await del(blob.pathname).catch(()=>{});return Response.json({error:"Ya existe ese comprobante o el archivo no pudo registrarse."},{status:409});}
});
