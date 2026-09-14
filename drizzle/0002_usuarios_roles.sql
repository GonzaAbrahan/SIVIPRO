DO $$ BEGIN
 CREATE TYPE "rol_usuario" AS ENUM ('administrador','bascula','tecnico','tesoreria','consejo');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "usuarios" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 "proveedor_id" varchar(180) NOT NULL UNIQUE,
 "email" varchar(180) NOT NULL UNIQUE,
 "nombre" varchar(180) NOT NULL,
 "rol" rol_usuario DEFAULT 'consejo' NOT NULL,
 "activo" boolean DEFAULT true NOT NULL,
 "ultimo_acceso" timestamptz,
 "creado_en" timestamptz DEFAULT now() NOT NULL,
 "actualizado_en" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "usuarios_rol_activo_idx" ON "usuarios" ("rol","activo");
