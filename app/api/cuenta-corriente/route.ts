import {z} from "zod";
import {api} from "@/lib/api";
import {getSql} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
export const runtime="nodejs";

const movementInput=z.object({
 productorId:z.string().uuid(),
 fecha:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
 tipo:z.enum(["pago","anticipo","ajuste_credito","ajuste_debito"]),
 concepto:z.string().trim().min(5).max(300),
 referencia:z.string().trim().max(100).optional(),
 importeCentavos:z.number().int().positive().max(999999999999)
});

async function listAccount(productorId:string){
 const sql=getSql();
 const movimientos=await sql`
  WITH movimientos AS (
   SELECT l.id::text AS id,CASE
     WHEN l.periodo ~ '^[0-9]{6} AS fecha,'liquidacion_sicovi'::text AS tipo,
    ('Liquidación SICOVI '||l.tipo||'-'||l.boca||'-'||l.numero)::text AS concepto,
    (l.tipo||'-'||l.boca||'-'||l.numero)::text AS referencia,
    GREATEST(l.neto_centavos-l.descuentos_centavos-l.retencion_iva_centavos-l.ganancias_bienes_centavos-l.ingresos_brutos_centavos-l.otros_descuentos_centavos,0)::bigint AS credito_centavos,
    0::bigint AS debito_centavos,'sicovi'::text AS origen
   FROM liquidaciones_sia l WHERE l.productor_id=${productorId}::uuid
   UNION ALL
   SELECT l.id::text,COALESCE(l.confirmado_en,l.creado_en)::date,'liquidacion_sivipro',
    l.detalle,('SIVIPRO-'||left(l.id::text,8)),l.total_centavos,0::bigint,'sivipro'
   FROM liquidaciones l WHERE l.productor_id=${productorId}::uuid AND l.estado='emitida'
   UNION ALL
   SELECT m.id::text,m.fecha,m.tipo,m.concepto,m.referencia,
    CASE WHEN m.naturaleza='credito' THEN m.importe_centavos ELSE 0 END,
    CASE WHEN m.naturaleza='debito' THEN m.importe_centavos ELSE 0 END,'manual'
   FROM cuenta_corriente_movimientos m WHERE m.productor_id=${productorId}::uuid
  )
  SELECT * FROM movimientos ORDER BY fecha DESC,id DESC`;
 return movimientos.map(row=>({...row,credito_centavos:Number(row.credito_centavos),debito_centavos:Number(row.debito_centavos)}));
}

export const GET=api(async request=>{
 const access=await requireRoles(["administrador","tesoreria","consejo","socio"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const sql=getSql(),url=new URL(request.url);
 const productores=access.usuario.rol==="socio"?[]:await sql`SELECT id,nombre,cuit,numero_socio FROM productores WHERE estado='activo' ORDER BY nombre`;
 const requested=url.searchParams.get("productorId");
 const productorId=access.usuario.rol==="socio"?access.usuario.productorId:requested;
 if(!productorId)return Response.json({productores,productor:null,movimientos:[],resumen:{creditosCentavos:0,debitosCentavos:0,saldoCentavos:0}});
 if(!z.string().uuid().safeParse(productorId).success)return Response.json({error:"Productor inválido."},{status:400});
 const [productor]=await sql`SELECT id,nombre,cuit,numero_socio,inv FROM productores WHERE id=${productorId}::uuid AND estado='activo' LIMIT 1`;
 if(!productor)return Response.json({error:"Productor no encontrado o inactivo."},{status:404});
 const movimientos=await listAccount(String(productorId));
 const creditosCentavos=movimientos.reduce((sum,row)=>sum+Number(row.credito_centavos),0);
 const debitosCentavos=movimientos.reduce((sum,row)=>sum+Number(row.debito_centavos),0);
 return Response.json({productores,productor,movimientos,resumen:{creditosCentavos,debitosCentavos,saldoCentavos:creditosCentavos-debitosCentavos}});
});

export const POST=api(async request=>{
 const access=await requireRoles(["administrador","tesoreria"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const parsed=movementInput.safeParse(await request.json());
 if(!parsed.success)return Response.json({error:"Completa productor, fecha, tipo, concepto e importe."},{status:400});
 const value=parsed.data,sql=getSql();
 const naturaleza=["pago","anticipo","ajuste_debito"].includes(value.tipo)?"debito":"credito";
 const rows=await sql`WITH created AS (
  INSERT INTO cuenta_corriente_movimientos(productor_id,fecha,tipo,naturaleza,concepto,referencia,importe_centavos,usuario_id)
  SELECT p.id,${value.fecha}::date,${value.tipo},${naturaleza},${value.concepto},${value.referencia||null},${value.importeCentavos},${access.usuario.proveedorId}
  FROM productores p WHERE p.id=${value.productorId}::uuid AND p.estado='activo'
  RETURNING *
 ), logged AS (
  INSERT INTO auditoria(usuario_id,entidad,entidad_id,accion,despues)
  SELECT ${access.usuario.proveedorId},'cuenta_corriente',id,'crear_movimiento',to_jsonb(created) FROM created RETURNING id
 ) SELECT created.* FROM created,logged`;
 if(!rows.length)return Response.json({error:"El productor no existe o está inactivo."},{status:404});
 return Response.json(rows[0],{status:201});
});

      AND substring(l.periodo,1,4)::int BETWEEN 1900 AND 2100
      AND substring(l.periodo,5,2)::int BETWEEN 1 AND 12
     THEN make_date(substring(l.periodo,1,4)::int,substring(l.periodo,5,2)::int,1)
     ELSE l.actualizado_en::date
    END AS fecha,'liquidacion_sicovi'::text AS tipo,
    ('Liquidación SICOVI '||l.tipo||'-'||l.boca||'-'||l.numero)::text AS concepto,
    (l.tipo||'-'||l.boca||'-'||l.numero)::text AS referencia,
    GREATEST(l.neto_centavos-l.descuentos_centavos-l.retencion_iva_centavos-l.ganancias_bienes_centavos-l.ingresos_brutos_centavos-l.otros_descuentos_centavos,0)::bigint AS credito_centavos,
    0::bigint AS debito_centavos,'sicovi'::text AS origen
   FROM liquidaciones_sia l WHERE l.productor_id=${productorId}::uuid
   UNION ALL
   SELECT l.id::text,COALESCE(l.confirmado_en,l.creado_en)::date,'liquidacion_sivipro',
    l.detalle,('SIVIPRO-'||left(l.id::text,8)),l.total_centavos,0::bigint,'sivipro'
   FROM liquidaciones l WHERE l.productor_id=${productorId}::uuid AND l.estado='emitida'
   UNION ALL
   SELECT m.id::text,m.fecha,m.tipo,m.concepto,m.referencia,
    CASE WHEN m.naturaleza='credito' THEN m.importe_centavos ELSE 0 END,
    CASE WHEN m.naturaleza='debito' THEN m.importe_centavos ELSE 0 END,'manual'
   FROM cuenta_corriente_movimientos m WHERE m.productor_id=${productorId}::uuid
  )
  SELECT * FROM movimientos ORDER BY fecha DESC,id DESC`;
 return movimientos.map(row=>({...row,credito_centavos:Number(row.credito_centavos),debito_centavos:Number(row.debito_centavos)}));
}

export const GET=api(async request=>{
 const access=await requireRoles(["administrador","tesoreria","consejo","socio"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const sql=getSql(),url=new URL(request.url);
 const productores=access.usuario.rol==="socio"?[]:await sql`SELECT id,nombre,cuit,numero_socio FROM productores WHERE estado='activo' ORDER BY nombre`;
 const requested=url.searchParams.get("productorId");
 const productorId=access.usuario.rol==="socio"?access.usuario.productorId:requested;
 if(!productorId)return Response.json({productores,productor:null,movimientos:[],resumen:{creditosCentavos:0,debitosCentavos:0,saldoCentavos:0}});
 if(!z.string().uuid().safeParse(productorId).success)return Response.json({error:"Productor inválido."},{status:400});
 const [productor]=await sql`SELECT id,nombre,cuit,numero_socio,inv FROM productores WHERE id=${productorId}::uuid AND estado='activo' LIMIT 1`;
 if(!productor)return Response.json({error:"Productor no encontrado o inactivo."},{status:404});
 const movimientos=await listAccount(String(productorId));
 const creditosCentavos=movimientos.reduce((sum,row)=>sum+Number(row.credito_centavos),0);
 const debitosCentavos=movimientos.reduce((sum,row)=>sum+Number(row.debito_centavos),0);
 return Response.json({productores,productor,movimientos,resumen:{creditosCentavos,debitosCentavos,saldoCentavos:creditosCentavos-debitosCentavos}});
});

export const POST=api(async request=>{
 const access=await requireRoles(["administrador","tesoreria"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const parsed=movementInput.safeParse(await request.json());
 if(!parsed.success)return Response.json({error:"Completa productor, fecha, tipo, concepto e importe."},{status:400});
 const value=parsed.data,sql=getSql();
 const naturaleza=["pago","anticipo","ajuste_debito"].includes(value.tipo)?"debito":"credito";
 const rows=await sql`WITH created AS (
  INSERT INTO cuenta_corriente_movimientos(productor_id,fecha,tipo,naturaleza,concepto,referencia,importe_centavos,usuario_id)
  SELECT p.id,${value.fecha}::date,${value.tipo},${naturaleza},${value.concepto},${value.referencia||null},${value.importeCentavos},${access.usuario.proveedorId}
  FROM productores p WHERE p.id=${value.productorId}::uuid AND p.estado='activo'
  RETURNING *
 ), logged AS (
  INSERT INTO auditoria(usuario_id,entidad,entidad_id,accion,despues)
  SELECT ${access.usuario.proveedorId},'cuenta_corriente',id,'crear_movimiento',to_jsonb(created) FROM created RETURNING id
 ) SELECT created.* FROM created,logged`;
 if(!rows.length)return Response.json({error:"El productor no existe o está inactivo."},{status:404});
 return Response.json(rows[0],{status:201});
});
