CREATE TABLE IF NOT EXISTS liquidaciones_documentos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 productor_id uuid NOT NULL REFERENCES productores(id),
 tipo_comprobante varchar(2) NOT NULL CHECK (tipo_comprobante IN ('36','37')),
 boca varchar(10) NOT NULL,
 numero varchar(30) NOT NULL,
 periodo varchar(6) NOT NULL,
 fecha_emision date NOT NULL,
 total_centavos bigint NOT NULL,
 blob_path text NOT NULL,
 sha256 varchar(64) NOT NULL,
 nombre_archivo text NOT NULL,
 pagina_original integer NOT NULL CHECK (pagina_original > 0),
 pagina_duplicado integer NOT NULL CHECK (pagina_duplicado > pagina_original),
 tamano_bytes bigint NOT NULL,
 usuario_id varchar(180) NOT NULL,
 creado_en timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT liquidaciones_documentos_comprobante_unique UNIQUE(tipo_comprobante,boca,numero),
 CONSTRAINT liquidaciones_documentos_sha256_unique UNIQUE(sha256)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS liquidaciones_documentos_productor_periodo_idx ON liquidaciones_documentos(productor_id,periodo DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS liquidaciones_documentos_tipo_periodo_idx ON liquidaciones_documentos(tipo_comprobante,periodo DESC);
