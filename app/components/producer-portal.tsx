"use client";
import {safeFetch as fetch} from "@/lib/browser-api";
import {useEffect,useState} from "react";

type Variety={codigo:string;nombre:string;hectareasEspalderoAlto:string;hectareasEspalderoBajo:string;hectareasParral:string};
type Vineyard={id:string;codigo:string;empresa:string|null;titularVinedo:string;domicilio:string|null;localidad:string|null;superficieTotal:string;superficieCultivada:string;activo:boolean;fondoSolidario:boolean;variedades:Variety[]};
type Data={
 productor:{numeroSocio:string|null;nombre:string;cuit:string|null;inv:string|null;telefono:string|null;email:string|null;domicilio:string|null};
 fincas:Array<{id:string;codigo:string;nombre:string;distrito:string|null;departamento:string|null;superficieTotal:string|null;superficieVid:string|null;riego:string|null}>;
 vinedos:Vineyard[];
 recepciones:Array<{id:string;fechaHora:string;numeroVale:string;oblea:string|null;variedad:string;pesoNeto:number;tenorAzucar:string|null}>;
 documentos:Array<{id:string;recepcionId:string|null;nombre:string;tipoMime:string|null}>;
 valesHistoricos:Array<{numeroVale:string;fecha:string;obleaInv:string;estado:string;razonSocial:string;productorInv:string|null;tipoCosecha:string;modoPesada:string;estadoConformidad:"pendiente"|"conforme"|"observado";observacion:string|null;revisadoEn:string|null}>;
 preciosVino:Array<{articuloCodigo:string;articuloDetalle:string;cosecha:number;precio:string;porcentaje:string;liquidacion:string;mes:number;anio:number}>;
 resumen:{fincas:number;vinedos:number;recepciones:number;kilos:number;documentos:number;valesHistoricos:number};
};

function hectares(value:string){return Number(value).toLocaleString("es-AR",{minimumFractionDigits:0,maximumFractionDigits:4})+" ha";}

export default function ProducerPortal(){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[reviewing,setReviewing]=useState<string|null>(null),[reviewMessage,setReviewMessage]=useState("");
 useEffect(()=>{fetch("/api/mi-cuenta",{cache:"no-store"}).then(async response=>{const body=await response.json();if(!response.ok)throw new Error(body.error);setData(body)}).catch(reason=>setError(reason.message||"No fue posible consultar tu información.")).finally(()=>setLoading(false))},[]);
 async function review(numeroVale:string,estado:"conforme"|"observado"){
  const observacion=estado==="observado"?window.prompt("Indica qué debe revisar la cooperativa en este vale:")?.trim()||"":"";
  if(estado==="observado"&&!observacion)return;
  setReviewing(numeroVale);setReviewMessage("");
  const response=await fetch(`/api/vales-sia/${encodeURIComponent(numeroVale)}/conformidad`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({estado,observacion})});
  const body=await response.json().catch(()=>({}));
  if(!response.ok){setReviewMessage(body.error||"No se pudo registrar la conformidad.");setReviewing(null);return;}
  setData(current=>current?{...current,valesHistoricos:current.valesHistoricos.map(item=>item.numeroVale===numeroVale?{...item,...body}:item)}:current);
  setReviewMessage(estado==="conforme"?`Vale ${numeroVale}: conformidad registrada.`:`Vale ${numeroVale}: observación enviada.`);setReviewing(null);
 }
 if(loading)return <div className="portalLoading">Preparando tu portal privado…</div>;
 if(error)return <><div className="producerPortalHero"><div><small>PORTAL DEL PRODUCTOR</small><h1>Bienvenido a SIVIPRO</h1><p>Tu espacio privado dentro de la cooperativa.</p></div></div><div className="notice"><b>Vinculación pendiente</b><span>{error}</span></div></>;
 if(!data)return null;
 return <>
  <div className="producerPortalHero"><div><small>PORTAL DEL PRODUCTOR</small><h1>{data.productor.nombre}</h1><p>Socio {data.productor.numeroSocio||"pendiente"} · INV {data.productor.inv||"pendiente"}</p></div><span>Información personal protegida</span></div>
  <div className="metrics">
   <article><span>Mis viñedos</span><b>{data.resumen.vinedos}</b><small>Viñedos vinculados</small></article>
   <article><span>Mis entregas</span><b>{data.resumen.recepciones}</b><small>Recepciones registradas</small></article>
   <article><span>Uva entregada</span><b>{data.resumen.kilos.toLocaleString("es-AR")} kg</b><small>Total histórico cargado</small></article>
   <article><span>Mis documentos</span><b>{data.resumen.documentos}</b><small>Comprobantes privados</small></article>
  </div>
  <div className="producerPortalGrid">
   <section className="panel producerIdentity"><small>MI FICHA</small><h2>Datos del productor</h2><dl><div><dt>CUIT</dt><dd>{data.productor.cuit||"Pendiente"}</dd></div><div><dt>Inscripciones INV</dt><dd>{data.productor.inv||"Pendiente"}</dd></div><div><dt>Teléfono</dt><dd>{data.productor.telefono||"Pendiente"}</dd></div><div><dt>Correo</dt><dd>{data.productor.email||"Pendiente"}</dd></div><div><dt>Domicilio</dt><dd>{data.productor.domicilio||"Pendiente"}</dd></div></dl></section>
   <section className="panel"><small>MIS VIÑEDOS</small><h2>Producción vitivinícola</h2>{data.vinedos.length?data.vinedos.map(vineyard=><article className="portalItem" key={vineyard.id}><b>{vineyard.codigo} · {vineyard.empresa||vineyard.titularVinedo}</b><span>{[vineyard.localidad,vineyard.domicilio].filter(Boolean).join(" · ")||"Ubicación pendiente"}</span><small>{hectares(vineyard.superficieTotal)} totales · {hectares(vineyard.superficieCultivada)} cultivadas</small><small>{vineyard.variedades.length?vineyard.variedades.map(item=>item.nombre).join(", "):"Variedades pendientes"}</small></article>):<p>Sin viñedos vinculados. Administración puede revisar la coincidencia con el titular registrado.</p>}</section>
  </div>
  {data.fincas.length>0&&<section className="panel"><small>MIS FINCAS</small><h2>Otros establecimientos</h2>{data.fincas.map(farm=><article className="portalItem" key={farm.id}><b>{farm.codigo} · {farm.nombre}</b><span>{[farm.distrito,farm.departamento].filter(Boolean).join(", ")||"Ubicación pendiente"}</span><small>{farm.superficieTotal?farm.superficieTotal+" ha":"Superficie pendiente"}{farm.superficieVid?" · "+farm.superficieVid+" ha de vid":""}</small></article>)}</section>}
  <section className="panel portalDeliveries"><div><small>MIS ENTREGAS</small><h2>Recepciones de uva</h2></div>{data.recepciones.length?<div className="tablePanel"><table><thead><tr><th>Fecha</th><th>Vale / oblea</th><th>Variedad</th><th>Peso neto</th><th>Azúcar</th><th>Documento</th></tr></thead><tbody>{data.recepciones.map(receipt=>{const doc=data.documentos.find(item=>item.recepcionId===receipt.id);return <tr key={receipt.id}><td>{new Date(receipt.fechaHora).toLocaleDateString("es-AR")}</td><td>{receipt.numeroVale}<br/><small>{receipt.oblea||"—"}</small></td><td>{receipt.variedad}</td><td><b>{receipt.pesoNeto.toLocaleString("es-AR")} kg</b></td><td>{receipt.tenorAzucar?receipt.tenorAzucar+" g/l":"—"}</td><td>{doc?<a href={`/api/documentos/${doc.id}`} target="_blank">{doc.nombre}</a>:"Pendiente"}</td></tr>})}</tbody></table></div>:<p>Sin entregas registradas.</p>}</section>
  <section className="panel portalDeliveries"><div><small>MIS VALES INV</small><h2>Documentación histórica</h2><p>Revisa el comprobante y registra tu conformidad o una observación para la cooperativa.</p></div>{reviewMessage&&<div className="notice"><b>Vales INV</b><span>{reviewMessage}</span></div>}{data.valesHistoricos.length?<div className="tablePanel"><table><thead><tr><th>Fecha</th><th>Vale / oblea</th><th>Cosecha</th><th>PDF</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{data.valesHistoricos.map(item=><tr key={item.numeroVale}><td>{new Date(item.fecha+"T12:00:00").toLocaleDateString("es-AR")}</td><td><b>{item.numeroVale}</b><br/><small>{item.obleaInv}</small></td><td>{item.tipoCosecha}<br/><small>{item.modoPesada}</small></td><td><a href={`/api/vales-sia/${encodeURIComponent(item.numeroVale)}/documento`} target="_blank" rel="noreferrer">Ver PDF</a></td><td><b>{item.estadoConformidad[0].toUpperCase()+item.estadoConformidad.slice(1)}</b>{item.observacion&&<><br/><small>{item.observacion}</small></>}</td><td><div className="dialogActions"><button className="primary" disabled={reviewing===item.numeroVale} onClick={()=>void review(item.numeroVale,"conforme")}>Conforme</button><button disabled={reviewing===item.numeroVale} onClick={()=>void review(item.numeroVale,"observado")}>Observar</button></div></td></tr>)}</tbody></table></div>:<p>Todavía no hay vales PDF vinculados a tu CUIT.</p>}</section>
  <section className="panel portalDeliveries"><div><small>PRECIO DEL VINO</small><h2>Valores vigentes</h2><p>{data.preciosVino.length?`Período ${String(data.preciosVino[0].mes).padStart(2,"0")}/${data.preciosVino[0].anio} · Liquidación ${new Date(data.preciosVino[0].liquidacion+"T12:00:00").toLocaleDateString("es-AR")}`:"Todavía no hay precios publicados."}</p></div>{data.preciosVino.length?<div className="tablePanel"><table><thead><tr><th>Producto</th><th>Cosecha</th><th>Precio</th><th>Porcentaje</th></tr></thead><tbody>{data.preciosVino.map(item=><tr key={`${item.articuloCodigo}-${item.cosecha}`}><td>{item.articuloDetalle}</td><td>{item.cosecha}</td><td><b>{Number(item.precio).toLocaleString("es-AR",{style:"currency",currency:"ARS",minimumFractionDigits:2,maximumFractionDigits:5})}</b></td><td>{Number(item.porcentaje).toLocaleString("es-AR",{maximumFractionDigits:4})}%</td></tr>)}</tbody></table></div>:null}</section>
  <div className="portalEconomy"><section className="panel"><small>CUENTA CORRIENTE</small><h2>Movimientos</h2><p>Sin movimientos económicos publicados.</p></section><section className="panel"><small>LIQUIDACIONES</small><h2>Mis liquidaciones</h2><p>Se mostrarán únicamente las liquidaciones aprobadas por la cooperativa.</p></section></div>
  <div className="notice"><b>Privacidad</b><span>Solo puedes consultar información vinculada a tu identidad. Para corregir datos, comunícate con Administración.</span></div>
 </>;
}
