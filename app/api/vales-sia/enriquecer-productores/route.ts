import {z} from "zod";
import {api} from "@/lib/api";
import {getDb,getSql} from "@/lib/db";
import {requireRoles} from "@/lib/authz";
import {auditoria,valesSia,valesSiaDocumentos} from "@/lib/schema";
import {eq} from "drizzle-orm";

export const runtime="nodejs";

const row=z.object({numeroVale:z.string().trim().min(1).max(50),cuit:z.string().regex(/^\d{11}$/),inv:z.string().trim().min(2).max(40)});
const input=z.object({filas:z.array(row).max(250).default([]),finalizar:z.boolean().default(false)});

async function handlePOST(request:Request){
 const access=await requireRoles(["administrador"]);
 if(!access.ok)return Response.json({error:access.error},{status:access.status});
 const parsed=input.safeParse(await request.json());
 if(!parsed.success)return Response.json({error:"Revisá número de vale, CUIT e inscripción INV."},{status:400});
 const db=getDb();
 if(parsed.data.filas.length){
  const queries=parsed.data.filas.flatMap(item=>[
   db.update(valesSia).set({productorCuit:item.cuit,productorInv:item.inv,actualizadoEn:new Date()}).where(eq(valesSia.numeroVale,item.numeroVale)),
   db.update(valesSiaDocumentos).set({productorCuit:item.cuit,actualizadoEn:new Date()}).where(eq(valesSiaDocumentos.numeroVale,item.numeroVale))
  ]);
  await db.batch(queries as [typeof queries[number],...typeof queries]);
 }
 let productoresActualizados=0;
 if(parsed.data.finalizar){
  const sql=getSql();
  const updated=await sql`
   WITH base AS (
    SELECT upper(trim(razon_social)) AS nombre_key, productor_cuit AS cuit,
           string_agg(DISTINCT productor_inv, ', ' ORDER BY productor_inv) AS invs
    FROM vales_sia
    WHERE productor_cuit ~ '^\\d{11}$' AND productor_inv IS NOT NULL
    GROUP BY upper(trim(razon_social)), productor_cuit
   ), seguros AS (
    SELECT b.* FROM base b
    WHERE (SELECT count(DISTINCT x.cuit) FROM base x WHERE x.nombre_key=b.nombre_key)=1
      AND (SELECT count(DISTINCT x.nombre_key) FROM base x WHERE x.cuit=b.cuit)=1
   )
   UPDATE productores p SET cuit=s.cuit, inv=left(s.invs,40), actualizado_en=now()
   FROM seguros s
   WHERE upper(trim(p.nombre))=s.nombre_key
     AND (p.cuit IS NULL OR regexp_replace(p.cuit,'\\D','','g')=s.cuit)
     AND NOT EXISTS (
      SELECT 1 FROM productores otro
      WHERE otro.id<>p.id
        AND regexp_replace(coalesce(otro.cuit,''),'\\D','','g')=s.cuit
     )
   RETURNING p.id`;
  productoresActualizados=updated.length;
  await db.insert(auditoria).values({usuarioId:access.usuario.proveedorId,entidad:"productores",entidadId:crypto.randomUUID(),accion:"enriquecimiento_rubro_ii",despues:{productoresActualizados}});
 }
 return Response.json({valesActualizados:parsed.data.filas.length,productoresActualizados});
}

export const POST=api(handlePOST);
