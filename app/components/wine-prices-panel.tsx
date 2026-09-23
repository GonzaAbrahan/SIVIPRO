"use client";
import {safeFetch as fetch} from "@/lib/browser-api";
import {useEffect,useMemo,useState} from "react";

type WinePrice={articuloCodigo:string;articuloDetalle:string;cosecha:number;precio:string;porcentaje:string;liquidacion:string;mes:number;anio:number};
type AccountData={preciosVino:WinePrice[]};

const money=(value:string)=>Number(value).toLocaleString("es-AR",{style:"currency",currency:"ARS",minimumFractionDigits:2,maximumFractionDigits:5});

export default function WinePricesPanel(){
 const [data,setData]=useState<AccountData|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[query,setQuery]=useState("");
 useEffect(()=>{fetch("/api/mi-cuenta",{cache:"no-store"}).then(async response=>{const body=await response.json();if(!response.ok)throw new Error(body.error);setData(body)}).catch(reason=>setError(reason.message||"No fue posible consultar los precios.")).finally(()=>setLoading(false))},[]);
 const prices=data?.preciosVino||[];
 const visible=useMemo(()=>prices.filter(item=>`${item.articuloCodigo} ${item.articuloDetalle} ${item.cosecha}`.toLowerCase().includes(query.toLowerCase())),[prices,query]);
 if(loading)return <div className="portalLoading">Consultando precios publicados…</div>;
 if(error)return <div className="notice"><b>No pudimos cargar los precios</b><span>{error}</span></div>;
 const latest=prices[0];
 return <div className="producerModule">
  <section className="producerModuleHero">
   <div><small>INFORMACIÓN ECONÓMICA</small><h1>Precio del vino</h1><p>Valores publicados por la cooperativa para tu consulta.</p></div>
   {latest&&<span className="modulePeriod">Período {String(latest.mes).padStart(2,"0")}/{latest.anio}</span>}
  </section>
  <div className="moduleStats">
   <article><span>Productos publicados</span><b>{prices.length}</b></article>
   <article><span>Cosecha</span><b>{latest?.cosecha||"—"}</b></article>
   <article><span>Fecha de liquidación</span><b>{latest?new Date(latest.liquidacion+"T12:00:00").toLocaleDateString("es-AR"):"—"}</b></article>
  </div>
  <section className="panel modulePanel">
   <div className="modulePanelHeader"><div><small>LISTADO DE VALORES</small><h2>Valores vigentes</h2></div><label className="moduleSearch">Buscar producto<input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Código, nombre o cosecha"/></label></div>
   {visible.length?<div className="tablePanel"><table><thead><tr><th>Producto</th><th>Código</th><th>Cosecha</th><th>Precio</th><th>Porcentaje</th></tr></thead><tbody>{visible.map(item=><tr key={`${item.articuloCodigo}-${item.cosecha}`}><td><b>{item.articuloDetalle}</b></td><td>{item.articuloCodigo}</td><td>{item.cosecha}</td><td><b>{money(item.precio)}</b></td><td>{Number(item.porcentaje).toLocaleString("es-AR",{maximumFractionDigits:4})}%</td></tr>)}</tbody></table></div>:<div className="moduleEmpty"><b>Sin resultados</b><span>{prices.length?"Probá con otro nombre, código o cosecha.":"Todavía no hay precios publicados por la cooperativa."}</span></div>}
  </section>
 </div>;
}
