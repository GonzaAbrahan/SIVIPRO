ALTER TABLE cuenta_corriente_movimientos
 ADD COLUMN IF NOT EXISTS fecha_vencimiento date,
 ADD COLUMN IF NOT EXISTS comprobante_tipo varchar(40),
 ADD COLUMN IF NOT EXISTS comprobante_numero varchar(80),
 ADD COLUMN IF NOT EXISTS medio_pago varchar(40),
 ADD COLUMN IF NOT EXISTS banco varchar(120),
 ADD COLUMN IF NOT EXISTS numero_operacion varchar(120),
 ADD COLUMN IF NOT EXISTS cosecha integer,
 ADD COLUMN IF NOT EXISTS moneda varchar(3) NOT NULL DEFAULT 'ARS',
 ADD COLUMN IF NOT EXISTS observaciones text,
 ADD COLUMN IF NOT EXISTS conciliado boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE liquidaciones
 ADD COLUMN IF NOT EXISTS numero_comprobante varchar(60),
 ADD COLUMN IF NOT EXISTS fecha_emision date NOT NULL DEFAULT CURRENT_DATE,
 ADD COLUMN IF NOT EXISTS fecha_vencimiento date,
 ADD COLUMN IF NOT EXISTS periodo varchar(6),
 ADD COLUMN IF NOT EXISTS cosecha integer,
 ADD COLUMN IF NOT EXISTS producto varchar(180),
 ADD COLUMN IF NOT EXISTS variedad varchar(120),
 ADD COLUMN IF NOT EXISTS importe_bruto_centavos bigint NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS iva_alicuota numeric(6,2) NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS iva_centavos bigint NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS retencion_iva_centavos bigint NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS retencion_ganancias_centavos bigint NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS retencion_ingresos_brutos_centavos bigint NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS otras_deducciones_centavos bigint NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS condicion_pago varchar(120),
 ADD COLUMN IF NOT EXISTS moneda varchar(3) NOT NULL DEFAULT 'ARS',
 ADD COLUMN IF NOT EXISTS observaciones text,
 ADD COLUMN IF NOT EXISTS lugar_emision varchar(120) DEFAULT 'Junin, Mendoza';
--> statement-breakpoint
UPDATE liquidaciones
 SET importe_bruto_centavos=kilos*precio_centavos,
     numero_comprobante=COALESCE(numero_comprobante,'SIVIPRO-'||upper(left(id::text,8))),
     periodo=COALESCE(periodo,to_char(creado_en,'YYYYMM'))
 WHERE importe_bruto_centavos=0 OR numero_comprobante IS NULL OR periodo IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS liquidaciones_numero_comprobante_unique
 ON liquidaciones(numero_comprobante) WHERE numero_comprobante IS NOT NULL;
