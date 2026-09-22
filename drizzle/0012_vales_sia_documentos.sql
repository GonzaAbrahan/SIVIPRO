CREATE TYPE "estado_conformidad_vale" AS ENUM ('pendiente', 'conforme', 'observado');
--> statement-breakpoint
CREATE TABLE "vales_sia_documentos" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "numero_vale" varchar(50) NOT NULL,
  "oblea_inv" varchar(50) NOT NULL,
  "productor_cuit" varchar(13) NOT NULL,
  "nombre" text NOT NULL,
  "blob_path" text NOT NULL,
  "sha256" varchar(64) NOT NULL,
  "tipo_mime" varchar(100) DEFAULT 'application/pdf' NOT NULL,
  "estado_conformidad" "estado_conformidad_vale" DEFAULT 'pendiente' NOT NULL,
  "observacion" text,
  "revisado_por" varchar(180),
  "revisado_en" timestamp with time zone,
  "creado_en" timestamp with time zone DEFAULT now() NOT NULL,
  "actualizado_en" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "vales_sia_documentos_numero_vale_unique" UNIQUE("numero_vale"),
  CONSTRAINT "vales_sia_documentos_blob_path_unique" UNIQUE("blob_path"),
  CONSTRAINT "vales_sia_documentos_sha256_unique" UNIQUE("sha256")
);
--> statement-breakpoint
ALTER TABLE "vales_sia_documentos" ADD CONSTRAINT "vales_sia_documentos_numero_vale_vales_sia_numero_vale_fk" FOREIGN KEY ("numero_vale") REFERENCES "public"."vales_sia"("numero_vale") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "vales_sia_documentos_productor_cuit_idx" ON "vales_sia_documentos" USING btree ("productor_cuit");
--> statement-breakpoint
CREATE INDEX "vales_sia_documentos_estado_idx" ON "vales_sia_documentos" USING btree ("estado_conformidad");
