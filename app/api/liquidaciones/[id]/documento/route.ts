import {PDFDocument,PDFFont,PDFPage,StandardFonts,rgb} from "pdf-lib";
import {eq} from "drizzle-orm";
import {api} from "@/lib/api";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {liquidacionesSia,productores} from "@/lib/schema";

export const runtime="nodejs";

const COOPERATIVA={
 nombre:"COOPERATIVA DE PRODUCTORES DE JUNIN LTDA.",
 cuit:"30-50301887-6",
 inv:"D-71160",
 domicilio:"Junin, Mendoza",
};

const money=(value:number)=>new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",minimumFractionDigits:2}).format(value/100).replace(/[\u00a0\u202f]/g," ");
const clean=(value:unknown)=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\x7E\xA0-\xFF]/g," ");
const formatCuit=(value:string|null)=>{
 const digits=(value||"").replace(/\D/g,"");
 return digits.length===11?digits.replace(/(\d{2})(\d{8})(\d)/,"$1-$2-$3"):value||"No informado";
};
const formatDate=(value:Date)=>new Intl.DateTimeFormat("es-AR",{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"America/Argentina/Mendoza"}).format(value);
const period=(value:string)=>`${value.slice(4,6)}/${value.slice(0,4)}`;

function drawText(page:PDFPage,font:PDFFont,value:unknown,x:number,y:number,size=8,color=rgb(.06,.09,.08),maxWidth?:number){
 let output=clean(value);
 if(maxWidth){while(output.length&&font.widthOfTextAtSize(output,size)>maxWidth)output=output.slice(0,-1);if(output!==clean(value))output=output.slice(0,-3)+"...";}
 page.drawText(output,{x,y,size,font,color});
}
function section(page:PDFPage,bold:PDFFont,title:string,y:number){
 page.drawRectangle({x:36,y:y-2,width:523,height:20,color:rgb(.84,.87,.85),borderColor:rgb(.22,.27,.25),borderWidth:.7});
 drawText(page,bold,title,42,y+4,8,rgb(.03,.09,.06));
}
function cell(page:PDFPage,font:PDFFont,bold:PDFFont,label:string,value:unknown,x:number,y:number,width:number,height=31){
 page.drawRectangle({x,y,width,height,borderColor:rgb(.35,.39,.37),borderWidth:.55});
 drawText(page,bold,label.toUpperCase(),x+6,y+height-11,6.3,rgb(.32,.37,.34),width-12);
 drawText(page,font,value||"No informado",x+6,y+8,8,rgb(.04,.07,.06),width-12);
}
function tableRow(page:PDFPage,font:PDFFont,bold:PDFFont,values:string[],widths:number[],y:number,header=false,height=20){
 let x=36;
 for(let index=0;index<values.length;index++){
  page.drawRectangle({x,y,width:widths[index],height,color:header?rgb(.9,.92,.91):rgb(1,1,1),borderColor:rgb(.38,.42,.4),borderWidth:.5});
  drawText(page,header?bold:font,values[index],x+4,y+(height-7.5)/2,header?6.2:7.2,rgb(.04,.07,.06),widths[index]-8);
  x+=widths[index];
 }
}

async function handleGET(_request:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const access=await requireRoles(["administrador","tesoreria","consejo","socio"]);
  if(!access.ok)return Response.json({error:access.error},{status:access.status});
  const {id}=await params,db=getDb();
  const [row]=await db.select({
   liquidacion:liquidacionesSia,
   productor:productores.nombre,
   cuit:productores.cuit,
   inv:productores.inv,
   numeroSocio:productores.numeroSocio,
   domicilio:productores.domicilio,
  }).from(liquidacionesSia).leftJoin(productores,eq(liquidacionesSia.productorId,productores.id)).where(eq(liquidacionesSia.id,id)).limit(1);
  if(!row)return Response.json({error:"Liquidacion no encontrada."},{status:404});
  if(access.usuario.rol==="socio"&&row.liquidacion.productorId!==access.usuario.productorId)return Response.json({error:"Documento no autorizado."},{status:403});

  const item=row.liquidacion;
  const pdf=await PDFDocument.create();
  pdf.setTitle(`Liquidacion ${item.tipo}-${item.boca}-${item.numero}`);
  pdf.setAuthor("SIVIPRO - Cooperativa de Productores de Junin Ltda.");
  pdf.setSubject("Liquidacion privada del productor");
  const page=pdf.addPage([595.28,841.89]);
  const regular=await pdf.embedFont(StandardFonts.Helvetica);
  const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
  const green=rgb(.035,.22,.15),gold=rgb(.72,.55,.27),ink=rgb(.04,.08,.06),muted=rgb(.34,.4,.37);

  page.drawRectangle({x:0,y:777,width:595.28,height:64,color:green});
  page.drawRectangle({x:36,y:792,width:40,height:34,color:gold});
  drawText(page,bold,"SV",47,802,15,rgb(1,1,1));
  drawText(page,bold,"SIVIPRO",88,808,18,rgb(1,1,1));
  drawText(page,regular,COOPERATIVA.nombre,88,791,7.5,rgb(.84,.91,.87));
  drawText(page,bold,"LIQUIDACION DEL PRODUCTOR",333,806,12,rgb(1,1,1));
  drawText(page,regular,`Emitido: ${formatDate(new Date())}`,421,789,7,rgb(.84,.91,.87));

  page.drawRectangle({x:36,y:733,width:523,height:31,borderColor:rgb(.28,.34,.31),borderWidth:.7});
  drawText(page,bold,`COMPROBANTE ${item.tipo}-${item.boca}-${item.numero}`,43,751,9,green);
  drawText(page,regular,`Periodo ${period(item.periodo)}  |  Cuota ${item.cuota}  |  Secuencial ${item.secuencial}`,43,738,7.5,muted);
  drawText(page,bold,"DOCUMENTO PRIVADO - NO ES COMPROBANTE AFIP",341,742,6.5,rgb(.48,.24,.12));

  section(page,bold,"DATOS DE LAS PARTES",705);
  cell(page,regular,bold,"Cooperativa",COOPERATIVA.nombre,36,651,261,48);
  cell(page,regular,bold,"Productor",row.productor||item.detalle,298,651,261,48);
  cell(page,regular,bold,"CUIT",COOPERATIVA.cuit,36,619,130);
  cell(page,regular,bold,"Inscripcion INV",COOPERATIVA.inv,166,619,131);
  cell(page,regular,bold,"CUIT",formatCuit(row.cuit),298,619,130);
  cell(page,regular,bold,"Inscripcion INV",row.inv||"No informada",428,619,131);
  cell(page,regular,bold,"Domicilio",COOPERATIVA.domicilio,36,587,261);
  cell(page,regular,bold,"Socio / domicilio",[`Nro. ${row.numeroSocio||"pendiente"}`,row.domicilio].filter(Boolean).join(" - "),298,587,261);

  section(page,bold,"CONDICIONES DE LA LIQUIDACION",558);
  tableRow(page,regular,bold,["Codigo SIA","Periodo","Cuota","Tipo","Boca","Numero"],[100,86,76,76,76,109],532,true);
  tableRow(page,regular,bold,[item.maestro,period(item.periodo),item.cuota,item.tipo,item.boca,item.numero],[100,86,76,76,76,109],512,false);

  section(page,bold,"IMPORTES DE LA OPERACION",480);
  tableRow(page,regular,bold,["Concepto","Base / importe","Alícuota","Importe"],[212,122,80,109],454,true);
  tableRow(page,regular,bold,["Total de la operación",money(item.totalCentavos),"",""],[212,122,80,109],434);
  const ivaRate=item.netoCentavos?item.ivaCentavos/item.netoCentavos*100:0;
  tableRow(page,regular,bold,["IVA",money(item.netoCentavos),`${ivaRate.toLocaleString("es-AR",{maximumFractionDigits:2})}%`,money(item.ivaCentavos)],[212,122,80,109],414);
  tableRow(page,regular,bold,["Neto sin IVA",money(item.netoCentavos),"",money(item.netoCentavos)],[212,122,80,109],394);

  section(page,bold,"DEDUCCIONES Y RETENCIONES",362);
  tableRow(page,regular,bold,["Concepto","Detalle / certificado","Base de calculo","Importe"],[190,143,95,95],336,true);
  const deductionRows:Array<[string,string,string,string]>=[
   ["Descuentos","Importado de SIA Coop",money(item.netoCentavos),money(item.descuentosCentavos)],
   ["Retencion IVA","Importado de SIA Coop",money(item.netoCentavos),money(item.retencionIvaCentavos)],
   ["Ganancias - bienes","Importado de SIA Coop",money(item.netoCentavos),money(item.gananciasBienesCentavos)],
   ["Ingresos brutos","Importado de SIA Coop",money(item.netoCentavos),money(item.ingresosBrutosCentavos)],
   ["Otros descuentos","Importado de SIA Coop",money(item.netoCentavos),money(item.otrosDescuentosCentavos)],
  ];
  let y=316;for(const deduction of deductionRows){tableRow(page,regular,bold,deduction,[190,143,95,95],y);y-=20;}

  const deductions=item.descuentosCentavos+item.retencionIvaCentavos+item.gananciasBienesCentavos+item.ingresosBrutosCentavos+item.otrosDescuentosCentavos;
  const result=item.netoCentavos-deductions;
  section(page,bold,"RESUMEN DE LA LIQUIDACION",194);
  page.drawRectangle({x:36,y:117,width:523,height:69,color:rgb(.95,.97,.96),borderColor:green,borderWidth:1});
  drawText(page,bold,"TOTAL OPERACION",48,168,6.5,muted);drawText(page,bold,money(item.totalCentavos),48,149,11,ink);
  drawText(page,bold,"IVA",184,168,6.5,muted);drawText(page,bold,money(item.ivaCentavos),184,149,11,ink);
  drawText(page,bold,"NETO",294,168,6.5,muted);drawText(page,bold,money(item.netoCentavos),294,149,11,green);
  drawText(page,bold,"DEDUCCIONES",408,168,6.5,muted);drawText(page,bold,money(deductions),408,149,11,ink);
  drawText(page,bold,"SALDO SEGUN DATOS IMPORTADOS",48,128,6.5,muted);drawText(page,bold,money(result),184,126,10,result<0?rgb(.65,.16,.12):green);

  drawText(page,bold,"CONFORMIDAD DIGITAL",36,94,7,green);
  drawText(page,regular,"El productor puede registrar Conforme u Observar desde su portal privado SIVIPRO.",36,81,7.2,muted);
  drawText(page,bold,`Estado: ${item.estadoConformidad.toUpperCase()}`,36,67,7.5,ink);
  if(item.revisadoEn)drawText(page,regular,`Revision: ${formatDate(item.revisadoEn)}`,126,67,7.2,muted);
  if(item.observacion)drawText(page,regular,`Observacion: ${item.observacion}`,36,54,7,muted,515);
  page.drawLine({start:{x:36,y:38},end:{x:559,y:38},thickness:.5,color:rgb(.72,.76,.74)});
  drawText(page,regular,"Generado por SIVIPRO con datos importados de SIA Coop y del padron de productores.",36,25,6.5,muted);
  drawText(page,regular,`ID: ${item.id}`,36,14,5.8,muted);

  const bytes=await pdf.save();
  return new Response(Buffer.from(bytes),{headers:{"Content-Type":"application/pdf","Content-Disposition":`inline; filename="liquidacion-${item.tipo}-${item.boca}-${item.numero}.pdf"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
 }catch(error){console.error("[pdf] liquidacion generation failed",error);throw error;}
}

export const GET=api(handleGET);
