"use client";
import {safeFetch as fetch} from "@/lib/browser-api";
import {useEffect,useMemo,useState} from "react";

type Receipt={id:string;fechaHora:string;numeroVale:string;oblea:string|null;variedad:string;pesoNeto:number;tenorAzucar:string|null};
type Document={id:string;recepcionId:string|null;nombre:string;tipoMime:string|null};
type Historical={numeroVale:string;fecha:string;obleaInv:string;estado:string;razonSocial:string;productorInv:string|null;tipoCosecha:string;modoPesada:string;estadoConformidad:"pendiente"|"conforme"|"observado";observacion:string|null;revisadoEn:string|null};
type AccountData={recepciones:Receipt[];documentos:Document[];valesHistoricos:Historical[];resumen:{recepciones:number;kilos:number;valesHistoricos:number}};

type CombinedRow={key:string;timestamp:number;fecha:string;origen:"SIVIPRO"|"SICOVI";numeroVale:string;oblea:string|null;detalle:string;peso:number|null;azucar:string|null;documento:{href:string;label:string}|null;historical:Historical|null};

export default function ProducerDeliveriesPanel(){
 const [data,setData]=useState<AccountData|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[source,setSource]=useState<"todos"|"SIVIPRO"|"SICOVI">("todos"),[reviewing,setReviewing]=useState<string|null>(null),[message,setMessage]=useState("");
 useEffect(()=>{fetch("/api/mi-cuenta",{cache:"no-store"}).then(async response=>{const body=await response.json();if(!response.ok)throw new Error(body.error);setData(body)}).catch(reason=>setError(reason.message||"No fue posible consultar las entregas.")).finally(()=>setLoading(false))},[]);
 const rows=useMemo<CombinedRow[]>(()=>{if(!data)return [];const current=data.recepciones.map(item=>{const doc=data.documentos.find(document=>document.recepcionId===item.id);return {key:`actual-${item.id}`,timestamp:new Date(item.fechaHora).getTime(),fecha:item.fechaHora,origen:"SIVIPRO" as const,numeroVale:item.numeroVale,oblea:item.oblea,detalle:item.variedad,peso:item.pesoNeto,azucar:item.tenorAzucar,documento:doc?{href:`/api/documentos/${doc.id}`,label:doc.nombre}:{href:`/api/recepciones/${item.id}/documento`,label:"Ver PDF"},historical:null};});const historical=data.valesHistoricos.map(item=>({key:`historico-${item.numeroVale}`,timestamp:new Date(item.fecha+"T12:00:00").getTime(),fecha:item.fecha+"T12:00:00",origen:"SICOVI" as const,numeroVale:item.numeroVale,oblea:item.obleaInv,detalle:`${item.tipoCosecha} · ${item.modoPesada}`,peso:null,azucar:null,documento:{href:`/api/vales-sia/${encodeURIComponent(item.numeroVale)}/documento`,label:"Ver PDF"},historical:item}));return [...current,...historical].sort((a,b)=>b.timestamp-a.timestamp)},[data]);
 const visible=source==="todos"?rows:rows.filter(row=>row.origen===source);
 async function review(numeroVale:string,estado:"conforme"|"observado"){
  const observacion=estado==="observado"?window.prompt("Indica qué debe revisar la cooperativa en este vale:")?.trim()||"":"";
  if(estado==="observado"&&!observacion)return;
  setReviewing(numeroVale);setMessage("");
  const response=await fetch(`/api/vales-sia/${encodeURIComponent(numeroVale)}/conformidad`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({estado,observacion})});
  const body=await response.json().catch(()=>({}));
  if(!response.ok){setMessage(body.error||"No se pudo registrar la respuesta.");setReviewing(null);return;}
  setData(current=>current?{...current,valesHistoricos:current.valesHistoricos.map(item=>item.numeroVale===numeroVale?{...item,...body}:item)}:current);
  setMessage(estado==="conforme"?`Vale ${numeroVale}: conformidad registrada.`:`Vale ${numeroVale}: observación enviada.`);setReviewing(null);
 }
 if(loading)return <div className="portalLoading">Reuniendo tus entregas…</div>;
 if(error)return <div className="notice"><b>No pudimos cargar tus entregas</b><span>{error}</span></div>;
 return <div className="producerModule">
  <section className="producerModuleHero"><div><small>TRAZABILIDAD DEL PRODUCTOR</small><h1>Entregas y Recepciones INV</h1><p>Tus entregas actuales y el historial documental en un mismo lugar.</p></div><span className="sourceBadge historical">Histórico SICOVI</span></section>
  <div className="moduleStats">
   <article><span>Entregas SIVIPRO</span><b>{data?.resumen.recepciones||0}</b></article>
   <article><span>Recepciones históricas</span><b>{data?.resumen.valesHistoricos||0}</b></article>
   <article><span>Uva registrada</span><b>{(data?.resumen.kilos||0).toLocaleString("es-AR")} kg</b></article>
  </div>
  <div className="historicalExplanation"><b>¿Qué son las Recepciones INV?</b><span>Son entregas históricas migradas desde SICOVI. Se conservan junto con las nuevas entregas para ofrecer una trazabilidad completa.</span></div>
  <section className="panel modulePanel">
   <div className="modulePanelHeader"><div><small>MIS MOVIMIENTOS</small><h2>Historial unificado</h2></div><div className="sourceFilters" aria-label="Filtrar por origen"><button className={source==="todos"?"active":""} onClick={()=>setSource("todos")}>Todos</button><button className={source==="SIVIPRO"?"active":""} onClick={()=>setSource("SIVIPRO")}>Actuales</button><button className={source==="SICOVI"?"active":""} onClick={()=>setSource("SICOVI")}>Históricos INV</button></div></div>
   {message&&<div className="notice"><b>Recepciones INV</b><span>{message}</span></div>}
   {visible.length?<div className="tablePanel combinedDeliveries"><table><thead><tr><th>Fecha</th><th>Origen</th><th>Vale / oblea</th><th>Detalle</th><th>Peso neto</th><th>Documento</th><th>Estado / acción</th></tr></thead><tbody>{visible.map(row=><tr key={row.key}><td>{new Date(row.fecha).toLocaleDateString("es-AR")}</td><td><span className={`sourceBadge ${row.origen==="SICOVI"?"historical":"current"}`}>{row.origen==="SICOVI"?"Histórico SICOVI":"Actual SIVIPRO"}</span></td><td><b>{row.numeroVale}</b><br/><small>{row.oblea||"Sin oblea"}</small></td><td>{row.detalle}{row.azucar&&<><br/><small>{row.azucar} g/l de azúcar</small></>}</td><td>{row.peso===null?"—":<b>{row.peso.toLocaleString("es-AR")} kg</b>}</td><td>{row.documento?<a href={row.documento.href} target="_blank" rel="noreferrer">{row.documento.label}</a>:"Pendiente"}</td><td>{row.historical?<div className="historicalActions"><b>{row.historical.estadoConformidad[0].toUpperCase()+row.historical.estadoConformidad.slice(1)}</b>{row.historical.observacion&&<small>{row.historical.observacion}</small>}<div><button className="primary" disabled={reviewing===row.numeroVale} onClick={()=>void review(row.numeroVale,"conforme")}>Conforme</button><button disabled={reviewing===row.numeroVale} onClick={()=>void review(row.numeroVale,"observado")}>Observar</button></div></div>:<span className="statusOk">Registrada</span>}</td></tr>)}</tbody></table></div>:<div className="moduleEmpty"><b>Sin entregas en esta vista</b><span>Elegí otro filtro para consultar el historial disponible.</span></div>}
  </section>
 </div>;
}
