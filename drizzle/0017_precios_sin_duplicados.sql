WITH ranked AS (
 SELECT "clave",row_number() OVER (PARTITION BY "anio","categoria_codigo","articulo_codigo" ORDER BY "actualizado_en" DESC,"clave" DESC) AS rn
 FROM "precios_vino"
)
DELETE FROM "precios_vino" p USING ranked r WHERE p."clave"=r."clave" AND r.rn>1;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "precios_vino_anio_categoria_articulo_unique" ON "precios_vino" ("anio","categoria_codigo","articulo_codigo");
