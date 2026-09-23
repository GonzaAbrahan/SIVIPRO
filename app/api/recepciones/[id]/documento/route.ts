import {PDFDocument,PDFFont,PDFPage,StandardFonts,rgb} from "pdf-lib";
import {eq} from "drizzle-orm";
import {api} from "@/lib/api";
import {getDb} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {fincas,productores,recepciones} from "@/lib/schema";

export const runtime="nodejs";
const COOP={nombre:"COOP. PRODUCTORES DE JUNIN LTDA.",cuit:"30503018876",inv:"D-71160"};
const clean=(value:unknown)=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\x7E\xA0-\xFF]/g," ");
const date=(value:Date)=>new Intl.DateTimeFormat("es-AR",{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"America/Argentina/Mendoza"}).format(value);
const dateTime=(value:Date)=>new Intl.DateTimeFormat("es-AR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"America/Argentina/Mendoza"}).format(value);
function text(page:PDFPage,font:PDFFont,value:unknown,x:number,y:number,size=8,maxWidth?:number){let out=clean(value);if(maxWidth){while(out.length&&font.widthOfTextAtSize(out,size)>maxWidth)out=out.slice(0,-1);if(out!==clean(value))out=out.slice(0,-3)+"...";}page.drawText(out,{x,y,size,font,color:rgb(.36,.36,.36)});}
function lines(page:PDFPage,x:number,y:number,width:number,height:number){page.drawRectangle({x,y,width,height,borderColor:rgb(.32,.32,.32),borderWidth:1});}
function rubro(page:PDFPage,bold:PDFFont,label:string,y:number,height:number){lines(page,38,y,522,height);page.drawLine({start:{x:80,y},end:{x:80,y:y+height},thickness:1,color:rgb(.32,.32,.32)});text(page,bold,label,42,y+height/2-3,5.5,34);}

async function handleGET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const access=await requireRoles(["administrador","bascula","tecnico","tesoreria","consejo","socio"]);if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const {id}=await params,db=getDb();
 const [row]=await db.select({recepcion:recepciones,productor:productores.nombre,cuit:productores.cuit,inv:productores.inv,domicilio:productores.domicilio,fincaCodigo:fincas.codigo,fincaNombre:fincas.nombre}).from(recepciones).innerJoin(productores,eq(recepciones.productorId,productores.id)).leftJoin(fincas,eq(recepciones.fincaId,fincas.id)).where(eq(recepciones.id,id)).limit(1);
 if(!row)return Response.json({error:"Recepción no encontrada."},{status:404});
 if(access.usuario.rol==="socio"&&row.recepcion.productorId!==access.usuario.productorId)return Response.json({error:"Documento no autorizado."},{status:403});
 const item=row.recepcion,pdf=await PDFDocument.create();pdf.setTitle(`Recepción INV ${item.numeroVale}`);pdf.setAuthor("SIVIPRO - Cooperativa de Productores de Junin Ltda.");
 const page=pdf.addPage([595.28,841.89]),regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 page.drawCircle({x:68,y:790,size:28,borderColor:rgb(.2,.2,.2),borderWidth:1.4});text(page,bold,"INV",48,782,17);text(page,regular,"INSTITUTO NACIONAL",38,750,7.5);text(page,regular,"DE VITIVINICULTURA",38,738,7.5);
 text(page,bold,"DECLARACION JURADA INGRESO UVA",174,792,13);text(page,regular,date(item.fechaHora),493,755,10);
 text(page,regular,`Oblea: ${item.oblea||"No informada"}`,174,730,8);text(page,regular,`Nro vale: ${item.numeroVale}`,315,730,8);

 rubro(page,bold,"RUBRO I",618,88);text(page,bold,"BODEGA, FABRICA O DISTRIBUIDORA",86,690,8);page.drawLine({start:{x:80,y:681},end:{x:560,y:681},thickness:1,color:rgb(.32,.32,.32)});page.drawLine({start:{x:355,y:618},end:{x:355,y:681},thickness:1,color:rgb(.32,.32,.32)});text(page,bold,`RAZON SOCIAL: ${COOP.nombre}`,88,653,8,255);text(page,bold,"N DE INSCRIPCIONES",361,670,7.5);text(page,bold,`INV: ${COOP.inv}`,361,650,7);text(page,bold,`CUIT: ${COOP.cuit}`,361,638,7);
 rubro(page,bold,"RUBRO II",512,90);text(page,bold,"VINATERO, CONTRATISTA O PROPIETARIO UVA",86,586,8);page.drawLine({start:{x:80,y:576},end:{x:560,y:576},thickness:1,color:rgb(.32,.32,.32)});page.drawLine({start:{x:355,y:512},end:{x:355,y:576},thickness:1,color:rgb(.32,.32,.32)});text(page,bold,`RAZON SOCIAL: ${row.productor}`,88,545,8,255);if(row.fincaCodigo)text(page,regular,`VINEDO: ${row.fincaCodigo} - ${row.fincaNombre||""}`,88,529,7,255);text(page,bold,"N DE INSCRIPCIONES",361,565,7.5);text(page,bold,`INV: ${row.inv||"No informado"}`,361,545,7);text(page,bold,`CUIT PROPIEDAD UVA: ${(row.cuit||"").replace(/\D/g,"")||"No informado"}`,361,532,6.8);text(page,bold,`CUIT PROPIEDAD VINEDO: ${(row.cuit||"").replace(/\D/g,"")||"No informado"}`,361,519,6.8);
 rubro(page,bold,"RUBRO III",454,46);text(page,bold,"PESADA - KG",86,486,8);page.drawLine({start:{x:80,y:478},end:{x:560,y:478},thickness:1,color:rgb(.32,.32,.32)});text(page,bold,`Bruto: ${item.pesoBruto}`,145,461,8);text(page,bold,`Tara: ${item.tara}`,275,461,8);text(page,bold,`Neto: ${item.pesoNeto}`,405,461,8);
 rubro(page,bold,"RUBRO IV",392,48);text(page,bold,"CARACTERISTICAS DEL VEHICULO",86,427,8);page.drawLine({start:{x:80,y:418},end:{x:560,y:418},thickness:1,color:rgb(.32,.32,.32)});text(page,bold,`PATENTE N: ${item.patente||"No informada"}`,93,403,7);text(page,bold,`MODELO: ${item.modeloVehiculo||"No informado"}`,230,403,7);text(page,bold,`CUIL CONDUCTOR: ${item.conductorCuil||"No informado"}`,93,392,6.8);text(page,bold,`NOMBRE CONDUCTOR: ${item.conductor||"No informado"}`,340,392,6.8,210);
 rubro(page,bold,"RUBRO V",331,45);text(page,bold,`Uva Organica: ${item.organica?"Si":"No"}`,93,354,8);text(page,bold,`VARIEDAD: ${item.variedad}`,190,354,8,170);text(page,bold,`TENOR DE AZUCAR: ${item.tenorAzucar?item.tenorAzucar+" g/l":"No informado"}`,375,354,7.5,175);text(page,bold,`CODIGO: ${item.codigoVariedad||"No informado"}`,93,337,7.5);
 rubro(page,bold,"RUBRO VI",276,38);text(page,bold,"MODALIDAD DE COMERCIALIZACION",86,301,8);const modal=(item.modalidad||"Propia").toLowerCase();text(page,bold,`1 PROPIO ${modal.startsWith("prop")?"X":""}`,93,283,7.5);text(page,bold,`2 ADQUIRIDA ${modal.startsWith("adq")?"X":""}`,210,283,7.5);text(page,bold,`3 TERCERO ${modal.startsWith("ter")?"X":""}`,350,283,7.5);
 rubro(page,bold,"RUBRO VII",178,82);text(page,bold,"OBSERVACIONES",86,246,8);text(page,regular,item.observaciones||"Sin observaciones",165,246,7.5,382);text(page,bold,`Tipo de cosecha: ${item.tipoCosecha||"No informado"}`,86,226,7.5);text(page,bold,dateTime(item.fechaHora),355,226,7.5);
 text(page,bold,"Los datos consignados precedentemente, tienen caracteres de DECLARACION JURADA",50,158,8.5);page.drawLine({start:{x:50,y:104},end:{x:240,y:104},thickness:.7,color:rgb(.35,.35,.35),dashArray:[2,2]});page.drawLine({start:{x:290,y:104},end:{x:530,y:104},thickness:.7,color:rgb(.35,.35,.35),dashArray:[2,2]});text(page,bold,"Firma del responsable del vinedo",50,89,8);text(page,bold,"Firma y sello del responsable de bodega",290,89,8);text(page,bold,"DOC. IDENTIDAD N: ........................",50,56,8);
 const bytes=await pdf.save();return new Response(Buffer.from(bytes),{headers:{"Content-Type":"application/pdf","Content-Disposition":`inline; filename="recepcion-inv-${item.numeroVale}.pdf"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
}
export const GET=api(handleGET);
