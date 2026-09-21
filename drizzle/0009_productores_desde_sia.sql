ALTER TABLE "productores" ALTER COLUMN "cuit" DROP NOT NULL;
--> statement-breakpoint
WITH source AS (
  SELECT DISTINCT ON (clave)
    maestro,
    trim(detalle) AS nombre,
    clave
  FROM (
    SELECT
      maestro,
      detalle,
      regexp_replace(translate(lower(trim(detalle)),'áéíóúüñ','aeiouun'),'[^a-z0-9]+','','g') AS clave,
      periodo
    FROM liquidaciones_sia
    WHERE trim(detalle) <> ''
  ) rows
  ORDER BY clave, periodo DESC
)
INSERT INTO productores(id,numero_socio,nombre,cuit,estado)
SELECT gen_random_uuid(),source.maestro,source.nombre,NULL,'activo'
FROM source
WHERE source.clave <> ''
  AND NOT EXISTS (
    SELECT 1 FROM productores p
    WHERE regexp_replace(translate(lower(trim(p.nombre)),'áéíóúüñ','aeiouun'),'[^a-z0-9]+','','g')=source.clave
  );
--> statement-breakpoint
WITH source AS (
  SELECT DISTINCT ON (clave)
    trim(titular_vinedo) AS nombre,
    clave
  FROM (
    SELECT
      titular_vinedo,
      regexp_replace(translate(lower(trim(titular_vinedo)),'áéíóúüñ','aeiouun'),'[^a-z0-9]+','','g') AS clave
    FROM vinedos
    WHERE trim(titular_vinedo) <> ''
  ) rows
  ORDER BY clave
)
INSERT INTO productores(id,nombre,cuit,estado)
SELECT gen_random_uuid(),source.nombre,NULL,'activo'
FROM source
WHERE source.clave <> ''
  AND NOT EXISTS (
    SELECT 1 FROM productores p
    WHERE regexp_replace(translate(lower(trim(p.nombre)),'áéíóúüñ','aeiouun'),'[^a-z0-9]+','','g')=source.clave
  );
--> statement-breakpoint
WITH unique_productores AS (
  SELECT
    regexp_replace(translate(lower(trim(nombre)),'áéíóúüñ','aeiouun'),'[^a-z0-9]+','','g') AS clave,
    (array_agg(id))[1] AS id
  FROM productores
  GROUP BY 1
  HAVING count(*)=1
)
UPDATE liquidaciones_sia l
SET productor_id=p.id
FROM unique_productores p
WHERE l.productor_id IS NULL
  AND regexp_replace(translate(lower(trim(l.detalle)),'áéíóúüñ','aeiouun'),'[^a-z0-9]+','','g')=p.clave;
--> statement-breakpoint
WITH unique_productores AS (
  SELECT
    regexp_replace(translate(lower(trim(nombre)),'áéíóúüñ','aeiouun'),'[^a-z0-9]+','','g') AS clave,
    (array_agg(id))[1] AS id
  FROM productores
  GROUP BY 1
  HAVING count(*)=1
)
UPDATE vinedos v
SET productor_id=p.id
FROM unique_productores p
WHERE v.productor_id IS NULL
  AND regexp_replace(translate(lower(trim(v.titular_vinedo)),'áéíóúüñ','aeiouun'),'[^a-z0-9]+','','g')=p.clave;
