ALTER TABLE "liquidaciones_sia" ADD COLUMN IF NOT EXISTS "estado_conformidad" "estado_conformidad_vale" DEFAULT 'pendiente' NOT NULL;
--> statement-breakpoint
ALTER TABLE "liquidaciones_sia" ADD COLUMN IF NOT EXISTS "observacion" text;
--> statement-breakpoint
ALTER TABLE "liquidaciones_sia" ADD COLUMN IF NOT EXISTS "revisado_por" varchar(180);
--> statement-breakpoint
ALTER TABLE "liquidaciones_sia" ADD COLUMN IF NOT EXISTS "revisado_en" timestamp with time zone;
