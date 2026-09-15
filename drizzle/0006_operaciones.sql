CREATE TABLE insumos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), codigo varchar(60) NOT NULL UNIQUE,
 nombre varchar(180) NOT NULL, unidad varchar(30) NOT NULL, lote varchar(80) NOT NULL,
 vencimiento date, stock numeric(14,3) NOT NULL DEFAULT 0 CHECK(stock >= 0),
 precio_centavos bigint NOT NULL DEFAULT 0 CHECK(precio_centavos >= 0),
 activo boolean NOT NULL DEFAULT true
);
--> statement-breakpoint
CREATE TABLE movimientos_insumos (
 id uuid PRIMARY KEY, insumo_id uuid NOT NULL REFERENCES insumos(id),
 productor_id uuid REFERENCES productores(id), cantidad numeric(14,3) NOT NULL CHECK(cantidad <> 0),
 motivo varchar(500) NOT NULL, usuario_id varchar(180) NOT NULL,
 creado_en timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX movimientos_insumos_productor ON movimientos_insumos(productor_id);
--> statement-breakpoint
CREATE INDEX auditoria_fecha ON auditoria(creado_en DESC, id DESC);
--> statement-breakpoint
CREATE INDEX recepciones_productor ON recepciones(productor_id);
--> statement-breakpoint
CREATE INDEX fincas_productor ON fincas(productor_id);
--> statement-breakpoint
CREATE INDEX documentos_recepcion ON documentos(recepcion_id);
--> statement-breakpoint
CREATE TABLE importaciones (hash varchar(64) PRIMARY KEY, usuario_id varchar(180) NOT NULL, entidad varchar(40) NOT NULL, filas integer NOT NULL CHECK(filas > 0), creado_en timestamptz NOT NULL DEFAULT now());
--> statement-breakpoint
CREATE TABLE liquidaciones (
 id uuid PRIMARY KEY, productor_id uuid NOT NULL REFERENCES productores(id),
 estado varchar(20) NOT NULL DEFAULT 'borrador' CHECK(estado IN ('borrador','emitida','anulada')),
 kilos bigint NOT NULL CHECK(kilos>0), precio_centavos bigint NOT NULL CHECK(precio_centavos>0),
 bonificacion_centavos bigint NOT NULL CHECK(bonificacion_centavos>=0), descuento_centavos bigint NOT NULL CHECK(descuento_centavos>=0),
 total_centavos bigint NOT NULL, detalle varchar(2000) NOT NULL,
 usuario_id varchar(180) NOT NULL, creado_en timestamptz NOT NULL DEFAULT now(),
 confirmado_en timestamptz, motivo_anulacion varchar(1000)
);
--> statement-breakpoint
CREATE TABLE liquidacion_recepciones (
 liquidacion_id uuid NOT NULL REFERENCES liquidaciones(id), recepcion_id uuid NOT NULL REFERENCES recepciones(id),
 activa boolean NOT NULL DEFAULT true, PRIMARY KEY(liquidacion_id,recepcion_id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX recepcion_liquidacion_activa ON liquidacion_recepciones(recepcion_id) WHERE activa;
--> statement-breakpoint
CREATE INDEX liquidaciones_productor ON liquidaciones(productor_id);
--> statement-breakpoint
CREATE TABLE limites_api (usuario_id varchar(180) PRIMARY KEY, ventana timestamptz NOT NULL, solicitudes integer NOT NULL);
--> statement-breakpoint
ALTER TABLE usuarios ALTER COLUMN activo SET DEFAULT false;
--> statement-breakpoint
CREATE UNIQUE INDEX productores_cuit_normalizado ON productores ((replace(cuit,'-','')));
--> statement-breakpoint
CREATE UNIQUE INDEX recepciones_identidad ON recepciones(productor_id,numero_vale,fecha_hora);
--> statement-breakpoint
ALTER TABLE recepciones ADD CONSTRAINT recepcion_pesos_validos CHECK(peso_bruto>tara AND tara>=0 AND peso_neto=peso_bruto-tara) NOT VALID;
--> statement-breakpoint
ALTER TABLE liquidaciones ADD CONSTRAINT liquidacion_total_representable CHECK(total_centavos BETWEEN -9007199254740991 AND 9007199254740991);
