CREATE TABLE IF NOT EXISTS "vales_sia" (
  "numero_vale" varchar(50) PRIMARY KEY NOT NULL,
  "fecha" date NOT NULL,
  "oblea_inv" varchar(50) NOT NULL,
  "estado" varchar(20) NOT NULL,
  "titular_codigo" varchar(30) NOT NULL,
  "razon_social" varchar(250) NOT NULL,
  "tipo_cosecha" varchar(30) NOT NULL,
  "modo_pesada" varchar(30) NOT NULL,
  "renspa" varchar(80),
  "actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "vales_sia_estado_check" CHECK ("estado" IN ('Transmitido','Eliminado','Generado','Anulado'))
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vales_sia_fecha_idx" ON "vales_sia" ("fecha");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vales_sia_titular_idx" ON "vales_sia" ("titular_codigo");
--> statement-breakpoint
