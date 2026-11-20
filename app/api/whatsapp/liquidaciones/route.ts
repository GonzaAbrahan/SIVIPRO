import {z} from "zod";
import {api} from "@/lib/api";
import {getSql} from "@/lib/db";
import {requireRoles} from "@/lib/authz";

export const runtime="nodejs";
const input=z.object({tipo:z.enum(["operativa","historica"]),id:z.string().uuid()});
const digits=(v:string)=>v.replace(/\D/g,"");
function normalizePhone(value:string){
 let d=digits(value);
 if(d.startsWith("00"))d=d.slice(2);
 if(d.startsWith("54")){if(d.startsWith("549"))return d;if(d.length===12)return "549"+d.slice(2);return d;}
 if(d.startsWith("0"))d=d.slice(1);
 if(d.length===10)return "549"+d;
 return d;
}
const money=(v:number)=>new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS"}).format(v/100);

export const POST=api(async request=>{
 const access=await requireRoles(["administrador","tesoreria"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const parsed=input.safeParse(await request.json());
 if(!parsed.success)return Response.json({error:"Liquidación inválida."},{status:400});
 const {tipo,id}=parsed.data;
 const required=["WHATSAPP_ACCESS_TOKEN","WHATSAPP_PHONE_NUMBER_ID","WHATSAPP_TEMPLATE_NAME"];
 const missing=required.filter(k=>!process.env[k]);
 if(missing.length)return Response.json({error:"La integración todavía no está configurada en Vercel. Faltan credenciales de WhatsApp."},{status:503});
 const sql=getSql();
 const rows=tipo==="operativa"
  ? await sql`SELECT l.id,l.productor_id,p.nombre productor,p.telefono,p.whatsapp_opt_in,l.periodo,l.total_centavos importe_centavos,l.estado liquidacion_estado,l.numero_comprobante referencia FROM liquidaciones l JOIN productores p ON p.id=l.productor_id WHERE l.id=${id}::uuid LIMIT 1`
  : await sql`SELECT l.id,l.productor_id,p.nombre productor,p.telefono,p.whatsapp_opt_in,l.periodo,l.total_centavos importe_centavos,'emitida' liquidacion_estado,l.tipo||'-'||l.boca||'-'||l.numero referencia FROM liquidaciones_sia l JOIN productores p ON p.id=l.productor_id WHERE l.id=${id}::uuid LIMIT 1`;
 const item=rows[0];
 if(!item)return Response.json({error:"No se encontró la liquidación o no está vinculada a un productor."},{status:404});
 if(tipo==="operativa"&&item.liquidacion_estado!=="emitida")return Response.json({error:"Solo se pueden enviar liquidaciones emitidas."},{status:409});
 if(!item.whatsapp_opt_in)return Response.json({error:"El productor todavía no autorizó recibir liquidaciones por WhatsApp. Registrá su consentimiento en la ficha."},{status:409});
 const to=normalizePhone(String(item.telefono||""));
 if(to.length<11||to.length>15)return Response.json({error:"El teléfono del productor no tiene un formato móvil válido. Actualizalo en su ficha."},{status:422});
 const existing=await sql`SELECT estado FROM whatsapp_liquidaciones WHERE tipo_liquidacion=${tipo} AND liquidacion_id=${id}::uuid LIMIT 1`;
 if(existing[0]&&["enviado","entregado","leido"].includes(existing[0].estado))return Response.json({error:"Esta liquidación ya fue enviada por WhatsApp."},{status:409});
 await sql`INSERT INTO whatsapp_liquidaciones(tipo_liquidacion,liquidacion_id,productor_id,telefono,periodo,importe_centavos,estado,solicitado_por,error) VALUES(${tipo},${id}::uuid,${item.productor_id}::uuid,${to},${item.periodo},${Number(item.importe_centavos)},'pendiente',${access.usuario.proveedorId},NULL) ON CONFLICT(tipo_liquidacion,liquidacion_id) DO UPDATE SET estado='pendiente',telefono=EXCLUDED.telefono,error=NULL,solicitado_por=EXCLUDED.solicitado_por,actualizado_en=now()`;
 const pdfPath=tipo==="operativa"?`/api/liquidaciones-operativas/${id}/documento`:`/api/liquidaciones/${id}/documento`;
 try{
  const pdfResponse=await fetch(new URL(pdfPath,request.url),{headers:{cookie:request.headers.get("cookie")||""},cache:"no-store"});
  if(!pdfResponse.ok)throw new Error("No se pudo generar el PDF autorizado de la liquidación.");
  const bytes=await pdfResponse.arrayBuffer();
  if(bytes.byteLength===0||bytes.byteLength>16*1024*1024)throw new Error("El PDF está vacío o supera el tamaño permitido.");
  const version=process.env.WHATSAPP_API_VERSION||"v27.0",base=`https://graph.facebook.com/${version}`,token=process.env.WHATSAPP_ACCESS_TOKEN!,phoneId=process.env.WHATSAPP_PHONE_NUMBER_ID!;
  const form=new FormData();form.set("messaging_product","whatsapp");form.set("type","application/pdf");form.set("file",new Blob([bytes],{type:"application/pdf"}),`liquidacion-${String(item.referencia).replace(/[^a-zA-Z0-9_-]/g,"-")}.pdf`);
  const mediaResponse=await fetch(`${base}/${phoneId}/media`,{method:"POST",headers:{Authorization:`Bearer ${token}`},body:form});
  const media=await mediaResponse.json();
  if(!mediaResponse.ok||!media.id)throw new Error("Meta no aceptó el PDF para adjuntarlo.");
  const periodLabel=`${String(item.periodo).slice(4,6)}/${String(item.periodo).slice(0,4)}`;
  const messageResponse=await fetch(`${base}/${phoneId}/messages`,{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",to,type:"template",template:{name:process.env.WHATSAPP_TEMPLATE_NAME,language:{code:process.env.WHATSAPP_TEMPLATE_LANGUAGE||"es_AR"},components:[{type:"header",parameters:[{type:"document",document:{id:media.id,filename:`Liquidacion-${periodLabel.replace("/","-")}.pdf`}}]},{type:"body",parameters:[{type:"text",text:String(item.productor)},{type:"text",text:periodLabel},{type:"text",text:money(Number(item.importe_centavos))}]}]}})});
  const result=await messageResponse.json();
  if(!messageResponse.ok||!result.messages?.[0]?.id)throw new Error("Meta rechazó el envío. Verificá la plantilla aprobada y la cuenta de WhatsApp.");
  const messageId=result.messages[0].id;
  await sql`UPDATE whatsapp_liquidaciones SET estado='enviado',meta_message_id=${messageId},error=NULL,actualizado_en=now() WHERE tipo_liquidacion=${tipo} AND liquidacion_id=${id}::uuid`;
  return Response.json({ok:true,estado:"enviado",messageId});
 }catch(error){
  const safe=error instanceof Error?error.message:"No se pudo enviar el documento.";
  await sql`UPDATE whatsapp_liquidaciones SET estado='error',error=${safe.slice(0,500)},actualizado_en=now() WHERE tipo_liquidacion=${tipo} AND liquidacion_id=${id}::uuid`;
  return Response.json({error:safe},{status:502});
 }
});
