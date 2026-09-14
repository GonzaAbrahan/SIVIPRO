DO $$ BEGIN
 CREATE TYPE "estado_pedido" AS ENUM ('borrador','pendiente_pago','pagado','preparando','enviado','entregado','cancelado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
DO $$ BEGIN
 CREATE TYPE "tipo_movimiento_stock" AS ENUM ('entrada','salida','ajuste','reserva','liberacion');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "productos" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),"sku" varchar(50) NOT NULL UNIQUE,"slug" varchar(180) NOT NULL UNIQUE,
 "marca" varchar(120) NOT NULL,"nombre" varchar(180) NOT NULL,"descripcion" text,"categoria" varchar(80) NOT NULL,
 "presentacion" varchar(120) NOT NULL,"precio_centavos" integer,"stock" integer DEFAULT 0 NOT NULL CHECK ("stock" >= 0),
 "stock_minimo" integer DEFAULT 0 NOT NULL CHECK ("stock_minimo" >= 0),"imagen_url" text,"publicado" boolean DEFAULT false NOT NULL,
 "destacado" boolean DEFAULT false NOT NULL,"creado_en" timestamptz DEFAULT now() NOT NULL,"actualizado_en" timestamptz DEFAULT now() NOT NULL,
 CONSTRAINT "producto_precio_valido" CHECK ("precio_centavos" IS NULL OR "precio_centavos" >= 0)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "pedidos" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),"numero" varchar(30) NOT NULL UNIQUE,"estado" estado_pedido DEFAULT 'borrador' NOT NULL,
 "cliente_nombre" varchar(180) NOT NULL,"cliente_email" varchar(180) NOT NULL,"cliente_telefono" varchar(50) NOT NULL,
 "localidad" varchar(120) NOT NULL,"domicilio" text,"observaciones" text,"subtotal_centavos" integer DEFAULT 0 NOT NULL,
 "envio_centavos" integer DEFAULT 0 NOT NULL,"total_centavos" integer DEFAULT 0 NOT NULL,"mercado_pago_id" varchar(180),
 "pago_estado" varchar(50) DEFAULT 'no_iniciado' NOT NULL,"creado_en" timestamptz DEFAULT now() NOT NULL,"actualizado_en" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "pedido_items" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),"pedido_id" uuid NOT NULL REFERENCES "pedidos"("id"),
 "producto_id" uuid NOT NULL REFERENCES "productos"("id"),"sku" varchar(50) NOT NULL,"nombre" varchar(180) NOT NULL,
 "cantidad" integer NOT NULL CHECK ("cantidad" > 0),"precio_unitario_centavos" integer NOT NULL CHECK ("precio_unitario_centavos" >= 0),
 "subtotal_centavos" integer NOT NULL CHECK ("subtotal_centavos" >= 0)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "movimientos_stock_tienda" (
 "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),"producto_id" uuid NOT NULL REFERENCES "productos"("id"),"tipo" tipo_movimiento_stock NOT NULL,
 "cantidad" integer NOT NULL CHECK ("cantidad" > 0),"stock_anterior" integer NOT NULL,"stock_posterior" integer NOT NULL CHECK ("stock_posterior" >= 0),
 "referencia" varchar(180),"usuario_id" varchar(180),"creado_en" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "productos_publicados_idx" ON "productos" ("publicado","categoria");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pedidos_estado_idx" ON "pedidos" ("estado","creado_en");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "pedido_items_pedido_idx" ON "pedido_items" ("pedido_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "movimientos_stock_producto_idx" ON "movimientos_stock_tienda" ("producto_id","creado_en");
--> statement-breakpoint
INSERT INTO "productos" ("sku","slug","marca","nombre","descripcion","categoria","presentacion","publicado") VALUES
 ('FEC-REF-001','magnolia-negra-reserva-malbec','Finca Magnolia','Magnolia Negra Reserva Malbec','Referencia del catálogo público de FECOVITA. Requiere autorización, precio, stock e imagen oficiales.','Tintos','Caja x6 · 750 ml',false),
 ('FEC-REF-002','alta-magnolia-malbec-syrah','Alta Magnolia','Malbec · Syrah','Referencia del catálogo público de FECOVITA. Requiere autorización, precio, stock e imagen oficiales.','Tintos','Caja x6 · 750 ml',false),
 ('FEC-REF-003','giol-naranjo-criolla','Giol','Naranjo de Criolla','Referencia del catálogo público de FECOVITA. Requiere autorización, precio, stock e imagen oficiales.','Especiales','Caja x6 · 750 ml',false),
 ('FEC-REF-004','seleccion-espumantes','Espacio FECOVITA','Selección de espumantes','Referencia del catálogo público de FECOVITA. Requiere autorización, precio, stock e imagen oficiales.','Espumantes','Caja mix x6',false)
ON CONFLICT ("sku") DO NOTHING;
