"use client";
import {safeFetch as fetch} from "@/lib/browser-api";
import {useCallback,useEffect,useMemo,useState} from "react";
type Category={codigo:string;detalle:string};
type Row={clave:string;anio:number;cosecha:number;categoriaCodigo:string;categoriaDetalle:string;articuloCodigo:string;codigoExtendido:string|null;articuloDetalle:string;precio:string;publicado:boolean};
type Data={categorias:Category[];filas:Row[]};
const blank={articuloCodigo:"",codigoExtendido:"",articuloDetalle:"",precio:""};
export default function WinePricesAdmin(){
 const [data,setData]=useState<Data|null>(null),[year,setYear]=useState(2026),[category,setCategory]=useState("ASOCIADO_STANDARD"),[form,setForm]=useState(blank),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 const load=useCallback(()=>fetch("/api/precios-vino-admin",{cache:"no-store"}).then(async r=>{const body=await r.json();if(!r.ok)throw Error(body.error);setData(body)}).catch(e=>setMessage(e.message)),[]);
 useEffect(()=>{void load()},[load]);
 const rows=useMemo(()=>data?.filas.filter(row=>row.anio===year&&row.categoriaCodigo===category)||[],[data,year,category]);
 const published=rows.length>0&&rows.every(row=>row.publicado);
 async function request(method:string,body:unknown){setBusy(true);setMessage("");try{const response=await fetch("/api/precios-vino-admin",{method,headers:{"content-type":"application/json"},body:JSON.stringify(body)});const result=await response.json();if(!response.ok)throw Error(result.error);await load();return result}catch(error){setMessage(error instanceof Error?error.message:"No se pudo completar la operación");return null}finally{setBusy(false)}}
 async function save(){const price=Number(form.precio.replace(",","."));if(!form.articuloCodigo||!form.articuloDetalle||!Number.isFinite(price)){setMessage("Completá código, artículo y precio.");return}const result=await request("POST",{anio:year,cosecha:year,categoriaCodigo:category,articuloCodigo:form.articuloCodigo,codigoExtendido:form.codigoExtendido,articuloDetalle:form.articuloDetalle,precio:price});if(result){setForm(blank);setMessage("Precio guardado como borrador.")}}
 async function publish(){const result=await request("PATCH",{anio:year,categoriaCodigo:category,publicado:!published});if(result)setMessage(!published?`Lista ${year} publicada para los productores.`:`Lista ${year} retirada de publicación.`)}
 async function clone(){const result=await request("PUT",{desde:year-1,hacia:year});if(result)setMessage(`${result.cantidad} precios copiados desde ${year-1}. Revisalos antes de publicar.`)}
 function edit(row:Row){setForm({articuloCodigo:row.articuloCodigo,codigoExtendido:row.codigoExtendido||"",articuloDetalle:row.articuloDetalle,precio:row.precio});}
 return <section className="panel priceAdmin">
  <div className="modulePanelHeader"><div><small>ADMINISTRACIÓN</small><h2>Precios del vino por año</h2><p>Editá las listas y publicalas cuando estén confirmadas.</p></div><span className={published?"pricePublished":"priceDraft"}>{published?"Publicado":"Borrador"}</span></div>
  <div className="priceAdminControls"><label>Año<input type="number" min="2020" max="2200" value={year} onChange={event=>setYear(Number(event.target.value))}/></label><label>Categoría<select value={category} onChange={event=>setCategory(event.target.value)}>{(data?.categorias||[]).map(item=><option key={item.codigo} value={item.codigo}>{item.detalle}</option>)}</select></label><button disabled={busy} onClick={()=>void clone()}>Copiar precios de {year-1}</button><button className="primary" disabled={busy||!rows.length} onClick={()=>void publish()}>{published?"Retirar publicación":"Publicar categoría"}</button></div>
  <div className="priceEditor"><label>Código corto<input value={form.articuloCodigo} onChange={event=>setForm({...form,articuloCodigo:event.target.value})}/></label><label>Código extendido<input value={form.codigoExtendido} onChange={event=>setForm({...form,codigoExtendido:event.target.value})}/></label><label>Artículo<input value={form.articuloDetalle} onChange={event=>setForm({...form,articuloDetalle:event.target.value})}/></label><label>Precio<input inputMode="decimal" value={form.precio} onChange={event=>setForm({...form,precio:event.target.value})}/></label><button className="primary" disabled={busy} onClick={()=>void save()}>Guardar precio</button></div>
  {message&&<div className="notice"><b>Precios</b><span>{message}</span></div>}
  <div className="tablePanel"><table><thead><tr><th>Código corto</th><th>Código extendido</th><th>Artículo</th><th>Precio</th><th>Estado</th><th></th></tr></thead><tbody>{rows.map(row=><tr key={row.clave}><td>{row.articuloCodigo}</td><td>{row.codigoExtendido||"—"}</td><td><b>{row.articuloDetalle}</b></td><td>{Number(row.precio).toLocaleString("es-AR",{style:"currency",currency:"ARS"})}</td><td>{row.publicado?"Publicado":"Borrador"}</td><td><button onClick={()=>edit(row)}>Editar</button></td></tr>)}</tbody></table></div>
 </section>;
}
