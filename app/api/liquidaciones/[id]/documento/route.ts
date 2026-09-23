import {PDFDocument,StandardFonts,rgb} from "pdf-lib";
import {eq} from "drizzle-orm";
import {api} from "@/lib/api";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {liquidacionesSia,productores} from "@/lib/schema";

export const runtime="nodejs";
const money=(value:number)=>new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS"}).format(value/100).replace(/[\u00a0\u202f]/g," ");

async function handleGET(_request:Request,{params}:{params:Promise<{id:string}>}){
 try{
 const access=await requireRoles(["administrador","tesoreria","consejo","socio"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const {id}=await params,db=getDb();
 const [row]=await db.select({liquidacion:liquidacionesSia,productor:productores.nombre,cuit:productores.cuit}).from(liquidacionesSia).leftJoin(productores,eq(liquidacionesSia.productorId,productores.id)).where(eq(liquidacionesSia.id,id)).limit(1);
 if(!row)return Response.json({error:"Liquidación no encontrada."},{status:404});
 if(access.usuario.rol==="socio"&&row.liquidacion.productorId!==access.usuario.productorId)return Response.json({error:"Documento no autorizado."},{status:403});
 const item=row.liquidacion,pdf=await PDFDocument.create(),page=pdf.addPage([595.28,841.89]),regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold),green=rgb(.06,.25,.18),muted=rgb(.38,.44,.41);
 const text=(value:string,x:number,y:number,size=10,font=regular,color=rgb(.08,.12,.1))=>page.drawText(value,{x,y,size,font,color});
 page.drawRectangle({x:0,y:760,width:595.28,height:81,color:green});
 text("SIVIPRO",42,805,22,bold,rgb(1,1,1));text("COOPERATIVA DE PRODUCTORES DE JUNÍN LTDA.",42,783,10,regular,rgb(.83,.91,.87));
 text("LIQUIDACIÓN DE PRODUCTOR",42,724,17,bold,green);text(`Comprobante ${item.tipo}-${item.boca}-${item.numero}`,42,703,11,regular,muted);
 const fields:Array<[string,string]>=[["Productor",row.productor||item.detalle],["CUIT",row.cuit||"No informado"],["Código SIA",item.maestro],["Período",`${item.periodo.slice(4,6)}/${item.periodo.slice(0,4)}`],["Cuota",item.cuota],["Secuencial",item.secuencial]];
 let y=660;for(const [label,value] of fields){text(label.toUpperCase(),42,y,8,bold,muted);text(value,175,y,11,regular);y-=29;}
 page.drawRectangle({x:42,y:385,width:511,height:75,color:rgb(.95,.97,.96),borderColor:rgb(.83,.88,.85),borderWidth:1});
 text("TOTAL",58,435,9,bold,muted);text(money(item.totalCentavos),58,408,15,bold,green);
 text("IVA",225,435,9,bold,muted);text(money(item.ivaCentavos),225,408,15,bold);
 text("NETO",390,435,9,bold,muted);text(money(item.netoCentavos),390,408,15,bold,green);
 const descuentos=item.descuentosCentavos+item.retencionIvaCentavos+item.gananciasBienesCentavos+item.ingresosBrutosCentavos+item.otrosDescuentosCentavos;
 text("DESCUENTOS Y RETENCIONES",42,344,9,bold,muted);text(money(descuentos),42,320,14,bold);
 text("Conformidad digital",42,250,11,bold,green);text("El productor puede registrar Conforme u Observar desde su portal privado.",42,232,9,regular,muted);
 text(`Estado actual: ${item.estadoConformidad.toUpperCase()}`,42,207,10,bold);if(item.observacion)text(`Observación: ${item.observacion.slice(0,80)}`,42,188,9,regular);
 text("Documento generado por SIVIPRO · Información privada",42,50,8,regular,muted);
 const bytes=await pdf.save();
 return new Response(Buffer.from(bytes),{headers:{"Content-Type":"application/pdf","Content-Disposition":`inline; filename="liquidacion-${item.tipo}-${item.boca}-${item.numero}.pdf"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
 }catch(error){console.error("[pdf] liquidacion generation failed",error);throw error;}
}

export const GET=api(handleGET);
