import {PDFDocument,PDFFont,PDFPage,StandardFonts,rgb} from "pdf-lib";
import {eq} from "drizzle-orm";
import {api} from "@/lib/api";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {liquidacionesSia,productores} from "@/lib/schema";

export const runtime="nodejs";
const COOP={nombre:"COOPERATIVA DE PRODUCTORES DE JUNIN LTDA.",cuit:"30-50301887-6",inv:"D-71160",domicilio:"Junin, Mendoza"};
const ink=rgb(.06,.06,.06),gray=rgb(.84,.84,.84),light=rgb(.94,.94,.94);
const clean=(v:unknown)=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\x7E\xA0-\xFF]/g," ");
const money=(v:number)=>new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS"}).format(v/100).replace(/[\u00a0\u202f]/g," ");
const cuit=(v:string|null)=>{const d=(v||"").replace(/\D/g,"");return d.length===11?d.replace(/(\d{2})(\d{8})(\d)/,"$1-$2-$3"):v||"No informado";};
const date=(v:Date)=>new Intl.DateTimeFormat("es-AR",{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"America/Argentina/Mendoza"}).format(v);
const period=(v:string)=>`${v.slice(4,6)}/${v.slice(0,4)}`;
function text(p:PDFPage,f:PDFFont,v:unknown,x:number,y:number,s=7,max=520,right=false){let o=clean(v);while(o&&f.widthOfTextAtSize(o,s)>max)o=o.slice(0,-1);const w=f.widthOfTextAtSize(o,s);p.drawText(o,{x:right?x-w:x,y,size:s,font:f,color:ink});}
function rect(p:PDFPage,x:number,y:number,w:number,h:number,fill?:ReturnType<typeof rgb>,bw=.55){p.drawRectangle({x,y,width:w,height:h,color:fill,borderColor:ink,borderWidth:bw});}
function band(p:PDFPage,b:PDFFont,v:string,y:number){rect(p,24,y,547,17,gray);text(p,b,v,29,y+5,7.3,530);}
function row(p:PDFPage,f:PDFFont,b:PDFFont,vals:unknown[],ws:number[],y:number,h=20,head=false){let x=24;for(let i=0;i<ws.length;i++){rect(p,x,y,ws[i],h,head?light:undefined,.45);text(p,head?b:f,vals[i],x+3,y+(h-7)/2,head?6.1:6.5,ws[i]-6);x+=ws[i];}}
function header(p:PDFPage,f:PDFFont,b:PDFFont,item:any){rect(p,24,768,547,54);text(p,b,COOP.nombre,31,803,11,330);text(p,f,`C.U.I.T.: ${COOP.cuit}   I.N.V.: ${COOP.inv}`,31,790);text(p,f,COOP.domicilio,31,779);text(p,b,"LIQUIDACION CUOTA AJUSTABLE",564,802,10.5,230,true);text(p,b,`Nro. ${item.tipo}-${item.boca}-${item.numero}`,564,787,8,220,true);text(p,f,`Periodo: ${period(item.periodo)}   Cuota: ${item.cuota}`,564,776,6.5,220,true);}

async function handle(_r:Request,{params}:{params:Promise<{id:string}>}){
 const auth=await requireRoles(["administrador","tesoreria","consejo","socio"]);if(!auth.ok)return Response.json({error:auth.error},{status:auth.status});
 const {id}=await params,db=getDb();const [r]=await db.select({liquidacion:liquidacionesSia,productor:productores.nombre,cuit:productores.cuit,inv:productores.inv,numeroSocio:productores.numeroSocio,domicilio:productores.domicilio}).from(liquidacionesSia).leftJoin(productores,eq(liquidacionesSia.productorId,productores.id)).where(eq(liquidacionesSia.id,id)).limit(1);
 if(!r)return Response.json({error:"Liquidacion no encontrada."},{status:404});if(auth.usuario.rol==="socio"&&r.liquidacion.productorId!==auth.usuario.productorId)return Response.json({error:"Documento no autorizado."},{status:403});
 const i=r.liquidacion,pdf=await PDFDocument.create(),f=await pdf.embedFont(StandardFonts.Helvetica),b=await pdf.embedFont(StandardFonts.HelveticaBold),p=pdf.addPage([595.28,841.89]);pdf.setTitle(`Liquidacion ${i.tipo}-${i.boca}-${i.numero}`);pdf.setAuthor(COOP.nombre);pdf.setSubject("Liquidacion historica migrada de SICOVI");header(p,f,b,i);
 band(p,b,"COMPRADOR / PRODUCTOR",744);rect(p,24,682,274,62);rect(p,298,682,273,62);text(p,b,COOP.nombre,30,728,7,260);text(p,f,`CUIT: ${COOP.cuit}`,30,714);text(p,f,`INV: ${COOP.inv}`,30,702);text(p,f,COOP.domicilio,30,690);text(p,b,r.productor||i.detalle,304,728,7,258);text(p,f,`CUIT: ${cuit(r.cuit)}`,304,714);text(p,f,`INV: ${r.inv||"No informado"}`,304,702);text(p,f,`SOCIO: ${r.numeroSocio||"Pendiente"} - ${r.domicilio||"Domicilio no informado"}`,304,690,6.4,258);
 band(p,b,"CONDICIONES DE LA OPERACION",654);row(p,f,b,["CODIGO SICOVI","PERIODO","CUOTA","TIPO","BOCA","NUMERO"],[107,84,70,70,70,146],634,20,true);row(p,f,b,[i.maestro,period(i.periodo),i.cuota,i.tipo,i.boca,i.numero],[107,84,70,70,70,146],614);
 band(p,b,"OPERACION",580);row(p,f,b,["CONCEPTO","BASE / NETO","ALICUOTA IVA","IMPORTE IVA","TOTAL OPERACION"],[177,100,85,85,100],560,20,true);const ivaRate=i.netoCentavos?i.ivaCentavos/i.netoCentavos*100:0;row(p,f,b,[i.detalle||"Liquidacion importada",money(i.netoCentavos),`${ivaRate.toLocaleString("es-AR",{maximumFractionDigits:2})}%`,money(i.ivaCentavos),money(i.totalCentavos)],[177,100,85,85,100],530,30);
 band(p,b,"DEDUCCIONES",494);row(p,f,b,["CONCEPTO","DETALLE","BASE CALCULO","IMPORTE"],[145,185,105,112],474,20,true);let y=454;const ds:[[string,number],[string,number],[string,number],[string,number],[string,number]]=[["Descuentos",i.descuentosCentavos],["Retencion IVA",i.retencionIvaCentavos],["Ganancias - bienes",i.gananciasBienesCentavos],["Ingresos brutos",i.ingresosBrutosCentavos],["Otros descuentos",i.otrosDescuentosCentavos]];for(const d of ds){row(p,f,b,[d[0],"Dato historico SICOVI",money(i.netoCentavos),money(d[1])],[145,185,105,112],y);y-=20;}
 const ded=ds.reduce((a,d)=>a+d[1],0),saldo=i.netoCentavos-ded;y-=14;band(p,b,"IMPORTES TOTALES DE LA LIQUIDACION",y);y-=20;row(p,f,b,["TOTAL OPERACION","IVA","NETO","TOTAL DEDUCCIONES","SALDO"],[105,100,105,122,115],y,22,true);y-=30;row(p,f,b,[money(i.totalCentavos),money(i.ivaCentavos),money(i.netoCentavos),money(ded),money(saldo)],[105,100,105,122,115],y,32);
 y-=48;text(p,b,"ORIGEN:",27,y,7,60);text(p,f,"Liquidacion historica migrada desde SICOVI. Se conservan sin alteracion los importes de origen.",82,y,7,478);y-=20;text(p,b,"CONFORMIDAD:",27,y,7,80);text(p,f,`Estado ${String(i.estadoConformidad).toUpperCase()}${i.revisadoEn?` - Revision ${date(i.revisadoEn)}`:""}`,108,y,7,450);if(i.observacion){y-=18;text(p,b,"OBSERVACION:",27,y,7,78);text(p,f,i.observacion,106,y,7,450);}
 p.drawLine({start:{x:45,y:83},end:{x:250,y:83},thickness:.65,color:ink});p.drawLine({start:{x:336,y:83},end:{x:550,y:83},thickness:.65,color:ink});text(p,b,"RECIBI CONFORME - PRODUCTOR",65,67,7,180);text(p,b,"COOPERATIVA - FIRMA Y SELLO",355,67,7,180);text(p,f,`Trazabilidad SIVIPRO: ${i.id}`,24,36,6,420);text(p,b,"COMPROBANTE INTERNO - NO FISCAL",571,19,6.5,250,true);
 const bytes=await pdf.save();return new Response(Buffer.from(bytes),{headers:{"Content-Type":"application/pdf","Content-Disposition":`inline; filename="liquidacion-${i.tipo}-${i.boca}-${i.numero}.pdf"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
export const GET=api(handle);
