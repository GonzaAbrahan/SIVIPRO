ALTER TABLE "vales_sia" ADD COLUMN IF NOT EXISTS "productor_cuit" varchar(13);
--> statement-breakpoint
ALTER TABLE "vales_sia" ADD COLUMN IF NOT EXISTS "productor_inv" varchar(40);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "vales_sia_productor_cuit_idx" ON "vales_sia" USING btree ("productor_cuit");
