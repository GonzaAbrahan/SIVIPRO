ALTER TYPE "rol_usuario" ADD VALUE IF NOT EXISTS 'socio';
--> statement-breakpoint
ALTER TABLE "usuarios" ALTER COLUMN "rol" SET DEFAULT 'socio';
