import {PDFDocument,PDFFont,PDFPage,StandardFonts,rgb} from "pdf-lib";
import {api} from "@/lib/api";
import {getSql} from "@/lib/db";
import {requireRoles} from "@/lib/authz";

export const runtime="nodejs";
const COOP={nombre:"COOPERATIVA DE PRODUCTORES DE JUNIN LTDA.",cuit:"30-50301887-6",inv:"D-71160",domicilio:"Junin, Mendoza",iva:"RESPONSABLE INSCRIPTO"};
const black=rgb(.08,.08,.08),gray=rgb(.84,.84,.84),light=rgb(.94,.94,.94);
const clean=(v:unknown)=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\x7E\xA0-\xFF]/g," ");
const n=(v:unknown,d=2)=>Number(v||0).toLocaleString("es-AR",{minimumFractionDigits:d,maximumFractionDigits:d});
const money=(v:unknown,c="ARS")=>new Intl.NumberFormat("es-AR",{style:"currency",currency:c}).format(Number(v||0)/100).replace(/[\u00a0\u202f]/g," ");
const date=(v:unknown)=>v?new Intl.DateTimeFormat("es-AR",{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"UTC"}).format(new Date(String(v))):"-";
function text(p:PDFPage,f:PDFFont,v:unknown,x:number,y:number,s=7,max=520,align:"left"|"right"="left"){let out=clean(v);while(out&&f.widthOfTextAtSize(out,s)>max)out=out.slice(0,-1);const w=f.widthOfTextAtSize(out,s);p.drawText(out,{x:align==="right"?x-w:x,y,size:s,font:f,color:black});}
function rect(p:PDFPage,x:number,y:number,w:number,h:number,fill?:ReturnType<typeof rgb>,bw=.6){p.drawRectangle({x,y,width:w,height:h,color:fill,borderColor:black,borderWidth:bw});}
function band(p:PDFPage,b:PDFFont,title:string,y:number){rect(p,24,y,547,17,gray);text(p,b,title,29,y+5,7.3,530);}
function row(p:PDFPage,f:PDFFont,b:PDFFont,vals:unknown[],widths:number[],y:number,h=18,head=false){let x=24;for(let i=0;i<widths.length;i++){rect(p,x,y,widths[i],h,head?light:undefined,.45);text(p,head?b:f,vals[i],x+3,y+(h-7)/2,head?6.1:6.5,widths[i]-6);x+=widths[i];}}
function officialHeader(p:PDFPage,f:PDFFont,b:PDFFont,title:string,item:any,pageNo:number){
  rect(p,24,768,547,54);text(p,b,COOP.nombre,31,803,11,330);text(p,f,`C.U.I.T.: ${COOP.cuit}   I.N.V.: ${COOP.inv}`,31,790,7,330);text(p,f,COOP.domicilio,31,779,7,330);
  text(p,b,title,564,802,11,215,"right");text(p,b,`Nro. ${item.numero_comprobante}`,564,787,8,215,"right");text(p,f,`Fecha: ${date(item.fecha_emision)}   Pag. ${pageNo}`,564,776,6.5,215,"right");
}
function party(p:PDFPage,f:PDFFont,b:PDFFont,item:any,y:number){
  band(p,b,"BODEGA / ELABORADOR",y);rect(p,24,y-62,274,62);rect(p,298,y-62,273,62);
  text(p,b,COOP.nombre,30,y-16,7,260);text(p,f,`CUIT: ${COOP.cuit}`,30,y-29);text(p,f,`INV: ${COOP.inv}`,30,y-40);text(p,f,COOP.iva,30,y-51);
  text(p,b,item.productor,304,y-16,7,258);text(p,f,`CUIT: ${item.cuit||"No informado"}`,304,y-29);text(p,f,`INV: ${item.inv||"No informado"}`,304,y-40);text(p,f,`SOCIO: ${item.numero_socio||"Pendiente"}`,304,y-51);
}
const wine=(r:any,fallback:string)=>{const v=clean(r.variedad||fallback).toUpperCase();if(v.includes("TORRONT"))return "VINO BLANCO TORRONTES";if(v.includes("MOSCAT")||v.includes("MOSTO"))return "MOSTO SULFITADO BLANCO";if(v.includes("CEREZA")||v.includes("BLANCO"))return "BLANCO ESCURRIDO";return v?`VINO ${v}`:clean(fallback).toUpperCase();};

async function handle(_r:Request,{params}:{params:Promise<{id:string}>}){
  const auth=await requireRoles(["administrador","tesoreria","consejo","socio"]);if(!auth.ok)return Response.json({error:auth.error},{status:auth.status});
  const {id}=await params,sql=getSql();
  const [item]=await sql`SELECT l.*,p.nombre productor,p.cuit,p.inv,p.numero_socio,p.domicilio FROM liquidaciones l JOIN productores p ON p.id=l.productor_id WHERE l.id=${id}::uuid LIMIT 1`;
  if(!item)return Response.json({error:"Liquidación no encontrada."},{status:404});
  if(auth.usuario.rol==="socio"&&(String(item.productor_id)!==auth.usuario.productorId||item.estado!=="emitida"))return Response.json({error:"Documento no autorizado."},{status:403});
  const rs=await sql`SELECT r.numero_vale,r.fecha_hora,r.oblea,r.variedad,r.codigo_variedad,r.peso_bruto,r.tara,r.peso_neto,r.tenor_azucar,r.tipo_cosecha,r.modalidad FROM liquidacion_recepciones lr JOIN recepciones r ON r.id=lr.recepcion_id WHERE lr.liquidacion_id=${id}::uuid ORDER BY r.fecha_hora,r.numero_vale`;
  const pdf=await PDFDocument.create(),f=await pdf.embedFont(StandardFonts.Helvetica),b=await pdf.embedFont(StandardFonts.HelveticaBold);pdf.setTitle(`Liquidacion ${item.numero_comprobante}`);pdf.setAuthor(COOP.nombre);pdf.setSubject("Liquidacion de elaboracion y liquidacion economica");
  let p=pdf.addPage([595.28,841.89]);officialHeader(p,f,b,"LIQUIDACION ELABORACION",item,1);party(p,f,b,item,744);
  text(p,b,`COSECHA: ${item.cosecha||item.periodo?.slice(0,4)||"-"}`,30,661,7);text(p,b,`DOMICILIO PRODUCTOR: ${item.domicilio||"No informado"}`,220,661,7,340);
  band(p,b,"UVAS INGRESADAS",640);row(p,f,b,["VINEDO / OBLEA","UVA","DESCRIPCION","KG INGRESADOS","TRANSF. +/-","KG NETO"],[94,55,165,82,70,81],620,19,true);
  let y=601,totalKg=0,totalLitros=0;const detail=rs.length?rs:[{numero_vale:"-",oblea:"-",variedad:item.variedad,peso_neto:item.kilos,tenor_azucar:0}];
  for(const r of detail.slice(0,10)){const kg=Number(r.peso_neto||0);totalKg+=kg;const litros=Math.round(kg*100/123);totalLitros+=litros;row(p,f,b,[r.oblea||r.numero_vale||"-",r.codigo_variedad||"-",r.variedad||item.variedad,n(kg,0),"0",n(kg,0)],[94,55,165,82,70,81],y);y-=18;}
  row(p,f,b,["TOTALES","","",n(totalKg,0),"0",n(totalKg,0)],[94,55,165,82,70,81],y,18,true);y-=31;
  band(p,b,"AJUSTE CALIDAD",y);y-=20;row(p,f,b,["UVA","DESCRIPCION","KG NETO ING.","COEF.","% AJUSTE","KG AJUSTE","KG NETO CALIDAD"],[55,155,78,55,60,67,77],y,19,true);y-=18;
  for(const r of detail.slice(0,5)){row(p,f,b,[r.codigo_variedad||"-",r.variedad||item.variedad,n(r.peso_neto,0),"1,000","0,00",n(r.peso_neto,0),n(r.peso_neto,0)],[55,155,78,55,60,67,77],y);y-=18;}
  y-=12;band(p,b,"AJUSTE AZUCAR Y RENDIMIENTO",y);y-=20;row(p,f,b,["UVA","DESCRIPCION","KG A LIQ.","AZUCAR","AJUSTE","KG NETO","REND.","LITROS"],[50,137,66,55,55,66,55,63],y,19,true);y-=18;
  for(const r of detail.slice(0,5)){const kg=Number(r.peso_neto||0),lit=Math.round(kg*100/123);row(p,f,b,[r.codigo_variedad||"-",r.variedad||item.variedad,n(kg,0),n(r.tenor_azucar,0),"0,00",n(kg,0),"123,00",n(lit,0)],[50,137,66,55,55,66,55,63],y);y-=18;}
  text(p,f,"Rendimiento expresado en kg por hectolitro. Los ajustes no informados se consignan en cero.",24,34,6.2,547);text(p,b,"COMPROBANTE INTERNO - NO FISCAL",571,20,6.5,250,"right");
  p=pdf.addPage([595.28,841.89]);officialHeader(p,f,b,"LIQUIDACION CUOTA AJUSTABLE",item,2);party(p,f,b,item,744);
  band(p,b,"DETALLE DE PRODUCTOS",660);row(p,f,b,["CODIGO","DESCRIPCION","CUOTA / ANO","LITROS / KG","PRECIO UNIT.","TOTAL"],[58,190,80,76,70,73],640,20,true);y=620;
  const groups=new Map<string,{qty:number,desc:string}>();for(const r of detail){const desc=wine(r,item.producto),qty=Math.round(Number(r.peso_neto||0)*100/123),g=groups.get(desc)||{qty:0,desc};g.qty+=qty;groups.set(desc,g);}
  for(const g of Array.from(groups.values()).slice(0,10)){const unit=Number(item.precio_centavos||0);row(p,f,b,["-",g.desc,`${item.periodo?.slice(4,6)||"--"}/${item.periodo?.slice(0,4)||item.cosecha||"----"}`,n(g.qty,0),money(unit,item.moneda),money(Math.round((Number(item.importe_bruto_centavos||0)*g.qty)/(totalLitros||1)),item.moneda)],[58,190,80,76,70,73],y);y-=20;}
  y-=14;band(p,b,"DEDUCCIONES Y RETENCIONES",y);y-=20;row(p,f,b,["CONCEPTO","DETALLE","BASE / ALICUOTA","IMPORTE"],[125,205,105,112],y,20,true);y-=20;
  const deductions=[["Descuento comercial",item.detalle||"Descuento", "-",item.descuento_centavos],["Retencion IVA","Retencion impositiva","-",item.retencion_iva_centavos],["Retencion Ganancias","Retencion impositiva","-",item.retencion_ganancias_centavos],["Ingresos Brutos","Retencion impositiva","-",item.retencion_ingresos_brutos_centavos],["Otras deducciones",item.observaciones||"-","-",item.otras_deducciones_centavos]];
  for(const d of deductions){row(p,f,b,[d[0],d[1],d[2],money(d[3],item.moneda)],[125,205,105,112],y);y-=20;}
  y-=14;band(p,b,"IMPORTES TOTALES DE LA LIQUIDACION",y);y-=20;row(p,f,b,["BRUTO","BONIFICACION","IVA","TOTAL DEDUCCIONES","NETO A PAGAR"],[105,105,105,116,116],y,26,true);y-=26;
  const totalDed=Number(item.descuento_centavos||0)+Number(item.retencion_iva_centavos||0)+Number(item.retencion_ganancias_centavos||0)+Number(item.retencion_ingresos_brutos_centavos||0)+Number(item.otras_deducciones_centavos||0);
  row(p,f,b,[money(item.importe_bruto_centavos,item.moneda),money(item.bonificacion_centavos,item.moneda),money(item.iva_centavos,item.moneda),money(totalDed,item.moneda),money(item.total_centavos,item.moneda)],[105,105,105,116,116],y,31);y-=48;
  text(p,b,"CONDICION DE PAGO:",27,y,7,95);text(p,f,item.condicion_pago||"No informada",124,y,7,430);y-=18;text(p,b,"OBSERVACIONES:",27,y,7,90);text(p,f,item.observaciones||"Sin observaciones.",119,y,7,435);
  p.drawLine({start:{x:45,y:86},end:{x:250,y:86},thickness:.65,color:black});p.drawLine({start:{x:336,y:86},end:{x:550,y:86},thickness:.65,color:black});text(p,b,"RECIBI CONFORME - PRODUCTOR",65,70,7,180);text(p,b,"COOPERATIVA - FIRMA Y SELLO",355,70,7,180);
  text(p,f,`Documento generado por SIVIPRO. ID de trazabilidad: ${item.id}`,24,38,6,460);text(p,b,"COMPROBANTE INTERNO - NO FISCAL",571,20,6.5,250,"right");
  const bytes=await pdf.save();return new Response(Buffer.from(bytes),{headers:{"Content-Type":"application/pdf","Content-Disposition":`inline; filename="liquidacion-${clean(item.numero_comprobante).replace(/[^a-zA-Z0-9-]/g,"-")}.pdf"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
export const GET=api(handle);
