"use client";
import {safeFetch as fetch} from "@/lib/browser-api";
import {FormEvent,useCallback,useEffect,useState} from "react";

type Producer={
 id:string;numeroSocio:string|null;nombre:string;cuit:string|null;inv:string|null;telefono:string|null;
 email:string|null;domicilio:string|null;whatsappOptIn:boolean;estado:"activo"|"inactivo"
};
type Form={numeroSocio:string;nombre:string;cuit:string;inv:string;telefono:string;email:string;domicilio:string;whatsappOptIn:boolean};
const empty:Form={numeroSocio:"",nombre:"",cuit:"",inv:"",telefono:"",email:"",domicilio:"",whatsappOptIn:false};

export default function ProducersPanel({role}:{role:string|null}){
 const [rows,setRows]=useState<Producer[]>([]);
 const [loading,setLoading]=useState(true);
 const [message,setMessage]=useState("");
 const [open,setOpen]=useState(false);
 const [editing,setEditing]=useState<Producer|null>(null);
 const [form,setForm]=useState<Form>(empty);
 const [saving,setSaving]=useState(false);
 const canEdit=role==="administrador"||role==="tecnico";
 const canDisable=role==="administrador";

 const load=useCallback(async()=>{
  setLoading(true);setMessage("");
  const response=await fetch("/api/productores",{cache:"no-store"});
  if(response.ok)setRows(await response.json());
  else setMessage(response.status===403?"Tu rol no permite consultar el padrón.":"No fue posible consultar los productores.");
  setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);

 function startCreate(){setEditing(null);setForm(empty);setMessage("");setOpen(true);}
 function startEdit(p:Producer){setEditing(p);setForm({
  numeroSocio:p.numeroSocio||"",nombre:p.nombre,cuit:p.cuit||"",inv:p.inv||"",telefono:p.telefono||"",
  email:p.email||"",domicilio:p.domicilio||"",whatsappOptIn:!!p.whatsappOptIn
 });setMessage("");setOpen(true);}
 async function save(event:FormEvent){
  event.preventDefault();setSaving(true);setMessage("");
  const payload=Object.fromEntries(Object.entries(form).map(([key,value])=>[key,typeof value==="string"?(value.trim()||undefined):value]));
  const response=await fetch(editing?`/api/productores/${editing.id}`:"/api/productores",{
   method:editing?"PATCH":"POST",headers:{"content-type":"application/json"},body:JSON.stringify(payload)
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok){setMessage(result.error||"No se pudo guardar el productor.");setSaving(false);return;}
  setOpen(false);setSaving(false);setMessage(editing?"Productor actualizado correctamente.":"Productor registrado correctamente.");await load();
 }
 async function disable(p:Producer){
  if(!confirm(`¿Dar de baja a ${p.nombre}? El historial se conservará.`))return;
  const response=await fetch(`/api/productores/${p.id}`,{method:"DELETE"});
  if(response.ok){setMessage("Baja lógica registrada. El historial permanece disponible.");await load();}
  else setMessage("No se pudo registrar la baja.");
 }
 return <><div className="title"><div><h1>Productores asociados</h1><p>Padrón oficial y productores recuperados de las importaciones de SIA Coop.</p></div>{canEdit&&<button className="primary" onClick={startCreate}>Agregar productor</button>}</div>
  {message&&<div className="notice"><b>Productores</b><span>{message}</span></div>}
  <section className="panel tablePanel"><table><thead><tr><th>Socio</th><th>Nombre / razón social</th><th>CUIT</th><th>INV</th><th>Contacto</th><th>WhatsApp</th><th>Estado</th><th>Acciones</th></tr></thead>
   <tbody>{loading?<tr><td colSpan={8}>Consultando PostgreSQL…</td></tr>:rows.length===0?<tr><td colSpan={8}><div className="empty"><div className="emptyIcon">＋</div><h3>Padrón pendiente de importación</h3><p>No hay productores ficticios. Registre el primer productor real o importe el padrón oficial.</p></div></td></tr>:rows.map(p=><tr key={p.id}>
    <td>{p.numeroSocio||"Pendiente"}</td><td>{p.nombre}</td><td>{p.cuit||<span className="pending">Pendiente</span>}</td><td>{p.inv||"Pendiente"}</td><td>{p.telefono||p.email||"Pendiente"}</td><td>{p.whatsappOptIn?"Autorizado":"Sin autorización"}</td>
    <td><span className={p.estado==="activo"?"ok":"pending"}>{p.estado}</span></td>
    <td>{canEdit&&<button type="button" onClick={()=>startEdit(p)}>Editar</button>} {canDisable&&p.estado==="activo"&&<button type="button" onClick={()=>disable(p)}>Dar de baja</button>}</td>
   </tr>)}</tbody></table></section>
  {open&&<div className="overlay" onMouseDown={e=>e.target===e.currentTarget&&setOpen(false)}><div className="dialog"><div className="dialogHead"><div><small>PADRÓN OFICIAL</small><h2>{editing?"Editar productor":"Nuevo productor"}</h2></div><button onClick={()=>setOpen(false)}>×</button></div>
   <form className="form" onSubmit={save}><div className="fields">
    <label>Número de socio<input value={form.numeroSocio} onChange={e=>setForm({...form,numeroSocio:e.target.value})}/></label>
    <label>Nombre o razón social<input required minLength={2} value={form.nombre} onChange={e=>setForm({...form,nombre:e.target.value})}/></label>
    <label>CUIT<input required minLength={11} maxLength={13} value={form.cuit} onChange={e=>setForm({...form,cuit:e.target.value})}/></label>
    <label>Inscripción INV<input value={form.inv} onChange={e=>setForm({...form,inv:e.target.value})}/></label>
    <label>Teléfono<input value={form.telefono} onChange={e=>setForm({...form,telefono:e.target.value})}/></label>
    <label>Correo electrónico<input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
   </div><label>Domicilio<input value={form.domicilio} onChange={e=>setForm({...form,domicilio:e.target.value})}/></label><label className="checkField"><input type="checkbox" checked={form.whatsappOptIn} onChange={e=>setForm({...form,whatsappOptIn:e.target.checked})}/> El productor autorizó recibir liquidaciones por WhatsApp. Registrar solo con consentimiento expreso.</label>
   <div className="dialogActions"><button type="button" onClick={()=>setOpen(false)}>Cancelar</button><button className="primary" disabled={saving}>{saving?"Guardando…":"Guardar productor"}</button></div>
   </form></div></div>}
 </>;
}

