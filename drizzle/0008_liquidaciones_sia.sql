CREATE TABLE IF NOT EXISTS "liquidaciones_sia" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "secuencial" varchar(30) NOT NULL UNIQUE,
  "productor_id" uuid REFERENCES "public"."productores"("id"),
  "maestro" varchar(30) NOT NULL,
  "detalle" varchar(250) NOT NULL,
  "tipo" varchar(10) NOT NULL,
  "boca" varchar(10) NOT NULL,
  "numero" varchar(30) NOT NULL,
  "periodo" varchar(6) NOT NULL,
  "cuota" varchar(20) NOT NULL,
  "total_centavos" bigint NOT NULL,
  "iva_centavos" bigint NOT NULL,
  "neto_centavos" bigint NOT NULL,
  "descuentos_centavos" bigint NOT NULL,
  "retencion_iva_centavos" bigint NOT NULL,
  "ganancias_bienes_centavos" bigint NOT NULL,
  "ingresos_brutos_centavos" bigint NOT NULL,
  "otros_descuentos_centavos" bigint NOT NULL,
  "actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "liquidaciones_sia_productor_idx" ON "liquidaciones_sia" ("productor_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "liquidaciones_sia_periodo_idx" ON "liquidaciones_sia" ("periodo" DESC);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "liquidaciones_sia_comprobante_idx" ON "liquidaciones_sia" ("tipo","boca","numero");
