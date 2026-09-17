"use client";

import {useState} from "react";
import {parseCsv} from "@/lib/csv.mjs";

type Entity="vinedos"|"productores"|"fincas"|"recepciones"|"liquidaciones";
type Row=Record<string,unknown>;
type Variety={codigo:string;nombre:string;hectareasEspalderoAlto:number;hectareasEspalderoBajo:number;hectareasParral:number};
type Vineyard=Row&{codigo:string;titularVinedo:string;localidad?:string;superficieCultivada:number;variedades:Variety[]};
type Validation={cantidad:number;variedades?:number;nuevos?:number;actualizados?:number;advertenciasSuperficie?:number;advertencias?:string[]};

const templates:Record<Exclude<Entity,"vinedos">,string>={
 productores:"nombre,cuit,numeroSocio,inv,telefono,email,domicilio",
 fincas:"productorId,codigo,nombre,distrito,domicilio",
 recepciones:"productorId,fincaId,numeroVale,fechaHora,variedad,pesoBruto,tara",
 liquidaciones:"productorId,recepciones,precioPorKg,bonificacion,descuento,detalle"
};

function normalized(value:string){return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"")}
function numberValue(value:string){const clean=value.trim().replace(/\s/g,"").replace(",",".");const parsed=Number(clean);return Number.isFinite(parsed)?parsed:0}
function booleanValue(value:string){return ["si","sí","true","1","adhiere"].includes(value.trim().toLowerCase())}

function parseSiaExcel(text:string):Vineyard[]{
 const document=new DOMParser().parseFromString(text,"text/html");
 const table=document.querySelector("table");if(!table)throw Error("El archivo no contiene una tabla reconocible de SIA Coop.");
 const tableRows=[...table.querySelectorAll("tr")];if(tableRows.length<2)throw Error("El archivo no contiene registros.");
 const headers=[...tableRows[0].querySelectorAll("th,td")].map(cell=>normalized(cell.textContent||""));
 const required=["titular_vinedo","sup_total_ha","sup_cultivada_ha","variedad"];
 if(required.some(header=>!headers.includes(header))||(!headers.includes("cod_vinedo")&&!headers.includes("vinedo")))throw Error("Las columnas del archivo no corresponden a la exportación de viñedos de SIA Coop.");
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

export default function ImportPanel(){
 const [entity,setEntity]=useState<Entity>("vinedos"),[rows,setRows]=useState<Row[]>([]),[validation,setValidation]=useState<Validation|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function read(file?:File){setValidation(null);setRows([]);setMessage("");if(!file)return;try{if(file.size>1500000)throw Error("El archivo supera 1,5 MB.");const text=await file.text();let values:Row[]=entity==="vinedos"?parseSiaExcel(text):parseCsv(text);if(entity==="liquidaciones")values=values.map(row=>({...row,recepciones:String(row.recepciones||"").split(/[|;]/).map(value=>value.trim()).filter(Boolean)}));setRows(values);const varieties=entity==="vinedos"?(values as Vineyard[]).reduce((sum,item)=>sum+item.variedades.length,0):0;setMessage(entity==="vinedos"?`${values.length} viñedos y ${varieties} variedades detectados. Validá antes de importar.`:`${values.length} filas leídas. Validá antes de importar.`)}catch(error){setMessage(error instanceof Error?error.message:"No se pudo leer el archivo")}}
 async function send(confirmar:boolean){setBusy(true);try{const response=await fetch("/api/importacion",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({entidad:entity,filas:rows,confirmar})});const data=await response.json();if(!response.ok)throw Error(data.errores?.join("\n")||data.error);if(confirmar){setMessage(entity==="vinedos"?`${data.importados} viñedos y ${data.variedades||0} variedades importados correctamente.`:`${data.importados} registros importados correctamente.`);setRows([]);setValidation(null);}else{setValidation(data);setMessage(entity==="vinedos"?`${data.cantidad} viñedos válidos: ${data.nuevos} nuevos, ${data.actualizados} para actualizar y ${data.advertenciasSuperficie} diferencias de superficie.`:entity==="liquidaciones"?`${data.cantidad} liquidaciones válidas: ${data.recepciones} recepciones y ${data.kilos} kg. Se crearán como borradores.`:`${data.cantidad} filas válidas. Revisá la vista previa y confirmá.`)}}catch(error){setValidation(null);setMessage(error instanceof Error?error.message:"No se pudo completar la importación")}finally{setBusy(false)}}
 function template(){if(entity==="vinedos")return;const url=URL.createObjectURL(new Blob([templates[entity]+"\n"],{type:"text/csv;charset=utf-8"}));const anchor=document.createElement("a");anchor.href=url;anchor.download=`plantilla-${entity}.csv`;anchor.click();URL.revokeObjectURL(url)}
 async function downloadIds(){try{const [producers,farms]=await Promise.all([fetch("/api/productores"),fetch("/api/fincas")]);if(!producers.ok||!farms.ok)throw Error();const url=URL.createObjectURL(new Blob([JSON.stringify({productores:await producers.json(),fincas:await farms.json()},null,2)],{type:"application/json"}));const anchor=document.createElement("a");anchor.href=url;anchor.download="referencias-importacion.json";anchor.click();URL.revokeObjectURL(url)}catch{setMessage("No se pudieron descargar las referencias.")}}
 const vineyards=rows as Vineyard[];
 return <>
  <div className="title"><div><h1>Importación controlada</h1><p>Excel de SIA Coop o CSV. SIVIPRO valida y muestra los cambios antes de guardar.</p></div></div>
  <section className="panel form">
   <label>Datos a importar<select disabled={busy} value={entity} onChange={event=>{setEntity(event.target.value as Entity);setRows([]);setValidation(null);setMessage("")}}><option value="vinedos">Viñedos de SIA Coop</option><option value="productores">Productores</option><option value="fincas">Fincas</option><option value="recepciones">Recepciones</option><option value="liquidaciones">Liquidaciones</option></select></label>
   {entity!=="vinedos"&&<button onClick={template}>Descargar encabezados CSV</button>}
   {entity!=="vinedos"&&<button onClick={()=>void downloadIds()}>Descargar referencias de productores y fincas</button>}
   <label>{entity==="vinedos"?"Archivo Excel exportado por SIA Coop":"Archivo CSV"}<input key={entity} type="file" accept={entity==="vinedos"?".xls,.html,.htm":".csv"} disabled={busy} onChange={event=>void read(event.target.files?.[0])}/></label>
   <p>{entity==="vinedos"?"Las filas se agrupan por código de viñedo. Cada variedad se conserva con sus hectáreas de espaldero alto, espaldero bajo y parral. Los códigos existentes se actualizan sin duplicarse.":entity==="liquidaciones"?"Cada liquidación se crea como borrador. Usá los identificadores de recepción separados por | o ;. El precio, la bonificación y el descuento se expresan en pesos.":"Importá primero productores. En fincas y recepciones, productorId es el identificador del padrón; fincaId es opcional."}</p>
   <pre role="status" style={{whiteSpace:"pre-wrap"}}>{message}</pre>
   <div className="dialogActions"><button disabled={busy||!rows.length} onClick={()=>void send(false)}>Validar archivo</button><button className="primary" disabled={busy||!validation} onClick={()=>void send(true)}>{busy?"Procesando…":"Confirmar importación"}</button></div>
  </section>
  {validation?.advertencias?.length?<section className="panel"><h2>Diferencias de superficie para revisión</h2><p>No bloquean la carga y quedan informadas en la auditoría.</p><ul>{validation.advertencias.slice(0,20).map(item=><li key={item}>{item}</li>)}</ul>{validation.advertencias.length>20&&<p>Y {validation.advertencias.length-20} diferencias más.</p>}</section>:null}
  {rows.length>0&&entity==="vinedos"&&<section className="panel tablePanel"><h2>Vista previa: primeros 10 viñedos</h2><table><thead><tr><th>Código</th><th>Titular</th><th>Localidad</th><th>Sup. cultivada</th><th>Variedades</th></tr></thead><tbody>{vineyards.slice(0,10).map(v=><tr key={v.codigo}><td>{v.codigo}</td><td>{v.titularVinedo}</td><td>{v.localidad||"—"}</td><td>{v.superficieCultivada.toFixed(4)} ha</td><td>{v.variedades.length}</td></tr>)}</tbody></table></section>}
  {rows.length>0&&entity!=="vinedos"&&<section className="panel tablePanel"><h2>Vista previa: primeras 10 filas</h2><table><thead><tr>{Object.keys(rows[0]).map(key=><th key={key}>{key}</th>)}</tr></thead><tbody>{rows.slice(0,10).map((row,index)=><tr key={index}>{Object.entries(row).map(([key,value])=><td key={key}>{String(value)}</td>)}</tr>)}</tbody></table></section>}
 </>;
}
