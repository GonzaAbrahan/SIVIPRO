CREATE TABLE IF NOT EXISTS "vinedos" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "productor_id" uuid,
  "codigo" varchar(40) NOT NULL UNIQUE,
  "empresa" varchar(180),
  "titular_vinedo" varchar(250) NOT NULL,
  "titular_pago" varchar(250),
  "domicilio" text,
  "localidad" varchar(120),
  "superficie_total" numeric(12,4) NOT NULL,
  "superficie_cultivada" numeric(12,4) NOT NULL,
  "activo" boolean DEFAULT true NOT NULL,
  "fondo_solidario" boolean DEFAULT false NOT NULL,
  "creado_en" timestamp with time zone DEFAULT now() NOT NULL,
  "actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "vinedos_productor_id_productores_id_fk"
    FOREIGN KEY ("productor_id") REFERENCES "public"."productores"("id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "vinedo_variedades" (
  "vinedo_id" uuid NOT NULL,
  "codigo" varchar(30) NOT NULL,
  "nombre" varchar(150) NOT NULL,
  "hectareas_espaldero_alto" numeric(12,4) DEFAULT 0 NOT NULL,
  "hectareas_espaldero_bajo" numeric(12,4) DEFAULT 0 NOT NULL,
  "hectareas_parral" numeric(12,4) DEFAULT 0 NOT NULL,
  "actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "vinedo_variedades_vinedo_id_codigo_pk" PRIMARY KEY("vinedo_id","codigo"),
  CONSTRAINT "vinedo_variedades_vinedo_id_vinedos_id_fk"
    FOREIGN KEY ("vinedo_id") REFERENCES "public"."vinedos"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vinedos_titular_idx" ON "vinedos" ("titular_vinedo");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vinedos_localidad_idx" ON "vinedos" ("localidad");
