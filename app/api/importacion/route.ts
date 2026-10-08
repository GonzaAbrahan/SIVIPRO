import {createHash} from "node:crypto";
import {inArray,sql} from "drizzle-orm";
import {z} from "zod";
import {api} from "@/lib/api";
import {requireRoles} from "@/lib/authz";
import {getDb} from "@/lib/db";
import {auditoria,fincas,importaciones,liquidaciones,liquidacionesSia,liquidacionRecepciones,preciosVino,productores,recepciones,valesSia,vinedos,vinedoVariedades} from "@/lib/schema";

const optionalText=(max:number)=>z.string().trim().max(max).optional();
const producer=z.object({nombre:z.string().trim().min(2).max(180),cuit:z.string().regex(/^\d{11}$/),numeroSocio:optionalText(30),inv:optionalText(40),telefono:optionalText(50),email:z.union([z.string().email().max(180),z.literal("")]).optional(),domicilio:optionalText(1000)}).strict();
const farm=z.object({productorId:z.string().uuid(),codigo:z.string().trim().min(1).max(40),nombre:z.string().trim().min(2).max(180),distrito:optionalText(100),domicilio:optionalText(1000)}).strict();
const receipt=z.object({productorId:z.string().uuid(),fincaId:z.string().uuid().optional(),numeroVale:z.string().trim().min(1).max(50),fechaHora:z.string().datetime({offset:true}),variedad:z.string().trim().min(2).max(100),pesoBruto:z.coerce.number().int().positive().max(2147483647),tara:z.coerce.number().int().nonnegative()}).strict().refine(v=>v.pesoBruto>v.tara,"El peso bruto debe superar la tara");
const variety=z.object({codigo:z.string().trim().min(1).max(30),nombre:z.string().trim().min(1).max(150),hectareasEspalderoAlto:z.coerce.number().min(0),hectareasEspalderoBajo:z.coerce.number().min(0),hectareasParral:z.coerce.number().min(0)}).strict();
const vineyard=z.object({codigo:z.string().trim().min(1).max(40),empresa:optionalText(180),titularVinedo:z.string().trim().min(2).max(250),titularPago:optionalText(250),domicilio:optionalText(1000),localidad:optionalText(120),superficieTotal:z.coerce.number().min(0),superficieCultivada:z.coerce.number().min(0),activo:z.boolean(),fondoSolidario:z.boolean(),variedades:z.array(variety).min(1).max(80)}).strict();
const settlement=z.object({productorId:z.string().uuid(),recepciones:z.array(z.string().uuid()).min(1).max(500).refine(items=>new Set(items).size===items.length,"Hay recepciones repetidas"),precioPorKg:z.coerce.number().positive().max(10000),bonificacion:z.coerce.number().min(0).max(10000000),descuento:z.coerce.number().min(0).max(10000000),detalle:z.string().trim().min(10).max(2000)}).strict();
const siaSettlement=z.object({
 secuencial:z.string().trim().min(1).max(30),
 maestro:z.string().trim().min(1).max(30),
 detalle:z.string().trim().min(2).max(250),
 tipo:z.string().trim().min(1).max(10),
 boca:z.string().trim().min(1).max(10),
 numero:z.string().trim().min(1).max(30),
 periodo:z.string().regex(/^\d{6}$/).refine(value=>{const month=Number(value.slice(4));return month>=1&&month<=12;},"Período inválido"),
 cuota:z.string().trim().min(1).max(20),
 total:z.coerce.number().finite(),
 iva:z.coerce.number().finite(),
 neto:z.coerce.number().finite(),
 descuentos:z.coerce.number().finite(),
 retencionIva:z.coerce.number().finite(),
 gananciasBienes:z.coerce.number().finite(),
 ingresosBrutos:z.coerce.number().finite(),
 otrosDescuentos:z.coerce.number().finite()
}).strict();
const winePrice=z.object({clave:z.string().length(64),sucursal:z.string().trim().min(1).max(20),cosecha:z.coerce.number().int().min(1900).max(2200),zona:z.string().trim().min(1).max(30),categoriaCodigo:z.string().trim().min(1).max(30),categoriaDetalle:z.string().trim().min(1).max(180),liquidacion:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),articuloCodigo:z.string().trim().min(1).max(40),articuloDetalle:z.string().trim().min(1).max(180),precio:z.coerce.number().nonnegative().max(100000000),porcentaje:z.coerce.number().min(0).max(10000),mes:z.coerce.number().int().min(1).max(12),anio:z.coerce.number().int().min(1900).max(2200)}).strict();

const valeSia=z.object({
 numeroVale:z.string().trim().min(1).max(50),
 fecha:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
 obleaInv:z.string().trim().min(1).max(50),
 estado:z.enum(["Transmitido","Eliminado","Generado","Anulado"]),
 titularCodigo:z.string().trim().min(1).max(30),
 razonSocial:z.string().trim().min(2).max(250),
 tipoCosecha:z.enum(["MANUAL","MECANIZADA"]),
 modoPesada:z.string().trim().min(1).max(30),
 renspa:z.string().trim().max(80).optional()
}).strict();

const payload=z.object({entidad:z.enum(["productores","fincas","recepciones","vinedos","liquidaciones","liquidaciones_sia","precios_vino","vales_sia"]),filas:z.array(z.record(z.unknown())).min(1).max(3000),confirmar:z.boolean().default(false)});

export const POST=api(async request=>{
 const access=await requireRoles(["administrador"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const parsed=payload.safeParse(await request.json());if(!parsed.success)return Response.json({error:"Archivo vacío, formato incorrecto o más de 3.000 registros."},{status:400});
 const {entidad,filas,confirmar}=parsed.data,db=getDb();
 const errors:string[]=[];
 const records=filas.map((r,i)=>{const schema=entidad==="productores"?producer:entidad==="fincas"?farm:entidad==="recepciones"?receipt:entidad==="liquidaciones"?settlement:entidad==="liquidaciones_sia"?siaSettlement:entidad==="precios_vino"?winePrice:entidad==="vales_sia"?valeSia:vineyard;const result=schema.safeParse(Object.fromEntries(Object.entries(r).filter(([,v])=>v!=="")));if(!result.success){errors.push(`Fila ${i+2}: ${result.error.issues.map(e=>e.path.join(".")+": "+e.message).join("; ")}`);return null;}return result.data;});
 if(errors.length)return Response.json({valido:false,errores:errors.slice(0,100)},{status:422});


 if(entidad==="vales_sia"){
  const voucherRecords=records as z.infer<typeof valeSia>[];
  const seen=new Set<string>();
  for(const [index,record] of voucherRecords.entries()){
   if(seen.has(record.numeroVale))errors.push(`Fila ${index+2}: número de vale duplicado`);
   seen.add(record.numeroVale);
  }
  if(errors.length)return Response.json({valido:false,errores:errors.slice(0,100)},{status:422});
  const existing=await db.select({numeroVale:valesSia.numeroVale}).from(valesSia).where(inArray(valesSia.numeroVale,voucherRecords.map(row=>row.numeroVale)));
  const existingNumbers=new Set(existing.map(row=>row.numeroVale));
  const summary={
   cantidad:voucherRecords.length,
   nuevos:voucherRecords.filter(row=>!existingNumbers.has(row.numeroVale)).length,
   actualizados:voucherRecords.filter(row=>existingNumbers.has(row.numeroVale)).length,
   transmitidos:voucherRecords.filter(row=>row.estado==="Transmitido").length,
   eliminados:voucherRecords.filter(row=>row.estado==="Eliminado").length,
   generados:voucherRecords.filter(row=>row.estado==="Generado").length,
   anulados:voucherRecords.filter(row=>row.estado==="Anulado").length
  };
  if(!confirmar)return Response.json({valido:true,...summary});
  const values=voucherRecords.map(row=>({...row,renspa:row.renspa||null,actualizadoEn:new Date()}));
  const hash=createHash("sha256").update(JSON.stringify({entidad,records:voucherRecords})).digest("hex");
  await db.batch([
   db.insert(valesSia).values(values).onConflictDoUpdate({target:valesSia.numeroVale,set:{fecha:sql`excluded.fecha`,obleaInv:sql`excluded.oblea_inv`,estado:sql`excluded.estado`,titularCodigo:sql`excluded.titular_codigo`,razonSocial:sql`excluded.razon_social`,tipoCosecha:sql`excluded.tipo_cosecha`,modoPesada:sql`excluded.modo_pesada`,renspa:sql`excluded.renspa`,actualizadoEn:new Date()}}),
   db.insert(importaciones).values({hash,usuarioId:access.usuario.proveedorId,entidad,filas:voucherRecords.length}).onConflictDoNothing(),
   db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"importaciones",entidadId:crypto.randomUUID(),accion:"importacion",despues:{hash,entidad,filas:voucherRecords.length,...summary}})
  ]);
  return Response.json({importados:voucherRecords.length,...summary},{status:201});
 }

 if(entidad==="precios_vino"){
  const priceRecords=records as z.infer<typeof winePrice>[];
  const seen=new Set<string>();
  for(const [index,record] of priceRecords.entries()){if(seen.has(record.clave))errors.push(`Fila ${index+2}: precio duplicado`);seen.add(record.clave);if(record.cosecha>record.anio+1)errors.push(`Fila ${index+2}: la cosecha no corresponde al año de liquidación`);}
  if(errors.length)return Response.json({valido:false,errores:errors.slice(0,100)},{status:422});
  const existing=await db.select({clave:preciosVino.clave}).from(preciosVino).where(inArray(preciosVino.clave,priceRecords.map(row=>row.clave)));
  const existingKeys=new Set(existing.map(row=>row.clave));
  const latest=Math.max(...priceRecords.map(row=>row.anio*100+row.mes));
  const summary={cantidad:priceRecords.length,nuevos:priceRecords.filter(row=>!existingKeys.has(row.clave)).length,actualizados:priceRecords.filter(row=>existingKeys.has(row.clave)).length,periodoMasReciente:String(latest),articulosVigentes:new Set(priceRecords.filter(row=>row.anio*100+row.mes===latest&&/^(VINO|MOSTO)\b/i.test(row.articuloDetalle)).map(row=>row.articuloCodigo)).size};
  if(!confirmar)return Response.json({valido:true,...summary});
  const values=priceRecords.map(row=>({...row,precio:String(row.precio),porcentaje:String(row.porcentaje),actualizadoEn:new Date()}));
  const hash=createHash("sha256").update(JSON.stringify({entidad,records:priceRecords})).digest("hex");
  await db.batch([db.insert(preciosVino).values(values).onConflictDoUpdate({target:preciosVino.clave,set:{precio:sql`excluded.precio`,porcentaje:sql`excluded.porcentaje`,liquidacion:sql`excluded.liquidacion`,articuloDetalle:sql`excluded.articulo_detalle`,categoriaDetalle:sql`excluded.categoria_detalle`,actualizadoEn:new Date()}}),db.insert(importaciones).values({hash,usuarioId:access.usuario.proveedorId,entidad,filas:priceRecords.length}).onConflictDoNothing(),db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"importaciones",entidadId:crypto.randomUUID(),accion:"importacion",despues:{hash,entidad,filas:priceRecords.length,...summary}})]);
  return Response.json({importados:priceRecords.length,...summary},{status:201});
 }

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


 if(entidad==="liquidaciones_sia"){
  const siaRecords=records as z.infer<typeof siaSettlement>[];
  const seen=new Set<string>();
  const warnings:string[]=[];
  for(const [index,record] of siaRecords.entries()){
   if(seen.has(record.secuencial))errors.push(`Fila ${index+2}: secuencial duplicado`);
   seen.add(record.secuencial);
   if(Math.abs(record.total-record.iva-record.neto)>0.01)warnings.push(`Secuencial ${record.secuencial}: Total no coincide con IVA + Neto.`);
   const deductions=record.descuentos+record.retencionIva+record.gananciasBienes+record.ingresosBrutos+record.otrosDescuentos;
   if(deductions<0)errors.push(`Fila ${index+2}: las deducciones no pueden ser negativas`);
   if(deductions>record.neto+0.01)warnings.push(`Secuencial ${record.secuencial}: las deducciones superan el neto informado.`);
  }
  if(errors.length)return Response.json({valido:false,errores:errors.slice(0,100)},{status:422});
  const [existing,owners]=await Promise.all([
   db.select({secuencial:liquidacionesSia.secuencial}).from(liquidacionesSia).where(inArray(liquidacionesSia.secuencial,siaRecords.map(row=>row.secuencial))),
   db.select({id:productores.id,nombre:productores.nombre,estado:productores.estado}).from(productores)
  ]);
  const canonical=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim().split(/\s+/).filter(Boolean).sort().join(" ");
  const ownersByName=new Map<string,{id:string;count:number}>();
  for(const owner of owners.filter(item=>item.estado==="activo")){const key=canonical(owner.nombre);const current=ownersByName.get(key);ownersByName.set(key,{id:owner.id,count:(current?.count||0)+1});}
  const linked=siaRecords.map(record=>{const match=ownersByName.get(canonical(record.detalle));return {...record,productorId:match?.count===1?match.id:null};});
  const existingIds=new Set(existing.map(row=>row.secuencial));
  const summary={cantidad:siaRecords.length,nuevos:siaRecords.filter(row=>!existingIds.has(row.secuencial)).length,actualizados:siaRecords.filter(row=>existingIds.has(row.secuencial)).length,vinculados:linked.filter(row=>row.productorId).length,noVinculados:linked.filter(row=>!row.productorId).length,advertenciasContables:warnings.length};
  if(!confirmar)return Response.json({valido:true,...summary,advertencias:warnings.slice(0,100)});
  const cents=(value:number)=>Math.round(value*100);
  const values=linked.map(row=>({secuencial:row.secuencial,productorId:row.productorId,maestro:row.maestro,detalle:row.detalle,tipo:row.tipo,boca:row.boca,numero:row.numero,periodo:row.periodo,cuota:row.cuota,totalCentavos:cents(row.total),ivaCentavos:cents(row.iva),netoCentavos:cents(row.neto),descuentosCentavos:cents(row.descuentos),retencionIvaCentavos:cents(row.retencionIva),gananciasBienesCentavos:cents(row.gananciasBienes),ingresosBrutosCentavos:cents(row.ingresosBrutos),otrosDescuentosCentavos:cents(row.otrosDescuentos),actualizadoEn:new Date()}));
  const hash=createHash("sha256").update(JSON.stringify({entidad,records:siaRecords})).digest("hex");
  await db.batch([
   db.insert(liquidacionesSia).values(values).onConflictDoUpdate({target:liquidacionesSia.secuencial,set:{productorId:sql`excluded.productor_id`,maestro:sql`excluded.maestro`,detalle:sql`excluded.detalle`,tipo:sql`excluded.tipo`,boca:sql`excluded.boca`,numero:sql`excluded.numero`,periodo:sql`excluded.periodo`,cuota:sql`excluded.cuota`,totalCentavos:sql`excluded.total_centavos`,ivaCentavos:sql`excluded.iva_centavos`,netoCentavos:sql`excluded.neto_centavos`,descuentosCentavos:sql`excluded.descuentos_centavos`,retencionIvaCentavos:sql`excluded.retencion_iva_centavos`,gananciasBienesCentavos:sql`excluded.ganancias_bienes_centavos`,ingresosBrutosCentavos:sql`excluded.ingresos_brutos_centavos`,otrosDescuentosCentavos:sql`excluded.otros_descuentos_centavos`,actualizadoEn:new Date()}}),
   db.insert(importaciones).values({hash,usuarioId:access.usuario.proveedorId,entidad,filas:siaRecords.length}).onConflictDoNothing(),
   db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"importaciones",entidadId:crypto.randomUUID(),accion:"importacion",despues:{hash,entidad,filas:siaRecords.length,...summary}})
  ]);
  return Response.json({importados:siaRecords.length,...summary},{status:201});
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
 for(let i=0;i<standardRecords.length;i++){const r=standardRecords[i]!;const key="cuit" in r?r.cuit:"codigo" in r?r.codigo:`${r.productorId}|${r.numeroVale}|${new Date(r.fechaHora).toISOString()}`;const exists="cuit" in r?owners.some(p=>p.cuit?.replace(/-/g,"")===r.cuit):"codigo" in r?farms.some(f=>f.codigo===r.codigo):existingReceipts.some(e=>e.productorId===r.productorId&&e.numeroVale===r.numeroVale&&e.fechaHora.toISOString()===new Date(r.fechaHora).toISOString());if(seen.has(key)||exists)errors.push(`Fila ${i+2}: registro duplicado`);seen.add(key);if("productorId" in r&&!owners.some(o=>o.id===r.productorId&&o.estado==="activo"))errors.push(`Fila ${i+2}: productor inexistente o inactivo`);if("fincaId" in r&&r.fincaId&&!farms.some(f=>f.id===r.fincaId&&f.productorId===r.productorId&&f.estado==="activo"))errors.push(`Fila ${i+2}: finca inválida para este productor`);}
 if(errors.length)return Response.json({valido:false,errores:errors.slice(0,50)},{status:422});
 if(!confirmar)return Response.json({valido:true,cantidad:standardRecords.length});
 const hash=createHash("sha256").update(JSON.stringify({entidad,records:standardRecords})).digest("hex");
 const queries=standardRecords.map(r=>{const id=crypto.randomUUID();if("cuit" in r)return db.insert(productores).values({...r,id});if("codigo" in r)return db.insert(fincas).values({...r,id});return db.insert(recepciones).values({...r,id,fechaHora:new Date(r.fechaHora),pesoNeto:r.pesoBruto-r.tara});});
 await db.batch([db.execute(sql`INSERT INTO importaciones(hash,usuario_id,entidad,filas) VALUES(${hash},${access.usuario.proveedorId},${entidad},${standardRecords.length})`),...queries,db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"importaciones",entidadId:crypto.randomUUID(),accion:"importacion",despues:{hash,entidad,filas:standardRecords.length}})]);
 return Response.json({importados:standardRecords.length},{status:201});
});
