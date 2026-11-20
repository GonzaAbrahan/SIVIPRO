ALTER TABLE productores
 ADD COLUMN IF NOT EXISTS whatsapp_opt_in boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS whatsapp_opt_in_at timestamptz;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS whatsapp_liquidaciones (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tipo_liquidacion varchar(20) NOT NULL CHECK (tipo_liquidacion IN ('operativa','historica')),
 liquidacion_id uuid NOT NULL,
 productor_id uuid NOT NULL REFERENCES productores(id),
 telefono varchar(30) NOT NULL,
 periodo varchar(6) NOT NULL,
 importe_centavos bigint NOT NULL,
 estado varchar(20) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','enviado','entregado','leido','error')),
 meta_message_id varchar(180),
 error text,
 solicitado_por varchar(180) NOT NULL,
 creado_en timestamptz NOT NULL DEFAULT now(),
 actualizado_en timestamptz NOT NULL DEFAULT now(),
 UNIQUE(tipo_liquidacion, liquidacion_id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_liquidaciones_meta_message_id_unique
 ON whatsapp_liquidaciones(meta_message_id) WHERE meta_message_id IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS whatsapp_liquidaciones_productor_fecha_idx
 ON whatsapp_liquidaciones(productor_id, creado_en DESC);
