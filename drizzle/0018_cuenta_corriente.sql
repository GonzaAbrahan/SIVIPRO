CREATE TABLE IF NOT EXISTS cuenta_corriente_movimientos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 productor_id uuid NOT NULL REFERENCES productores(id),
 fecha date NOT NULL,
 tipo varchar(30) NOT NULL,
 naturaleza varchar(10) NOT NULL,
 concepto varchar(300) NOT NULL,
 referencia varchar(100),
 importe_centavos bigint NOT NULL,
 usuario_id varchar(180) NOT NULL,
 creado_en timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT cuenta_corriente_tipo_valido CHECK (tipo IN ('pago','anticipo','ajuste_credito','ajuste_debito')),
 CONSTRAINT cuenta_corriente_naturaleza_valida CHECK (naturaleza IN ('credito','debito')),
 CONSTRAINT cuenta_corriente_importe_positivo CHECK (importe_centavos > 0)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS cuenta_corriente_productor_fecha_idx ON cuenta_corriente_movimientos(productor_id,fecha DESC,creado_en DESC);
