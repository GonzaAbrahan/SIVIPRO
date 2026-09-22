import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import path from "node:path";
import {neon} from "@neondatabase/serverless";
import {del,put} from "@vercel/blob";

try{process.loadEnvFile(".env.local")}catch(error){if(error.code!=="ENOENT")throw error}
const [, , manifestArg, pdfDirArg]=process.argv;
if(!manifestArg||!pdfDirArg){console.error("Uso: node scripts/import-vales-pdf.mjs <manifest.json> <carpeta-pdf>");process.exit(1)}
if(!process.env.DATABASE_URL||!process.env.BLOB_READ_WRITE_TOKEN){console.error("Faltan DATABASE_URL o BLOB_READ_WRITE_TOKEN.");process.exit(1)}

const sql=neon(process.env.DATABASE_URL);
const manifest=JSON.parse(await readFile(path.resolve(manifestArg),"utf8"));
if(!Array.isArray(manifest))throw new Error("El manifiesto no contiene una lista de vales.");
const digits=value=>String(value||"").replace(/\D/g,"");

const existingRows=await sql`select numero_vale from vales_sia_documentos`;
const existing=new Set(existingRows.map(row=>row.numero_vale));
const voucherRows=await sql`select numero_vale, oblea_inv from vales_sia`;
const vouchers=new Map(voucherRows.map(row=>[row.numero_vale,row.oblea_inv]));
const pending=manifest.filter(row=>!existing.has(String(row.nro_vale)));
let next=0,imported=0,skipped=manifest.length-pending.length;
const failures=[];

async function importOne(row){
 const numeroVale=String(row.nro_vale||"").trim(),oblea=String(row.oblea||"").trim(),cuit=digits(row.cuit_propiedad_uva);
 if(!numeroVale||!oblea||cuit.length<11)throw new Error("Identificadores incompletos");
 const expectedOblea=vouchers.get(numeroVale);
 if(!expectedOblea)throw new Error("El vale no existe en vales_sia");
 if(String(expectedOblea)!==oblea)throw new Error("La oblea no coincide con vales_sia");
 const source=path.resolve(pdfDirArg,row.archivo);
 const bytes=await readFile(source);
 if(bytes.length<5||bytes.subarray(0,5).toString("ascii")!=="%PDF-")throw new Error("Archivo PDF inválido");
 const sha256=createHash("sha256").update(bytes).digest("hex");
 const blobPath=`vales-sia/2026/vale-${numeroVale}-oblea-${oblea}.pdf`;
 const blob=await put(blobPath,bytes,{access:"private",addRandomSuffix:false,allowOverwrite:false,contentType:"application/pdf"});
 try{
  const inserted=await sql`insert into vales_sia_documentos (numero_vale,oblea_inv,productor_cuit,nombre,blob_path,sha256,tipo_mime) values (${numeroVale},${oblea},${cuit},${`vale-${numeroVale}.pdf`},${blob.pathname},${sha256},'application/pdf') on conflict (numero_vale) do nothing returning numero_vale`;
  if(inserted.length===0){await del(blob.pathname);skipped++;return}
  imported++;
 }catch(error){await del(blob.pathname).catch(()=>{});throw error}
}

async function worker(){
 while(true){
  const index=next++;
  if(index>=pending.length)return;
  const row=pending[index];
  try{await importOne(row)}catch(error){failures.push({archivo:row.archivo,vale:row.nro_vale,error:error instanceof Error?error.message:"Error desconocido"})}
  if((index+1)%50===0||index+1===pending.length)console.log(`${index+1}/${pending.length} procesados; ${imported} importados; ${failures.length} con error.`);
 }
}

await Promise.all(Array.from({length:4},()=>worker()));
console.log(JSON.stringify({total:manifest.length,importados:imported,omitidos:skipped,errores:failures.length,muestraErrores:failures.slice(0,20)},null,2));
if(failures.length)process.exitCode=1;
