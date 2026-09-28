import {z} from "zod";
import {api} from "@/lib/api";
import {getSql} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
export const runtime="nodejs";

const input=z.object({
 productorId:z.string().uuid(),fecha:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),fechaVencimiento:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
 tipo:z.enum(["pago","anticipo","ajuste_credito","ajuste_debito"]),concepto:z.string().trim().min(5).max(300),referencia:z.string().trim().max(100).optional(),
 comprobanteTipo:z.string().trim().max(40).optional(),comprobanteNumero:z.string().trim().max(80).optional(),medioPago:z.string().trim().max(40).optional(),
 banco:z.string().trim().max(120).optional(),numeroOperacion:z.string().trim().max(120).optional(),cosecha:z.number().int().min(1900).max(2200).optional(),
 moneda:z.enum(["ARS","USD"]).default("ARS"),observaciones:z.string().trim().max(2000).optional(),conciliado:z.boolean().default(false),importeCentavos:z.number().int().positive().max(999999999999)
});

async function movements(productorId:string){const sql=getSql();const rows=await sql`
 WITH m AS (
  SELECT l.id::text id,CASE WHEN l.periodo ~ '^[0-9]{6}$' AND substring(l.periodo,5,2)::int BETWEEN 1 AND 12 THEN make_date(substring(l.periodo,1,4)::int,substring(l.periodo,5,2)::int,1) ELSE l.actualizado_en::date END fecha,
   NULL::date fecha_vencimiento,'liquidacion_sicovi'::text tipo,('Liquidación SICOVI '||l.tipo||'-'||l.boca||'-'||l.numero)::text concepto,(l.tipo||'-'||l.boca||'-'||l.numero)::text referencia,
   l.tipo::text comprobante_tipo,l.numero::text comprobante_numero,NULL::text medio_pago,NULL::text banco,NULL::text numero_operacion,NULL::integer cosecha,'ARS'::text moneda,NULL::text observaciones,true conciliado,
   GREATEST(l.neto_centavos-l.descuentos_centavos-l.retencion_iva_centavos-l.ganancias_bienes_centavos-l.ingresos_brutos_centavos-l.otros_descuentos_centavos,0)::bigint credito_centavos,0::bigint debito_centavos,'sicovi'::text origen
  FROM liquidaciones_sia l WHERE l.productor_id=${productorId}::uuid
  UNION ALL
  SELECT l.id::text,COALESCE(l.fecha_emision,l.confirmado_en::date,l.creado_en::date),l.fecha_vencimiento,'liquidacion_sivipro',l.detalle,l.numero_comprobante,'Liquidación',l.numero_comprobante,NULL,NULL,NULL,l.cosecha,l.moneda,l.observaciones,true,l.total_centavos,0::bigint,'sivipro'
  FROM liquidaciones l WHERE l.productor_id=${productorId}::uuid AND l.estado='emitida'
  UNION ALL
  SELECT x.id::text,x.fecha,x.fecha_vencimiento,x.tipo,x.concepto,x.referencia,x.comprobante_tipo,x.comprobante_numero,x.medio_pago,x.banco,x.numero_operacion,x.cosecha,x.moneda,x.observaciones,x.conciliado,
   CASE WHEN x.naturaleza='credito' THEN x.importe_centavos ELSE 0 END,CASE WHEN x.naturaleza='debito' THEN x.importe_centavos ELSE 0 END,'manual'
  FROM cuenta_corriente_movimientos x WHERE x.productor_id=${productorId}::uuid
 ) SELECT * FROM m ORDER BY fecha DESC,id DESC`;
 return rows.map(r=>({...r,credito_centavos:Number(r.credito_centavos),debito_centavos:Number(r.debito_centavos)}));}

export const GET=api(async request=>{const a=await requireRoles(["administrador","tesoreria","consejo","socio"]);if(!a.ok)return Response.json({error:a.error},{status:a.status});const sql=getSql(),url=new URL(request.url);const productores=a.usuario.rol==="socio"?[]:await sql`SELECT id,nombre,cuit,numero_socio FROM productores WHERE estado='activo' ORDER BY nombre`;const productorId=a.usuario.rol==="socio"?a.usuario.productorId:url.searchParams.get("productorId");if(!productorId)return Response.json({productores,productor:null,movimientos:[],resumen:{creditosCentavos:0,debitosCentavos:0,saldoCentavos:0}});if(!z.string().uuid().safeParse(productorId).success)return Response.json({error:"Productor inválido."},{status:400});const [productor]=await sql`SELECT id,nombre,cuit,numero_socio,inv FROM productores WHERE id=${productorId}::uuid AND estado='activo' LIMIT 1`;if(!productor)return Response.json({error:"Productor no encontrado o inactivo."},{status:404});const movimientos=await movements(String(productorId)),creditosCentavos=movimientos.reduce((s,r)=>s+r.credito_centavos,0),debitosCentavos=movimientos.reduce((s,r)=>s+r.debito_centavos,0);return Response.json({productores,productor,movimientos,resumen:{creditosCentavos,debitosCentavos,saldoCentavos:creditosCentavos-debitosCentavos}})});

export const POST=api(async request=>{const a=await requireRoles(["administrador","tesoreria"]);if(!a.ok)return Response.json({error:a.error},{status:a.status});const parsed=input.safeParse(await request.json());if(!parsed.success)return Response.json({error:"Revisá los datos obligatorios y los importes."},{status:400});const v=parsed.data,sql=getSql(),naturaleza=["pago","anticipo","ajuste_debito"].includes(v.tipo)?"debito":"credito";const rows=await sql`WITH created AS (
 INSERT INTO cuenta_corriente_movimientos(productor_id,fecha,fecha_vencimiento,tipo,naturaleza,concepto,referencia,comprobante_tipo,comprobante_numero,medio_pago,banco,numero_operacion,cosecha,moneda,observaciones,conciliado,importe_centavos,usuario_id)
 SELECT p.id,${v.fecha}::date,${v.fechaVencimiento||null}::date,${v.tipo},${naturaleza},${v.concepto},${v.referencia||null},${v.comprobanteTipo||null},${v.comprobanteNumero||null},${v.medioPago||null},${v.banco||null},${v.numeroOperacion||null},${v.cosecha||null},${v.moneda},${v.observaciones||null},${v.conciliado},${v.importeCentavos},${a.usuario.proveedorId}
 FROM productores p WHERE p.id=${v.productorId}::uuid AND p.estado='activo' RETURNING *),logged AS (INSERT INTO auditoria(usuario_id,entidad,entidad_id,accion,despues) SELECT ${a.usuario.proveedorId},'cuenta_corriente',id,'crear_movimiento',to_jsonb(created) FROM created RETURNING id) SELECT created.* FROM created,logged`;if(!rows.length)return Response.json({error:"El productor no existe o está inactivo."},{status:404});return Response.json(rows[0],{status:201})});
