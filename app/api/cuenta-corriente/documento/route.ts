import {PDFDocument,StandardFonts,rgb} from "pdf-lib";
import {api} from "@/lib/api";
import {getSql} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
export const runtime="nodejs";

const clean=(value:unknown)=>String(value??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\x7E\xA0-\xFF]/g," ");
const money=(value:number)=>new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS"}).format(value/100).replace(/[\u00a0\u202f]/g," ");
const date=(value:unknown)=>new Intl.DateTimeFormat("es-AR",{day:"2-digit",month:"2-digit",year:"numeric",timeZone:"UTC"}).format(new Date(String(value)));

export const GET=api(async request=>{
 const access=await requireRoles(["administrador","tesoreria","consejo","socio"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const requested=new URL(request.url).searchParams.get("productorId");
 const productorId=access.usuario.rol==="socio"?access.usuario.productorId:requested;
 if(!productorId)return Response.json({error:"Selecciona un productor."},{status:400});
 const sql=getSql();
 const [producer]=await sql`SELECT id,nombre,cuit,inv,numero_socio FROM productores WHERE id=${productorId}::uuid AND estado='activo'`;
 if(!producer)return Response.json({error:"Productor no encontrado."},{status:404});
 const rows=await sql`WITH m AS (
  SELECT l.id::text id,CASE
     WHEN l.periodo ~ '^[0-9]{6} fecha,('Liquidación SICOVI '||l.tipo||'-'||l.boca||'-'||l.numero) concepto,
   GREATEST(l.neto_centavos-l.descuentos_centavos-l.retencion_iva_centavos-l.ganancias_bienes_centavos-l.ingresos_brutos_centavos-l.otros_descuentos_centavos,0)::bigint credito,0::bigint debito
  FROM liquidaciones_sia l WHERE l.productor_id=${productorId}::uuid
  UNION ALL SELECT l.id::text,COALESCE(l.confirmado_en,l.creado_en)::date,l.detalle,l.total_centavos,0::bigint FROM liquidaciones l WHERE l.productor_id=${productorId}::uuid AND l.estado='emitida'
  UNION ALL SELECT x.id::text,x.fecha,x.concepto,CASE WHEN x.naturaleza='credito' THEN x.importe_centavos ELSE 0 END,CASE WHEN x.naturaleza='debito' THEN x.importe_centavos ELSE 0 END FROM cuenta_corriente_movimientos x WHERE x.productor_id=${productorId}::uuid
 ) SELECT * FROM m ORDER BY fecha,id`;
 const pdf=await PDFDocument.create(),regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const green=rgb(.035,.22,.15),gold=rgb(.78,.60,.33),muted=rgb(.36,.42,.39);
 let page=pdf.addPage([595.28,841.89]),y=0,running=0;
 const draw=(font:any,value:unknown,x:number,yy:number,size=8,color=rgb(.08,.12,.1),max=520)=>{let out=clean(value);while(out&&font.widthOfTextAtSize(out,size)>max)out=out.slice(0,-1);page.drawText(out,{x,y:yy,size,font,color});};
 const header=()=>{page.drawRectangle({x:0,y:778,width:595.28,height:64,color:green});page.drawRectangle({x:36,y:793,width:40,height:33,color:gold});draw(bold,"SV",47,803,15,rgb(1,1,1));draw(bold,"SIVIPRO",88,808,18,rgb(1,1,1));draw(regular,"COOPERATIVA DE PRODUCTORES DE JUNIN LTDA.",88,791,7.5,rgb(.85,.92,.88));draw(bold,"ESTADO DE CUENTA",397,805,12,rgb(1,1,1));};
 const columns=()=>{page.drawRectangle({x:36,y,width:523,height:22,color:rgb(.9,.93,.91)});draw(bold,"FECHA",42,y+7,6.5);draw(bold,"CONCEPTO",101,y+7,6.5);draw(bold,"CREDITO",366,y+7,6.5);draw(bold,"DEBITO",432,y+7,6.5);draw(bold,"SALDO",498,y+7,6.5);y-=22;};
 header();draw(bold,producer.nombre,36,746,13,green);draw(regular,`Socio ${producer.numero_socio||"pendiente"} · CUIT ${producer.cuit||"no informado"} · INV ${producer.inv||"no informado"}`,36,729,8,muted);draw(regular,`Emitido el ${date(new Date())}`,430,729,7,muted);y=694;columns();
 for(const row of rows){if(y<72){draw(regular,"Continua en la pagina siguiente",36,35,6.5,muted);page=pdf.addPage([595.28,841.89]);header();y=744;columns();}const credit=Number(row.credito),debit=Number(row.debito);running+=credit-debit;page.drawLine({start:{x:36,y},end:{x:559,y},thickness:.35,color:rgb(.84,.87,.85)});draw(regular,date(row.fecha),42,y-15,7);draw(regular,row.concepto,101,y-15,7,rgb(.08,.12,.1),252);draw(regular,credit?money(credit):"-",366,y-15,7,green,60);draw(regular,debit?money(debit):"-",432,y-15,7,rgb(.55,.2,.18),60);draw(bold,money(running),498,y-15,7,green,58);y-=27;}
 y=Math.max(y-12,48);page.drawRectangle({x:335,y:y-2,width:224,height:34,color:rgb(.93,.96,.94),borderColor:green,borderWidth:.8});draw(bold,"SALDO ACTUAL",348,y+18,7,muted);draw(bold,money(running),456,y+14,11,running<0?rgb(.65,.18,.15):green,92);draw(regular,"Documento privado generado por SIVIPRO. Los movimientos se exponen en orden cronológico.",36,25,6.5,muted);
 pdf.setTitle(`Estado de cuenta - ${clean(producer.nombre)}`);pdf.setAuthor("SIVIPRO");
 const bytes=await pdf.save();return new Response(Buffer.from(bytes),{headers:{"Content-Type":"application/pdf","Content-Disposition":`inline; filename="estado-cuenta-${String(producer.numero_socio||producer.id).replace(/[^a-zA-Z0-9-]/g,"")}.pdf"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
});

      AND substring(l.periodo,1,4)::int BETWEEN 1900 AND 2100
      AND substring(l.periodo,5,2)::int BETWEEN 1 AND 12
     THEN make_date(substring(l.periodo,1,4)::int,substring(l.periodo,5,2)::int,1)
     ELSE l.actualizado_en::date
    END fecha,('Liquidación SICOVI '||l.tipo||'-'||l.boca||'-'||l.numero) concepto,
   GREATEST(l.neto_centavos-l.descuentos_centavos-l.retencion_iva_centavos-l.ganancias_bienes_centavos-l.ingresos_brutos_centavos-l.otros_descuentos_centavos,0)::bigint credito,0::bigint debito
  FROM liquidaciones_sia l WHERE l.productor_id=${productorId}::uuid
  UNION ALL SELECT l.id::text,COALESCE(l.confirmado_en,l.creado_en)::date,l.detalle,l.total_centavos,0::bigint FROM liquidaciones l WHERE l.productor_id=${productorId}::uuid AND l.estado='emitida'
  UNION ALL SELECT x.id::text,x.fecha,x.concepto,CASE WHEN x.naturaleza='credito' THEN x.importe_centavos ELSE 0 END,CASE WHEN x.naturaleza='debito' THEN x.importe_centavos ELSE 0 END FROM cuenta_corriente_movimientos x WHERE x.productor_id=${productorId}::uuid
 ) SELECT * FROM m ORDER BY fecha,id`;
 const pdf=await PDFDocument.create(),regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const green=rgb(.035,.22,.15),gold=rgb(.78,.60,.33),muted=rgb(.36,.42,.39);
 let page=pdf.addPage([595.28,841.89]),y=0,running=0;
 const draw=(font:any,value:unknown,x:number,yy:number,size=8,color=rgb(.08,.12,.1),max=520)=>{let out=clean(value);while(out&&font.widthOfTextAtSize(out,size)>max)out=out.slice(0,-1);page.drawText(out,{x,y:yy,size,font,color});};
 const header=()=>{page.drawRectangle({x:0,y:778,width:595.28,height:64,color:green});page.drawRectangle({x:36,y:793,width:40,height:33,color:gold});draw(bold,"SV",47,803,15,rgb(1,1,1));draw(bold,"SIVIPRO",88,808,18,rgb(1,1,1));draw(regular,"COOPERATIVA DE PRODUCTORES DE JUNIN LTDA.",88,791,7.5,rgb(.85,.92,.88));draw(bold,"ESTADO DE CUENTA",397,805,12,rgb(1,1,1));};
 const columns=()=>{page.drawRectangle({x:36,y,width:523,height:22,color:rgb(.9,.93,.91)});draw(bold,"FECHA",42,y+7,6.5);draw(bold,"CONCEPTO",101,y+7,6.5);draw(bold,"CREDITO",366,y+7,6.5);draw(bold,"DEBITO",432,y+7,6.5);draw(bold,"SALDO",498,y+7,6.5);y-=22;};
 header();draw(bold,producer.nombre,36,746,13,green);draw(regular,`Socio ${producer.numero_socio||"pendiente"} · CUIT ${producer.cuit||"no informado"} · INV ${producer.inv||"no informado"}`,36,729,8,muted);draw(regular,`Emitido el ${date(new Date())}`,430,729,7,muted);y=694;columns();
 for(const row of rows){if(y<72){draw(regular,"Continua en la pagina siguiente",36,35,6.5,muted);page=pdf.addPage([595.28,841.89]);header();y=744;columns();}const credit=Number(row.credito),debit=Number(row.debito);running+=credit-debit;page.drawLine({start:{x:36,y},end:{x:559,y},thickness:.35,color:rgb(.84,.87,.85)});draw(regular,date(row.fecha),42,y-15,7);draw(regular,row.concepto,101,y-15,7,rgb(.08,.12,.1),252);draw(regular,credit?money(credit):"-",366,y-15,7,green,60);draw(regular,debit?money(debit):"-",432,y-15,7,rgb(.55,.2,.18),60);draw(bold,money(running),498,y-15,7,green,58);y-=27;}
 y=Math.max(y-12,48);page.drawRectangle({x:335,y:y-2,width:224,height:34,color:rgb(.93,.96,.94),borderColor:green,borderWidth:.8});draw(bold,"SALDO ACTUAL",348,y+18,7,muted);draw(bold,money(running),456,y+14,11,running<0?rgb(.65,.18,.15):green,92);draw(regular,"Documento privado generado por SIVIPRO. Los movimientos se exponen en orden cronológico.",36,25,6.5,muted);
 pdf.setTitle(`Estado de cuenta - ${clean(producer.nombre)}`);pdf.setAuthor("SIVIPRO");
 const bytes=await pdf.save();return new Response(Buffer.from(bytes),{headers:{"Content-Type":"application/pdf","Content-Disposition":`inline; filename="estado-cuenta-${String(producer.numero_socio||producer.id).replace(/[^a-zA-Z0-9-]/g,"")}.pdf"`,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
});
