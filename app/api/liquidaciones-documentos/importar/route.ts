import {createHash} from "node:crypto";
import {PDFDocument} from "pdf-lib";
import {put,del} from "@vercel/blob";
import {eq} from "drizzle-orm";
import {z} from "zod";
import {api} from "@/lib/api";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {liquidacionesDocumentos,productores} from "@/lib/schema";

export const runtime="nodejs";
const itemSchema=z.object({tipo:z.enum(["36","37"]),boca:z.string().min(1).max(10),numero:z.string().min(1).max(30),periodo:z.string().regex(/^\\d{6}$/),fechaEmision:z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/),cuit:z.string().min(10).max(13),totalCentavos:z.number().int().nonnegative(),paginaOriginal:z.number().int().positive(),paginaDuplicado:z.number().int().positive()});
const digits=(v:string)=>v.replace(/\\D/g,"");\nconst cuitCandidates=(v:string)=>{const d=digits(v);return d.length===10?[d.slice(0,2)+d.slice(2,9).padStart(8,"0")+d.slice(9)]:[d];};
export const POST=api(async(request:Request)=>{
 const auth=await requireRoles(["administrador"]);if(!auth.ok)return Response.json({error:auth.error},{status:auth.status});
 if(!process.env.BLOB_READ_WRITE_TOKEN)return Response.json({error:"Falta configurar BLOB_READ_WRITE_TOKEN."},{status:503});
 const form=await request.formData(),file36=form.get("archivo36"),file37=form.get("archivo37"),raw=form.get("manifest");
 if(!(file36 instanceof File)||!(file37 instanceof File)||typeof raw!=="string")return Response.json({error:"Se requieren los dos PDF y el manifiesto de 38 comprobantes."},{status:400});
 if(file36.size>10*1024*1024||file37.size>10*1024*1024||file36.type!=="application/pdf"||file37.type!=="application/pdf")return Response.json({error:"Los archivos deben ser PDF y no superar 10 MB cada uno."},{status:413});
 let manifest;try{manifest=z.array(itemSchema).length(38).parse(JSON.parse(raw));}catch{return Response.json({error:"El manifiesto no contiene exactamente 38 registros válidos."},{status:400});}
 const bytes36=Buffer.from(await file36.arrayBuffer()),bytes37=Buffer.from(await file37.arrayBuffer());
 if(bytes36.subarray(0,5).toString()!=="%PDF-"||bytes37.subarray(0,5).toString()!=="%PDF-")return Response.json({error:"Uno de los archivos no es un PDF válido."},{status:415});
 const [pdf36,pdf37]=await Promise.all([PDFDocument.load(bytes36),PDFDocument.load(bytes37)]);
 if(pdf36.getPageCount()!==38||pdf37.getPageCount()!==38)return Response.json({error:"Cada PDF debe tener exactamente 38 páginas."},{status:422});
 if(manifest.filter(x=>x.tipo==="36").length!==19||manifest.filter(x=>x.tipo==="37").length!==19)return Response.json({error:"Se esperan 19 comprobantes de cada tipo."},{status:422});
 const seen=new Set<string>(),db=getDb(),prods=await db.select({id:productores.id,nombre:productores.nombre,cuit:productores.cuit}).from(productores);
 const byCuit=new Map<string,typeof prods[number]>(),ambiguous=new Set<string>();for(const p of prods){if(p.cuit){const key=digits(p.cuit);if(byCuit.has(key)){byCuit.delete(key);ambiguous.add(key);}else if(!ambiguous.has(key))byCuit.set(key,p);}}
 const resolved=[];const errors=[];
 for(const x of manifest){
  const key=x.tipo+":"+x.boca+":"+x.numero;if(seen.has(key))errors.push("Comprobante repetido "+key);seen.add(key);
  const file=x.tipo==="36"?pdf36:pdf37;
  if(x.paginaDuplicado!==x.paginaOriginal+1||x.paginaDuplicado>file.getPageCount()||x.paginaOriginal%2!==1)errors.push("Páginas inválidas para "+key);
  const matches=cuitCandidates(x.cuit).filter(k=>byCuit.has(k)&&!ambiguous.has(k)).map(k=>byCuit.get(k)!);const p=matches.length===1?matches[0]:undefined;if(!p)errors.push("CUIT sin coincidencia única: "+x.cuit+" ("+key+")");
  else resolved.push({x,producer:p});
 }
 if(errors.length)return Response.json({error:"No se cargó ningún archivo. Corregí las coincidencias antes de reintentar.",detalles:errors},{status:422});
 const uploaded:string[]=[];
 try{
  const values=[];
  for(const {x,producer} of resolved){
   const source=x.tipo==="36"?pdf36:pdf37;
   const part=await PDFDocument.create(),pages=await part.copyPages(source,[x.paginaOriginal-1,x.paginaDuplicado-1]);
   pages.forEach(p=>part.addPage(p));
   const bytes=Buffer.from(await part.save()),sha=createHash("sha256").update(bytes).digest("hex");
   const pathname=`liquidaciones-originales/${x.periodo}/${x.tipo}-${x.boca}-${x.numero}-${sha.slice(0,12)}.pdf`;
   const blob=await put(pathname,bytes,{access:"private",addRandomSuffix:false,contentType:"application/pdf"});uploaded.push(blob.pathname);
   values.push({productorId:producer.id,tipoComprobante:x.tipo,boca:x.boca,numero:x.numero,periodo:x.periodo,fechaEmision:x.fechaEmision,totalCentavos:x.totalCentavos,blobPath:blob.pathname,sha256:sha,nombreArchivo:`Liquidacion-${x.tipo}-${x.boca}-${x.numero}.pdf`,paginaOriginal:x.paginaOriginal,paginaDuplicado:x.paginaDuplicado,tamanoBytes:bytes.length,usuarioId:auth.usuario.proveedorId});
  }
  await db.insert(liquidacionesDocumentos).values(values);
  return Response.json({ok:true,cargados:values.length,periodo:"202611",porTipo:{36:19,37:19}});
 }catch(error){await Promise.all(uploaded.map(path=>del(path).catch(()=>{})));return Response.json({error:"Falló la importación; se revirtieron los archivos subidos. Verificá que no existan comprobantes duplicados."},{status:409});}
});
