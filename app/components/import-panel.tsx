"use client";

import {useState} from "react";
import {parseCsv} from "@/lib/csv.mjs";

type Entity="vinedos"|"productores"|"fincas"|"recepciones"|"liquidaciones"|"liquidaciones_sia"|"precios_vino"|"vales_sia";
type Row=Record<string,unknown>;
type Variety={codigo:string;nombre:string;hectareasEspalderoAlto:number;hectareasEspalderoBajo:number;hectareasParral:number};
type Vineyard=Row&{codigo:string;titularVinedo:string;localidad?:string;superficieCultivada:number;variedades:Variety[]};
type Validation={cantidad:number;transmitidos?:number;eliminados?:number;generados?:number;anulados?:number;variedades?:number;nuevos?:number;actualizados?:number;advertenciasSuperficie?:number;advertenciasContables?:number;vinculados?:number;noVinculados?:number;periodoMasReciente?:string;articulosVigentes?:number;advertencias?:string[]};

const templates:Record<Exclude<Entity,"vinedos"|"liquidaciones_sia"|"precios_vino"|"vales_sia">,string>={
 productores:"nombre,cuit,numeroSocio,inv,telefono,email,domicilio",
 fincas:"productorId,codigo,nombre,distrito,domicilio",
 recepciones:"productorId,fincaId,numeroVale,fechaHora,variedad,pesoBruto,tara",
 liquidaciones:"productorId,recepciones,precioPorKg,bonificacion,descuento,detalle"
};

function normalized(value:string){return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"")}
function numberValue(value:string){const source=value.trim().replace(/[\s$]/g,"");if(!source)return 0;const comma=source.lastIndexOf(","),dot=source.lastIndexOf(".");let clean=source;if(comma>dot)clean=source.replace(/\./g,"").replace(",",".");else if(dot>comma&&comma>=0)clean=source.replace(/,/g,"");else if((source.match(/\./g)||[]).length>1)clean=source.replace(/\./g,"");const parsed=Number(clean);if(!Number.isFinite(parsed))throw Error(`Importe inválido: ${value}`);return parsed}
function periodValue(value:string,index:number){const source=value.trim();let match=source.match(/^(\d{4})(\d{2})$/);if(match)return source;match=source.match(/^(\d{1,2})[\/-](\d{4})$/);if(match)return `${match[2]}${match[1].padStart(2,"0")}`;match=source.match(/^(\d{4})[\/-](\d{1,2})$/);if(match)return `${match[1]}${match[2].padStart(2,"0")}`;throw Error(`Fila ${index+2}: período inválido (${value}). Usá AAAAMM o MM/AAAA.`)}
function booleanValue(value:string){return ["si","sí","true","1","adhiere"].includes(value.trim().toLowerCase())}

function parseSiaExcel(text:string):Vineyard[]{
 const document=new DOMParser().parseFromString(text,"text/html");
 const table=document.querySelector("table");if(!table)throw Error("El archivo no contiene una tabla reconocible de SICOVI.");
 const tableRows=[...table.querySelectorAll("tr")];if(tableRows.length<2)throw Error("El archivo no contiene registros.");
 const headers=[...tableRows[0].querySelectorAll("th,td")].map(cell=>normalized(cell.textContent||""));
 const required=["titular_vinedo","sup_total_ha","sup_cultivada_ha","variedad"];
 if(required.some(header=>!headers.includes(header))||(!headers.includes("cod_vinedo")&&!headers.includes("vinedo")))throw Error("Las columnas del archivo no corresponden a la exportación de viñedos de SICOVI.");
 const grouped=new Map<string,Vineyard>();
 for(const [index,tr] of tableRows.slice(1).entries()){
  const cells=[...tr.querySelectorAll("td")].map(cell=>(cell.textContent||"").trim());if(!cells.length)continue;
  const source=Object.fromEntries(headers.map((header,i)=>[header,cells[i]||""]));
  const codigo=(source.cod_vinedo||source.vinedo||"").trim();if(!codigo)throw Error(`Fila ${index+2}: falta el código de viñedo.`);
  const rawVariety=(source.variedad||"").trim();const [varietyCode,...nameParts]=rawVariety.split(/\s+/);if(!varietyCode||!nameParts.length)throw Error(`Fila ${index+2}: variedad inválida.`);
  let vineyard=grouped.get(codigo);
  if(!vineyard){vineyard={codigo,empresa:source.empresa||undefined,titularVinedo:source.titular_vinedo,titularPago:source.titular_pago||undefined,domicilio:source.domicilio||undefined,localidad:source.localidad||undefined,superficieTotal:numberValue(source.sup_total_ha),superficieCultivada:numberValue(source.sup_cultivada_ha),activo:booleanValue(source.activo),fondoSolidario:booleanValue(source.fondo_solidario),variedades:[]};grouped.set(codigo,vineyard);}
  if(vineyard.variedades.some(item=>item.codigo===varietyCode))throw Error(`Fila ${index+2}: la variedad ${varietyCode} está repetida en ${codigo}.`);
  vineyard.variedades.push({codigo:varietyCode,nombre:nameParts.join(" "),hectareasEspalderoAlto:numberValue(source.ha_espaldero_alto),hectareasEspalderoBajo:numberValue(source.ha_espaldero_bajo),hectareasParral:numberValue(source.ha_parral)});
 }
 return [...grouped.values()];
}


type SiaVoucher=Row&{numeroVale:string;fecha:string;obleaInv:string;estado:"Transmitido"|"Eliminado"|"Generado"|"Anulado";titularCodigo:string;razonSocial:string;tipoCosecha:"MANUAL"|"MECANIZADA";modoPesada:string;renspa?:string};
function voucherDate(value:string,index:number){
 const match=value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/);
 if(!match)throw Error(`Fila ${index+2}: fecha inválida.`);
 const year=match[3].length===2?`20${match[3]}`:match[3];
 return `${year}-${match[2].padStart(2,"0")}-${match[1].padStart(2,"0")}`;
}
function parseSiaVouchers(text:string):SiaVoucher[]{
 const sourceRows=parseCsv(text);
 return sourceRows.map((source,index)=>{
  const row=Object.fromEntries(Object.entries(source).map(([key,value])=>[normalized(key),String(value).trim()]));
  const required=["fecha","vale","oblea_inv","estado","titular","razon_social","cosecha","modo_pesada","renspa"];
  if(required.some(key=>!(key in row)))throw Error("Las columnas no corresponden al listado de vales de SICOVI.");
  if(!["Transmitido","Eliminado","Generado","Anulado"].includes(row.estado))throw Error(`Fila ${index+2}: estado inválido.`);
  if(!["MANUAL","MECANIZADA"].includes(row.cosecha))throw Error(`Fila ${index+2}: tipo de cosecha inválido.`);
  return {numeroVale:row.vale,fecha:voucherDate(row.fecha,index),obleaInv:row.oblea_inv,estado:row.estado as SiaVoucher["estado"],titularCodigo:row.titular,razonSocial:row.razon_social,tipoCosecha:row.cosecha as SiaVoucher["tipoCosecha"],modoPesada:row.modo_pesada,renspa:row.renspa||undefined};
 });
}

type SiaSettlement=Row&{secuencial:string;maestro:string;detalle:string;tipo:string;boca:string;numero:string;periodo:string;total:number;iva:number;neto:number;descuentos:number;retencionIva:number;gananciasBienes:number;ingresosBrutos:number;otrosDescuentos:number};

async function parseSiaSettlements(file:File):Promise<SiaSettlement[]>{
 const XLSX=await import("xlsx");
 const workbook=XLSX.read(await file.arrayBuffer(),{type:"array"});
 const sheet=workbook.Sheets[workbook.SheetNames[0]];
 if(!sheet)throw Error("El archivo no contiene una hoja de datos.");
 const sourceRows=XLSX.utils.sheet_to_json<Record<string,unknown>>(sheet,{defval:"",raw:false});
 if(!sourceRows.length)throw Error("El archivo no contiene liquidaciones.");
 const mapped=sourceRows.map((source,index)=>{
  const row=Object.fromEntries(Object.entries(source).map(([key,value])=>[normalized(key),String(value).trim()]));
  const required=["secuencial","maestro","detalle","tipo","boca","numero","periodo","cuota","total","iva","neto","descuentos","retenc_iva","gan_bienes","rete_ingr_brutos","otros_dtos"];
  if(required.some(key=>!(key in row)))throw Error("Las columnas no corresponden a Consulta de Liquidaciones de SICOVI.");
  if(!row.secuencial||!row.detalle||!row.periodo)throw Error(`Fila ${index+2}: faltan datos obligatorios.`);
  return {secuencial:row.secuencial,maestro:row.maestro,detalle:row.detalle,tipo:row.tipo,boca:row.boca,numero:row.numero,periodo:periodValue(row.periodo,index),cuota:row.cuota,total:numberValue(row.total),iva:numberValue(row.iva),neto:numberValue(row.neto),descuentos:numberValue(row.descuentos),retencionIva:numberValue(row.retenc_iva),gananciasBienes:numberValue(row.gan_bienes),ingresosBrutos:numberValue(row.rete_ingr_brutos),otrosDescuentos:numberValue(row.otros_dtos)} as SiaSettlement;
 });
 return mapped;
}

type WinePrice=Row&{clave:string;sucursal:string;cosecha:number;zona:string;categoriaCodigo:string;categoriaDetalle:string;liquidacion:string;articuloCodigo:string;articuloDetalle:string;precio:number;porcentaje:number;mes:number;anio:number};
async function sha256(value:string){const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return [...new Uint8Array(bytes)].map(byte=>byte.toString(16).padStart(2,"0")).join("")}
function isoDate(value:string){const match=value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);if(!match)throw Error(`Fecha de liquidación inválida: ${value}`);return `${match[3]}-${match[2].padStart(2,"0")}-${match[1].padStart(2,"0")}`}
async function parseWinePrices(file:File):Promise<WinePrice[]>{
 const XLSX=await import("xlsx");const workbook=XLSX.read(await file.arrayBuffer(),{type:"array"});const sheet=workbook.Sheets[workbook.SheetNames[0]];if(!sheet)throw Error("El archivo no contiene una hoja de datos.");
 const sourceRows=XLSX.utils.sheet_to_json<Record<string,unknown>>(sheet,{defval:"",raw:false});if(!sourceRows.length)throw Error("El archivo no contiene precios.");
 const output:WinePrice[]=[];
 for(const [index,source] of sourceRows.entries()){
  const row=Object.fromEntries(Object.entries(source).map(([key,value])=>[normalized(key),String(value).trim()]));const required=["sucursal","cosecha","zona","categoria_codigo","categoria_detalle","liquidacion","articulo_codigo","articulo_detalle","precio","porcentaje","mes","ano"];
  if(required.some(key=>!(key in row)))throw Error("Las columnas no corresponden al comprobante de precios de SICOVI.");if(!row.articulo_codigo||!row.liquidacion)throw Error(`Fila ${index+2}: faltan datos obligatorios.`);
  const liquidacion=isoDate(row.liquidacion),clave=await sha256([row.sucursal,row.cosecha,row.zona,row.categoria_codigo,liquidacion,row.articulo_codigo].join("|"));
  output.push({clave,sucursal:row.sucursal,cosecha:Number(row.cosecha),zona:row.zona,categoriaCodigo:row.categoria_codigo,categoriaDetalle:row.categoria_detalle,liquidacion,articuloCodigo:row.articulo_codigo,articuloDetalle:row.articulo_detalle,precio:numberValue(row.precio),porcentaje:numberValue(row.porcentaje),mes:Number(row.mes),anio:Number(row.ano)});
 }
 return output;
}

export default function ImportPanel(){
 const [entity,setEntity]=useState<Entity>("vinedos"),[rows,setRows]=useState<Row[]>([]),[validation,setValidation]=useState<Validation|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function read(file?:File){setValidation(null);setRows([]);setMessage("");if(!file)return;try{if(file.size>1500000)throw Error("El archivo supera 1,5 MB.");let values:Row[];if(entity==="vales_sia")values=parseSiaVouchers(await file.text());else if(entity==="liquidaciones_sia")values=await parseSiaSettlements(file);else if(entity==="precios_vino")values=await parseWinePrices(file);else{const text=await file.text();values=entity==="vinedos"?parseSiaExcel(text):parseCsv(text);}if(entity==="liquidaciones")values=values.map(row=>({...row,recepciones:String(row.recepciones||"").split(/[|;]/).map(value=>value.trim()).filter(Boolean)}));setRows(values);const varieties=entity==="vinedos"?(values as Vineyard[]).reduce((sum,item)=>sum+item.variedades.length,0):0;setMessage(entity==="vinedos"?`${values.length} viñedos y ${varieties} variedades detectados. Validá antes de importar.`:entity==="vales_sia"?`${values.length} vales detectados. Validá antes de importar.`:entity==="liquidaciones_sia"?`${values.length} liquidaciones detectadas. Validá antes de importar.`:entity==="precios_vino"?`${values.length} precios detectados. Validá antes de importar.`:`${values.length} filas leídas. Validá antes de importar.`)}catch(error){setMessage(error instanceof Error?error.message:"No se pudo leer el archivo")}}
 async function send(confirmar:boolean){setBusy(true);try{
  if(entity==="vales_sia"){
   const chunks=Array.from({length:Math.ceil(rows.length/1000)},(_,index)=>rows.slice(index*1000,(index+1)*1000));
   const total={cantidad:0,nuevos:0,actualizados:0,transmitidos:0,eliminados:0,generados:0,anulados:0};
   for(const [index,filas] of chunks.entries()){
    setMessage(`${confirmar?"Importando":"Validando"} bloque ${index+1} de ${chunks.length}…`);
    const response=await fetch("/api/importacion",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({entidad:entity,filas,confirmar})});
    const data=await response.json();if(!response.ok)throw Error(data.errores?.join("\n")||data.error);
    for(const key of Object.keys(total) as (keyof typeof total)[])total[key]+=Number(data[key]||0);
   }
   if(confirmar){setMessage(`${total.cantidad} vales importados: ${total.nuevos} nuevos y ${total.actualizados} actualizados.`);setRows([]);setValidation(null);}
   else{setValidation(total);setMessage(`${total.cantidad} vales válidos: ${total.nuevos} nuevos, ${total.actualizados} para actualizar, ${total.transmitidos} transmitidos, ${total.eliminados} eliminados, ${total.generados} generados y ${total.anulados} anulados.`);}
   return;
  }const response=await fetch("/api/importacion",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({entidad:entity,filas:rows,confirmar})});const data=await response.json();if(!response.ok)throw Error(data.errores?.join("\n")||data.error);if(confirmar){setMessage(entity==="vinedos"?`${data.importados} viñedos y ${data.variedades||0} variedades importados correctamente.`:entity==="liquidaciones_sia"?`${data.importados} liquidaciones importadas: ${data.vinculados} vinculadas y ${data.noVinculados} pendientes de vinculación.`:entity==="precios_vino"?`${data.importados} precios importados. Los productores ya pueden consultar el período vigente.`:`${data.importados} registros importados correctamente.`);setRows([]);setValidation(null);}else{setValidation(data);setMessage(entity==="vinedos"?`${data.cantidad} viñedos válidos: ${data.nuevos} nuevos, ${data.actualizados} para actualizar y ${data.advertenciasSuperficie} diferencias de superficie.`:entity==="liquidaciones_sia"?`${data.cantidad} liquidaciones válidas: ${data.nuevos} nuevas, ${data.actualizados} para actualizar, ${data.vinculados} vinculadas y ${data.advertenciasContables} advertencias contables.`:entity==="precios_vino"?`${data.cantidad} precios válidos: ${data.nuevos} nuevos y ${data.actualizados} para actualizar. Período más reciente ${data.periodoMasReciente.slice(4,6)}/${data.periodoMasReciente.slice(0,4)} con ${data.articulosVigentes} valores vigentes.`:entity==="liquidaciones"?`${data.cantidad} liquidaciones válidas: ${data.recepciones} recepciones y ${data.kilos} kg. Se crearán como borradores.`:`${data.cantidad} filas válidas. Revisá la vista previa y confirmá.`)}}catch(error){setValidation(null);setMessage(error instanceof Error?error.message:"No se pudo completar la importación")}finally{setBusy(false)}}
 function template(){if(entity==="vinedos"||entity==="liquidaciones_sia"||entity==="precios_vino"||entity==="vales_sia")return;const url=URL.createObjectURL(new Blob([templates[entity]+"\n"],{type:"text/csv;charset=utf-8"}));const anchor=document.createElement("a");anchor.href=url;anchor.download=`plantilla-${entity}.csv`;anchor.click();URL.revokeObjectURL(url)}
 async function downloadIds(){try{const [producers,farms]=await Promise.all([fetch("/api/productores"),fetch("/api/fincas")]);if(!producers.ok||!farms.ok)throw Error();const url=URL.createObjectURL(new Blob([JSON.stringify({productores:await producers.json(),fincas:await farms.json()},null,2)],{type:"application/json"}));const anchor=document.createElement("a");anchor.href=url;anchor.download="referencias-importacion.json";anchor.click();URL.revokeObjectURL(url)}catch{setMessage("No se pudieron descargar las referencias.")}}
 const vineyards=rows as Vineyard[];
 return <>
  <div className="title"><div><h1>Importación controlada</h1><p>Excel de SICOVI o CSV. SIVIPRO valida y muestra los cambios antes de guardar.</p></div></div>
  <section className="panel form">
   <label>Datos a importar<select disabled={busy} value={entity} onChange={event=>{setEntity(event.target.value as Entity);setRows([]);setValidation(null);setMessage("")}}><option value="vinedos">Viñedos de SICOVI</option><option value="vales_sia">Vales históricos de SICOVI</option><option value="productores">Productores</option><option value="fincas">Fincas</option><option value="recepciones">Recepciones</option><option value="liquidaciones_sia">Liquidaciones de Cuota Ajustable (SICOVI)</option><option value="precios_vino">Precios del vino de SICOVI</option><option value="liquidaciones">Liquidaciones de Elaboración por recepciones (CSV)</option></select></label>
   {entity!=="vinedos"&&entity!=="liquidaciones_sia"&&entity!=="precios_vino"&&entity!=="vales_sia"&&<button onClick={template}>Descargar encabezados CSV</button>}
   {entity!=="vinedos"&&entity!=="liquidaciones_sia"&&entity!=="precios_vino"&&entity!=="vales_sia"&&<button onClick={()=>void downloadIds()}>Descargar referencias de productores y fincas</button>}
   <label>{entity==="vinedos"?"Archivo Excel exportado por SICOVI":entity==="vales_sia"?"Listado de vales de SICOVI (.csv)":entity==="liquidaciones_sia"?"Liquidaciones de Cuota Ajustable de SICOVI (.xls o .xlsx)":entity==="precios_vino"?"Comprobante de precios de SICOVI (.xlsx)":"Archivo CSV"}<input key={entity} type="file" accept={entity==="vinedos"?".xls,.html,.htm":entity==="liquidaciones_sia"?".xls,.xlsx":entity==="precios_vino"?".xlsx":".csv"} disabled={busy} onChange={event=>void read(event.target.files?.[0])}/></label>
   <p>{entity==="vinedos"?"Las filas se agrupan por código de viñedo. Cada variedad se conserva con sus hectáreas de espaldero alto, espaldero bajo y parral. Los códigos existentes se actualizan sin duplicarse.":entity==="vales_sia"?"Cada vale conserva la información histórica original. Los números existentes se actualizan sin duplicarse y no se inventan pesos ni variedades.":entity==="liquidaciones_sia"?"Importa las liquidaciones económicas de Cuota Ajustable. Conserva comprobante, período, cuota, total, IVA, neto y todas las retenciones; reconoce importes argentinos y períodos AAAAMM o MM/AAAA.":entity==="precios_vino"?"Se guarda el historial completo por cosecha, producto y fecha de liquidación. En el portal del productor se publican automáticamente los vinos y mostos del período más reciente.":entity==="liquidaciones"?"Importa Liquidaciones de Elaboración vinculadas a recepciones. Cada una se crea como borrador para revisión; usá los identificadores de recepción separados por | o ; y expresá los importes en pesos.":"Importá primero productores. En fincas y recepciones, productorId es el identificador del padrón; fincaId es opcional."}</p>
   <pre role="status" style={{whiteSpace:"pre-wrap"}}>{message}</pre>
   <div className="dialogActions"><button disabled={busy||!rows.length} onClick={()=>void send(false)}>Validar archivo</button><button className="primary" disabled={busy||!validation} onClick={()=>void send(true)}>{busy?"Procesando…":"Confirmar importación"}</button></div>
  </section>
  {validation?.advertencias?.length?<section className="panel"><h2>{entity==="liquidaciones_sia"?"Advertencias contables para revisión":"Diferencias de superficie para revisión"}</h2><p>No bloquean la carga y quedan informadas en la auditoría.</p><ul>{validation.advertencias.slice(0,20).map(item=><li key={item}>{item}</li>)}</ul>{validation.advertencias.length>20&&<p>Y {validation.advertencias.length-20} diferencias más.</p>}</section>:null}
  {rows.length>0&&entity==="vinedos"&&<section className="panel tablePanel"><h2>Vista previa: primeros 10 viñedos</h2><table><thead><tr><th>Código</th><th>Titular</th><th>Localidad</th><th>Sup. cultivada</th><th>Variedades</th></tr></thead><tbody>{vineyards.slice(0,10).map(v=><tr key={v.codigo}><td>{v.codigo}</td><td>{v.titularVinedo}</td><td>{v.localidad||"—"}</td><td>{v.superficieCultivada.toFixed(4)} ha</td><td>{v.variedades.length}</td></tr>)}</tbody></table></section>}
  {rows.length>0&&entity==="liquidaciones_sia"&&<section className="panel tablePanel"><h2>Vista previa: primeras 10 liquidaciones</h2><table><thead><tr><th>Secuencial</th><th>Productor</th><th>Período</th><th>Comprobante</th><th>Total</th><th>IVA</th><th>Neto</th></tr></thead><tbody>{(rows as SiaSettlement[]).slice(0,10).map(row=><tr key={row.secuencial}><td>{row.secuencial}</td><td>{row.detalle}</td><td>{row.periodo.slice(4,6)}/{row.periodo.slice(0,4)}</td><td>{row.tipo}-{row.boca}-{row.numero}</td><td>{row.total.toLocaleString("es-AR",{style:"currency",currency:"ARS"})}</td><td>{row.iva.toLocaleString("es-AR",{style:"currency",currency:"ARS"})}</td><td>{row.neto.toLocaleString("es-AR",{style:"currency",currency:"ARS"})}</td></tr>)}</tbody></table></section>}
  {rows.length>0&&entity==="precios_vino"&&<section className="panel tablePanel"><h2>Vista previa: primeros 10 precios</h2><table><thead><tr><th>Producto</th><th>Cosecha</th><th>Liquidación</th><th>Período</th><th>Precio</th><th>Porcentaje</th></tr></thead><tbody>{(rows as WinePrice[]).slice(0,10).map(row=><tr key={row.clave}><td>{row.articuloDetalle}</td><td>{row.cosecha}</td><td>{new Date(row.liquidacion+"T12:00:00").toLocaleDateString("es-AR")}</td><td>{String(row.mes).padStart(2,"0")}/{row.anio}</td><td>{row.precio.toLocaleString("es-AR",{style:"currency",currency:"ARS",minimumFractionDigits:2,maximumFractionDigits:5})}</td><td>{row.porcentaje}%</td></tr>)}</tbody></table></section>}
  {rows.length>0&&entity!=="vinedos"&&entity!=="liquidaciones_sia"&&entity!=="precios_vino"&&<section className="panel tablePanel"><h2>Vista previa: primeras 10 filas</h2><table><thead><tr>{Object.keys(rows[0]).map(key=><th key={key}>{key}</th>)}</tr></thead><tbody>{rows.slice(0,10).map((row,index)=><tr key={index}>{Object.entries(row).map(([key,value])=><td key={key}>{String(value)}</td>)}</tr>)}</tbody></table></section>}
 </>;
}
