import {api} from "@/lib/api";
import {asc,desc,eq,inArray,sql} from "drizzle-orm";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {documentos,fincas,preciosVino,productores,recepciones,valesSia,valesSiaDocumentos,vinedos,vinedoVariedades} from "@/lib/schema";
export const runtime="nodejs";

function canonicalName(value:string|null|undefined){
 return (value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim().split(/\s+/).filter(Boolean).sort().join(" ");
}

async function handleGET(){
 const access=await requireRoles(["socio"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 if(!access.usuario.productorId)return Response.json({error:"Tu cuenta todavía no está vinculada al padrón. Solicita la vinculación a Administración.",code:"PRODUCTOR_NO_VINCULADO"},{status:409});

 const db=getDb(),id=access.usuario.productorId;
 const [[productor],farms,receipts,allVineyards,producerNames]=await Promise.all([
  db.select({id:productores.id,numeroSocio:productores.numeroSocio,nombre:productores.nombre,cuit:productores.cuit,inv:productores.inv,telefono:productores.telefono,email:productores.email,domicilio:productores.domicilio,estado:productores.estado}).from(productores).where(eq(productores.id,id)).limit(1),
  db.select({id:fincas.id,codigo:fincas.codigo,nombre:fincas.nombre,distrito:fincas.distrito,departamento:fincas.departamento,provincia:fincas.provincia,superficieTotal:fincas.superficieTotal,superficieVid:fincas.superficieVid,superficieFrutales:fincas.superficieFrutales,riego:fincas.riego,estado:fincas.estado}).from(fincas).where(eq(fincas.productorId,id)),
  db.select({id:recepciones.id,fechaHora:recepciones.fechaHora,numeroVale:recepciones.numeroVale,oblea:recepciones.oblea,variedad:recepciones.variedad,pesoNeto:recepciones.pesoNeto,tenorAzucar:recepciones.tenorAzucar,tipoCosecha:recepciones.tipoCosecha,modalidad:recepciones.modalidad}).from(recepciones).where(eq(recepciones.productorId,id)).orderBy(desc(recepciones.fechaHora)),
  db.select({id:vinedos.id,productorId:vinedos.productorId,codigo:vinedos.codigo,empresa:vinedos.empresa,titularVinedo:vinedos.titularVinedo,titularPago:vinedos.titularPago,domicilio:vinedos.domicilio,localidad:vinedos.localidad,superficieTotal:vinedos.superficieTotal,superficieCultivada:vinedos.superficieCultivada,activo:vinedos.activo,fondoSolidario:vinedos.fondoSolidario}).from(vinedos),
  db.select({id:productores.id,nombre:productores.nombre}).from(productores).where(eq(productores.estado,"activo"))
 ]);
 if(!productor)return Response.json({error:"El productor vinculado ya no existe."},{status:404});

 const nameCounts=new Map<string,number>();
 for(const owner of producerNames){const key=canonicalName(owner.nombre);nameCounts.set(key,(nameCounts.get(key)||0)+1);}
 const producerKey=canonicalName(productor.nombre);
 const vineyards=allVineyards.filter(row=>{
  if(row.productorId===id)return true;
  if(row.productorId)return false;
  if(nameCounts.get(producerKey)!==1)return false;
  return canonicalName(row.titularVinedo)===producerKey||canonicalName(row.titularPago)===producerKey;
 });
 const vineyardIds=vineyards.map(row=>row.id);
 const varieties=vineyardIds.length?await db.select({vinedoId:vinedoVariedades.vinedoId,codigo:vinedoVariedades.codigo,nombre:vinedoVariedades.nombre,hectareasEspalderoAlto:vinedoVariedades.hectareasEspalderoAlto,hectareasEspalderoBajo:vinedoVariedades.hectareasEspalderoBajo,hectareasParral:vinedoVariedades.hectareasParral}).from(vinedoVariedades).where(inArray(vinedoVariedades.vinedoId,vineyardIds)):[];
 const privateVineyards=vineyards.map(row=>({...row,variedades:varieties.filter(item=>item.vinedoId===row.id)}));

 const receiptIds=receipts.map(row=>row.id);
 const docs=receiptIds.length?await db.select({id:documentos.id,recepcionId:documentos.recepcionId,nombre:documentos.nombre,tipoMime:documentos.tipoMime,creadoEn:documentos.creadoEn}).from(documentos).where(inArray(documentos.recepcionId,receiptIds)):[];
 const producerCuit=(productor.cuit||"").replace(/\D/g,"");
 const historicalVouchers=producerCuit?await db.select({numeroVale:valesSia.numeroVale,fecha:valesSia.fecha,obleaInv:valesSia.obleaInv,estado:valesSia.estado,razonSocial:valesSia.razonSocial,productorInv:valesSia.productorInv,tipoCosecha:valesSia.tipoCosecha,modoPesada:valesSia.modoPesada,estadoConformidad:valesSiaDocumentos.estadoConformidad,observacion:valesSiaDocumentos.observacion,revisadoEn:valesSiaDocumentos.revisadoEn}).from(valesSia).innerJoin(valesSiaDocumentos,eq(valesSia.numeroVale,valesSiaDocumentos.numeroVale)).where(eq(valesSia.productorCuit,producerCuit)).orderBy(desc(valesSia.fecha),desc(valesSia.numeroVale)):[];
 const [latestPriceYear]=await db.select({value:sql<number>`max(${preciosVino.anio})`}).from(preciosVino).where(eq(preciosVino.publicado,true));
 const publishedPrices=latestPriceYear?.value?await db.select({articuloCodigo:preciosVino.articuloCodigo,codigoExtendido:preciosVino.codigoExtendido,articuloDetalle:preciosVino.articuloDetalle,categoriaCodigo:preciosVino.categoriaCodigo,categoriaDetalle:preciosVino.categoriaDetalle,cosecha:preciosVino.cosecha,precio:preciosVino.precio,porcentaje:preciosVino.porcentaje,liquidacion:preciosVino.liquidacion,mes:preciosVino.mes,anio:preciosVino.anio}).from(preciosVino).where(sql`${preciosVino.anio} = ${latestPriceYear.value} AND ${preciosVino.publicado} = true AND (${preciosVino.articuloDetalle} ILIKE 'VINO %' OR ${preciosVino.articuloDetalle} ILIKE 'MOSTO %' OR ${preciosVino.articuloDetalle} ILIKE 'TINTO %' OR ${preciosVino.articuloDetalle} ILIKE 'BLANCO %')`).orderBy(asc(preciosVino.categoriaDetalle),asc(preciosVino.articuloDetalle),desc(preciosVino.mes),desc(preciosVino.liquidacion)):[];
 const currentPrices=publishedPrices.filter((item,index,rows)=>rows.findIndex(candidate=>candidate.categoriaCodigo===item.categoriaCodigo&&candidate.articuloCodigo===item.articuloCodigo&&candidate.cosecha===item.cosecha)===index);
 return Response.json({
  productor,
  fincas:farms,
  vinedos:privateVineyards,
  recepciones:receipts,
  documentos:docs,
  valesHistoricos:historicalVouchers,
  preciosVino:currentPrices,
  resumen:{fincas:farms.length,vinedos:privateVineyards.length,recepciones:receipts.length,kilos:receipts.reduce((sum,row)=>sum+row.pesoNeto,0),documentos:docs.length+historicalVouchers.length,valesHistoricos:historicalVouchers.length}
 });
}

export const GET=api(handleGET);
