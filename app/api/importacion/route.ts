import {createHash} from "node:crypto";
import {inArray,sql} from "drizzle-orm";
import {z} from "zod";
import {api} from "@/lib/api";
import {requireRoles} from "@/lib/authz";
import {getDb} from "@/lib/db";
import {auditoria,fincas,importaciones,liquidaciones,liquidacionRecepciones,productores,recepciones,vinedos,vinedoVariedades} from "@/lib/schema";

const optionalText=(max:number)=>z.string().trim().max(max).optional();
const producer=z.object({nombre:z.string().trim().min(2).max(180),cuit:z.string().regex(/^\d{11}$/),numeroSocio:optionalText(30),inv:optionalText(40),telefono:optionalText(50),email:z.union([z.string().email().max(180),z.literal("")]).optional(),domicilio:optionalText(1000)}).strict();
const farm=z.object({productorId:z.string().uuid(),codigo:z.string().trim().min(1).max(40),nombre:z.string().trim().min(2).max(180),distrito:optionalText(100),domicilio:optionalText(1000)}).strict();
const receipt=z.object({productorId:z.string().uuid(),fincaId:z.string().uuid().optional(),numeroVale:z.string().trim().min(1).max(50),fechaHora:z.string().datetime({offset:true}),variedad:z.string().trim().min(2).max(100),pesoBruto:z.coerce.number().int().positive().max(2147483647),tara:z.coerce.number().int().nonnegative()}).strict().refine(v=>v.pesoBruto>v.tara,"El peso bruto debe superar la tara");
const variety=z.object({codigo:z.string().trim().min(1).max(30),nombre:z.string().trim().min(1).max(150),hectareasEspalderoAlto:z.coerce.number().min(0),hectareasEspalderoBajo:z.coerce.number().min(0),hectareasParral:z.coerce.number().min(0)}).strict();
const vineyard=z.object({codigo:z.string().trim().min(1).max(40),empresa:optionalText(180),titularVinedo:z.string().trim().min(2).max(250),titularPago:optionalText(250),domicilio:optionalText(1000),localidad:optionalText(120),superficieTotal:z.coerce.number().min(0),superficieCultivada:z.coerce.number().min(0),activo:z.boolean(),fondoSolidario:z.boolean(),variedades:z.array(variety).min(1).max(80)}).strict();
const settlement=z.object({productorId:z.string().uuid(),recepciones:z.array(z.string().uuid()).min(1).max(500).refine(items=>new Set(items).size===items.length,"Hay recepciones repetidas"),precioPorKg:z.coerce.number().positive().max(10000),bonificacion:z.coerce.number().min(0).max(10000000),descuento:z.coerce.number().min(0).max(10000000),detalle:z.string().trim().min(10).max(2000)}).strict();
const payload=z.object({entidad:z.enum(["productores","fincas","recepciones","vinedos","liquidaciones"]),filas:z.array(z.record(z.unknown())).min(1).max(1000),confirmar:z.boolean().default(false)});

export const POST=api(async request=>{
 const access=await requireRoles(["administrador"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const parsed=payload.safeParse(await request.json());if(!parsed.success)return Response.json({error:"Archivo vacío, formato incorrecto o más de 1.000 registros."},{status:400});
 const {entidad,filas,confirmar}=parsed.data,db=getDb();
 const errors:string[]=[];
 const records=filas.map((r,i)=>{const schema=entidad==="productores"?producer:entidad==="fincas"?farm:entidad==="recepciones"?receipt:entidad==="liquidaciones"?settlement:vineyard;const result=schema.safeParse(Object.fromEntries(Object.entries(r).filter(([,v])=>v!=="")));if(!result.success){errors.push(`Fila ${i+2}: ${result.error.issues.map(e=>e.path.join(".")+": "+e.message).join("; ")}`);return null;}return result.data;});
 if(errors.length)return Response.json({valido:false,errores:errors.slice(0,100)},{status:422});

 if(entidad==="vinedos"){
  const vineyardRecords=records as z.infer<typeof vineyard>[];
  const seen=new Set<string>();
  const warnings:string[]=[];
  for(const [index,record] of vineyardRecords.entries()){
   if(seen.has(record.codigo))errors.push(`Fila ${index+2}: código de viñedo duplicado`);seen.add(record.codigo);
   const varietyCodes=new Set<string>();
   for(const item of record.variedades){if(varietyCodes.has(item.codigo))errors.push(`Fila ${index+2}: variedad ${item.codigo} duplicada`);varietyCodes.add(item.codigo);}
   const planted=record.variedades.reduce((sum,item)=>sum+item.hectareasEspalderoAlto+item.hectareasEspalderoBajo+item.hectareasParral,0);
   if(Math.abs(planted-record.superficieCultivada)>0.01)warnings.push(`${record.codigo}: superficie cultivada ${record.superficieCultivada.toFixed(4)} ha; suma de variedades ${planted.toFixed(4)} ha.`);
  }
  if(errors.length)return Response.json({valido:false,errores:errors.slice(0,100)},{status:422});
  const existing=await db.select({id:vinedos.id,codigo:vinedos.codigo}).from(vinedos).where(inArray(vinedos.codigo,vineyardRecords.map(v=>v.codigo)));
  const existingCodes=new Set(existing.map(v=>v.codigo));
  const summary={cantidad:vineyardRecords.length,variedades:vineyardRecords.reduce((sum,v)=>sum+v.variedades.length,0),nuevos:vineyardRecords.filter(v=>!existingCodes.has(v.codigo)).length,actualizados:vineyardRecords.filter(v=>existingCodes.has(v.codigo)).length,advertenciasSuperficie:warnings.length};
  if(!confirmar)return Response.json({valido:true,...summary,advertencias:warnings.slice(0,100)});
  const hash=createHash("sha256").update(JSON.stringify({entidad,records:vineyardRecords})).digest("hex");
  const ids=new Map(existing.map(v=>[v.codigo,v.id]));
  for(const record of vineyardRecords)if(!ids.has(record.codigo))ids.set(record.codigo,crypto.randomUUID());
  const vineyardValues=vineyardRecords.map(v=>({id:ids.get(v.codigo)!,codigo:v.codigo,empresa:v.empresa,titularVinedo:v.titularVinedo,titularPago:v.titularPago,domicilio:v.domicilio,localidad:v.localidad,superficieTotal:String(v.superficieTotal),superficieCultivada:String(v.superficieCultivada),activo:v.activo,fondoSolidario:v.fondoSolidario,actualizadoEn:new Date()}));
  const varietyValues=vineyardRecords.flatMap(v=>v.variedades.map(item=>({vinedoId:ids.get(v.codigo)!,codigo:item.codigo,nombre:item.nombre,hectareasEspalderoAlto:String(item.hectareasEspalderoAlto),hectareasEspalderoBajo:String(item.hectareasEspalderoBajo),hectareasParral:String(item.hectareasParral),actualizadoEn:new Date()})));
  const vineyardUpsert=db.insert(vinedos).values(vineyardValues).onConflictDoUpdate({target:vinedos.codigo,set:{empresa:sql`excluded.empresa`,titularVinedo:sql`excluded.titular_vinedo`,titularPago:sql`excluded.titular_pago`,domicilio:sql`excluded.domicilio`,localidad:sql`excluded.localidad`,superficieTotal:sql`excluded.superficie_total`,superficieCultivada:sql`excluded.superficie_cultivada`,activo:sql`excluded.activo`,fondoSolidario:sql`excluded.fondo_solidario`,actualizadoEn:new Date()}});
  const varietyUpsert=db.insert(vinedoVariedades).values(varietyValues).onConflictDoUpdate({target:[vinedoVariedades.vinedoId,vinedoVariedades.codigo],set:{nombre:sql`excluded.nombre`,hectareasEspalderoAlto:sql`excluded.hectareas_espaldero_alto`,hectareasEspalderoBajo:sql`excluded.hectareas_espaldero_bajo`,hectareasParral:sql`excluded.hectareas_parral`,actualizadoEn:new Date()}});
  await db.batch([vineyardUpsert,varietyUpsert,db.execute(sql`INSERT INTO importaciones(hash,usuario_id,entidad,filas) VALUES(${hash},${access.usuario.proveedorId},${entidad},${vineyardRecords.length})`),db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"importaciones",entidadId:crypto.randomUUID(),accion:"importacion",despues:{hash,entidad,filas:vineyardRecords.length,...summary}})]);
  return Response.json({importados:vineyardRecords.length,...summary},{status:201});
 }

 if(entidad==="liquidaciones"){
  const settlementRecords=records as z.infer<typeof settlement>[];
  const [owners,receiptRows,activeLinks]=await Promise.all([db.select().from(productores),db.select().from(recepciones),db.select().from(liquidacionRecepciones)]);
  const ownersById=new Map(owners.map(owner=>[owner.id,owner]));
  const receiptsById=new Map(receiptRows.map(row=>[row.id,row]));
  const alreadyLinked=new Set(activeLinks.filter(link=>link.activa).map(link=>link.recepcionId));
  const usedReceipts=new Set<string>();
  const prepared=settlementRecords.map((record,index)=>{
   const owner=ownersById.get(record.productorId);if(!owner||owner.estado!=="activo")errors.push(`Fila ${index+2}: productor inexistente o inactivo`);
   let kilos=0;
   for(const receiptId of record.recepciones){const receiptRow=receiptsById.get(receiptId);if(!receiptRow||receiptRow.productorId!==record.productorId)errors.push(`Fila ${index+2}: la recepción ${receiptId} no pertenece al productor`);else kilos+=receiptRow.pesoNeto;if(alreadyLinked.has(receiptId))errors.push(`Fila ${index+2}: la recepción ${receiptId} ya está liquidada`);if(usedReceipts.has(receiptId))errors.push(`Fila ${index+2}: la recepción ${receiptId} está repetida en el archivo`);usedReceipts.add(receiptId);}
   const precioCentavos=Math.round(record.precioPorKg*100),bonificacionCentavos=Math.round(record.bonificacion*100),descuentoCentavos=Math.round(record.descuento*100),totalCentavos=kilos*precioCentavos+bonificacionCentavos-descuentoCentavos;
   if(totalCentavos<0)errors.push(`Fila ${index+2}: el descuento supera el importe bruto`);
   return {...record,id:crypto.randomUUID(),kilos,precioCentavos,bonificacionCentavos,descuentoCentavos,totalCentavos};
  });
  if(errors.length)return Response.json({valido:false,errores:errors.slice(0,100)},{status:422});
  const summary={cantidad:prepared.length,recepciones:usedReceipts.size,kilos:prepared.reduce((sum,row)=>sum+row.kilos,0),totalCentavos:prepared.reduce((sum,row)=>sum+row.totalCentavos,0)};
  if(!confirmar)return Response.json({valido:true,...summary});
  const hash=createHash("sha256").update(JSON.stringify({entidad,records:settlementRecords})).digest("hex");
  const queries=prepared.flatMap(row=>[
   db.insert(liquidaciones).values({id:row.id,productorId:row.productorId,estado:"borrador",kilos:row.kilos,precioCentavos:row.precioCentavos,bonificacionCentavos:row.bonificacionCentavos,descuentoCentavos:row.descuentoCentavos,totalCentavos:row.totalCentavos,detalle:row.detalle,usuarioId:access.usuario.proveedorId}),
   db.insert(liquidacionRecepciones).values(row.recepciones.map(recepcionId=>({liquidacionId:row.id,recepcionId,activa:true}))),
   db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"liquidaciones",entidadId:row.id,accion:"importacion_borrador",despues:{productorId:row.productorId,kilos:row.kilos,totalCentavos:row.totalCentavos,recepciones:row.recepciones}})
  ]);
  await db.batch([db.insert(importaciones).values({hash,usuarioId:access.usuario.proveedorId,entidad,filas:prepared.length}),...queries]);
  return Response.json({importados:prepared.length,...summary},{status:201});
 }

 const standardRecords=records as (z.infer<typeof producer>|z.infer<typeof farm>|z.infer<typeof receipt>)[];
 const [owners,farms,existingReceipts]=await Promise.all([db.select().from(productores),db.select().from(fincas),entidad==="recepciones"?db.select().from(recepciones):Promise.resolve([])]);
 const seen=new Set<string>();
 for(let i=0;i<standardRecords.length;i++){const r=standardRecords[i]!;const key="cuit" in r?r.cuit:"codigo" in r?r.codigo:`${r.productorId}|${r.numeroVale}|${new Date(r.fechaHora).toISOString()}`;const exists="cuit" in r?owners.some(p=>p.cuit.replace(/-/g,"")===r.cuit):"codigo" in r?farms.some(f=>f.codigo===r.codigo):existingReceipts.some(e=>e.productorId===r.productorId&&e.numeroVale===r.numeroVale&&e.fechaHora.toISOString()===new Date(r.fechaHora).toISOString());if(seen.has(key)||exists)errors.push(`Fila ${i+2}: registro duplicado`);seen.add(key);if("productorId" in r&&!owners.some(o=>o.id===r.productorId&&o.estado==="activo"))errors.push(`Fila ${i+2}: productor inexistente o inactivo`);if("fincaId" in r&&r.fincaId&&!farms.some(f=>f.id===r.fincaId&&f.productorId===r.productorId&&f.estado==="activo"))errors.push(`Fila ${i+2}: finca inválida para este productor`);}
 if(errors.length)return Response.json({valido:false,errores:errors.slice(0,50)},{status:422});
 if(!confirmar)return Response.json({valido:true,cantidad:standardRecords.length});
 const hash=createHash("sha256").update(JSON.stringify({entidad,records:standardRecords})).digest("hex");
 const queries=standardRecords.map(r=>{const id=crypto.randomUUID();if("cuit" in r)return db.insert(productores).values({...r,id});if("codigo" in r)return db.insert(fincas).values({...r,id});return db.insert(recepciones).values({...r,id,fechaHora:new Date(r.fechaHora),pesoNeto:r.pesoBruto-r.tara});});
 await db.batch([db.execute(sql`INSERT INTO importaciones(hash,usuario_id,entidad,filas) VALUES(${hash},${access.usuario.proveedorId},${entidad},${standardRecords.length})`),...queries,db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"importaciones",entidadId:crypto.randomUUID(),accion:"importacion",despues:{hash,entidad,filas:standardRecords.length}})]);
 return Response.json({importados:standardRecords.length},{status:201});
});
