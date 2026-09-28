"use client";
import {safeFetch as fetch} from "@/lib/browser-api";
import {useEffect,useMemo,useState} from "react";

type WinePrice={articuloCodigo:string;codigoExtendido:string|null;articuloDetalle:string;categoriaCodigo:string;categoriaDetalle:string;cosecha:number;precio:string;porcentaje:string;liquidacion:string;mes:number;anio:number};
type AccountData={preciosVino:WinePrice[]};
const money=(value:string)=>Number(value).toLocaleString("es-AR",{style:"currency",currency:"ARS",minimumFractionDigits:2,maximumFractionDigits:2});

export default function WinePricesPanel(){
 const [data,setData]=useState<AccountData|null>(null),[error,setError]=useState(""),[loading,setLoading]=useState(true),[query,setQuery]=useState(""),[category,setCategory]=useState("");
 useEffect(()=>{fetch("/api/mi-cuenta",{cache:"no-store"}).then(async response=>{const body=await response.json();if(!response.ok)throw new Error(body.error);setData(body)}).catch(reason=>setError(reason.message||"No fue posible consultar los precios.")).finally(()=>setLoading(false))},[]);
 const prices=data?.preciosVino||[];
 const categories=useMemo(()=>[...new Map(prices.map(item=>[item.categoriaCodigo,item.categoriaDetalle])).entries()],[prices]);
 useEffect(()=>{if(categories.length&&!categories.some(([code])=>code===category))setCategory(categories[0][0])},[category,categories]);
 const visible=useMemo(()=>prices.filter(item=>(!category||item.categoriaCodigo===category)&&`${item.articuloCodigo} ${item.codigoExtendido||""} ${item.articuloDetalle} ${item.cosecha}`.toLowerCase().includes(query.toLowerCase())),[prices,query,category]);
 if(loading)return <div className="portalLoading">Consultando precios publicados…</div>;
 if(error)return <div className="notice"><b>No pudimos cargar los precios</b><span>{error}</span></div>;
 const latest=prices[0];
 return <div className="producerModule">
  <section className="producerModuleHero"><div><small>INFORMACIÓN ECONÓMICA</small><h1>Precio del vino</h1><p>Listas oficiales publicadas por la cooperativa a partir de los valores de SICOVI.</p></div>{latest&&<span className="modulePeriod">Año {latest.anio}</span>}</section>
  <div className="moduleStats"><article><span>Categorías publicadas</span><b>{categories.length}</b></article><article><span>Productos de la categoría</span><b>{visible.length}</b></article><article><span>Actualización</span><b>{latest?new Date(latest.liquidacion+"T12:00:00").toLocaleDateString("es-AR"):"—"}</b></article></div>
  <section className="panel modulePanel">
   <div className="modulePanelHeader"><div><small>LISTAS DE PRECIOS</small><h2>Valores vigentes</h2></div><label className="moduleSearch">Buscar producto<input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Código, nombre o cosecha"/></label></div>
   <div className="priceCategoryTabs" aria-label="Categorías de precios">{categories.map(([code,name])=><button type="button" key={code} className={category===code?"active":""} aria-pressed={category===code} onClick={()=>setCategory(code)}>{name}</button>)}</div>
   {category&&<div className="activePriceCategory"><span>Categoría seleccionada</span><b>{categories.find(([code])=>code===category)?.[1]||category}</b><small>{visible.length} precios correspondientes a esta lista</small></div>}
   {visible.length?<div className="tablePanel"><table><thead><tr><th>Código corto</th><th>Código extendido</th><th>Artículo</th><th>Cosecha</th><th>Precio</th></tr></thead><tbody>{visible.map(item=><tr key={`${item.categoriaCodigo}-${item.articuloCodigo}-${item.cosecha}`}><td>{item.articuloCodigo}</td><td>{item.codigoExtendido||"—"}</td><td><b>{item.articuloDetalle}</b></td><td>{item.cosecha}</td><td><b>{money(item.precio)}</b></td></tr>)}</tbody></table></div>:<div className="moduleEmpty"><b>Sin precios publicados</b><span>{prices.length?"Probá con otra categoría o búsqueda.":"La cooperativa todavía no publicó una lista para este período."}</span></div>}
  </section>
 </div>;
}
