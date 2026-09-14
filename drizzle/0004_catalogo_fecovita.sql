ALTER TABLE "productos" ADD COLUMN IF NOT EXISTS "origen_url" text;
--> statement-breakpoint
ALTER TABLE "productos" ADD COLUMN IF NOT EXISTS "disponibilidad_externa" varchar(30);
--> statement-breakpoint
ALTER TABLE "productos" ADD COLUMN IF NOT EXISTS "sincronizado_en" timestamptz;
--> statement-breakpoint
INSERT INTO "productos" ("sku","slug","marca","nombre","descripcion","categoria","presentacion","precio_centavos","stock","imagen_url","origen_url","disponibilidad_externa","sincronizado_en","publicado","destacado")
VALUES
('FEC-REF-001','magnolia-negra-reserva-malbec','Finca Magnolia','Magnolia Negra Reserva Malbec','Catálogo oficial FECOVITA consultado el 14/09/2026.','Tintos','Caja x6 · 750 ml',2808000,0,'https://tienda.fecovita.com/cdn/shop/files/FMMAGNOLIANEGRAMALBEC_2048x2048_crop_center%402x.png?v=1734440852','https://tienda.fecovita.com/collections/vinos/products/magnolia-negra-malbec','agotado','2026-09-14T00:00:00Z',false,true),
('FEC-REF-002','alta-magnolia-malbec-syrah','Alta Magnolia','Malbec · Syrah','Catálogo oficial FECOVITA consultado el 14/09/2026.','Tintos','Caja x6 · 750 ml',3588000,0,'https://tienda.fecovita.com/cdn/shop/files/FMALTAMAGNOLIA_2048x2048_crop_center%402x.png?v=1734440194','https://tienda.fecovita.com/collections/vinos/products/alta-magnolia','disponible','2026-09-14T00:00:00Z',false,false),
('FEC-REF-003','magnolia-negra-cabernet-sauvignon','Finca Magnolia','Magnolia Negra Cabernet Sauvignon','Catálogo oficial FECOVITA consultado el 14/09/2026.','Tintos','Caja x6 · 750 ml',2808000,0,'https://tienda.fecovita.com/cdn/shop/files/FMMAGNOLIANEGRACS_2048x2048_crop_center%402x.png?v=1734440842','https://tienda.fecovita.com/collections/vinos/products/magnolia-negra-cabernet-sauvignon','disponible','2026-09-14T00:00:00Z',false,false),
('FEC-REF-004','giol-naranjo-de-criolla','Giol','Naranjo de Criolla','Catálogo oficial FECOVITA consultado el 14/09/2026.','Especiales','Caja x6 · 750 ml',3780000,0,'https://tienda.fecovita.com/cdn/shop/files/renders_GIOL-11_2048x2048_crop_center%402x.jpg?v=1746571447','https://tienda.fecovita.com/collections/vinos/products/blanco-de-criolla-copia','disponible','2026-09-14T00:00:00Z',false,false)
ON CONFLICT ("sku") DO UPDATE SET
 "nombre"=EXCLUDED."nombre","marca"=EXCLUDED."marca","precio_centavos"=EXCLUDED."precio_centavos",
 "imagen_url"=EXCLUDED."imagen_url","origen_url"=EXCLUDED."origen_url",
 "disponibilidad_externa"=EXCLUDED."disponibilidad_externa","sincronizado_en"=EXCLUDED."sincronizado_en";
