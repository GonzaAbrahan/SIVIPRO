import { bigint,date,primaryKey, boolean,decimal,integer,jsonb,pgEnum,pgTable,text,timestamp,uuid,varchar } from "drizzle-orm/pg-core";
export const estado=pgEnum("estado_registro",["activo","inactivo"]);
export const productores=pgTable("productores",{id:uuid("id").defaultRandom().primaryKey(),numeroSocio:varchar("numero_socio",{length:30}),nombre:varchar("nombre",{length:180}).notNull(),cuit:varchar("cuit",{length:13}).notNull().unique(),inv:varchar("inv",{length:40}),telefono:varchar("telefono",{length:50}),email:varchar("email",{length:180}),domicilio:text("domicilio"),estado:estado("estado").default("activo").notNull(),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull(),actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull()});
export const fincas=pgTable("fincas",{id:uuid("id").defaultRandom().primaryKey(),productorId:uuid("productor_id").references(()=>productores.id).notNull(),codigo:varchar("codigo",{length:40}).notNull().unique(),nombre:varchar("nombre",{length:180}).notNull(),domicilio:text("domicilio"),distrito:varchar("distrito",{length:100}),departamento:varchar("departamento",{length:100}),provincia:varchar("provincia",{length:100}),superficieTotal:decimal("superficie_total",{precision:10,scale:2}),superficieVid:decimal("superficie_vid",{precision:10,scale:2}),superficieFrutales:decimal("superficie_frutales",{precision:10,scale:2}),latitud:decimal("latitud",{precision:10,scale:7}),longitud:decimal("longitud",{precision:10,scale:7}),riego:varchar("riego",{length:80}),estado:estado("estado").default("activo").notNull()});
export const recepciones=pgTable("recepciones",{id:uuid("id").defaultRandom().primaryKey(),productorId:uuid("productor_id").references(()=>productores.id).notNull(),fincaId:uuid("finca_id").references(()=>fincas.id),oblea:varchar("oblea",{length:50}),numeroVale:varchar("numero_vale",{length:50}).notNull(),fechaHora:timestamp("fecha_hora",{withTimezone:true}).notNull(),variedad:varchar("variedad",{length:100}).notNull(),codigoVariedad:varchar("codigo_variedad",{length:30}),organica:boolean("organica").default(false),pesoBruto:integer("peso_bruto").notNull(),tara:integer("tara").notNull(),pesoNeto:integer("peso_neto").notNull(),tenorAzucar:decimal("tenor_azucar",{precision:8,scale:2}),patente:varchar("patente",{length:20}),modeloVehiculo:varchar("modelo_vehiculo",{length:60}),conductor:varchar("conductor",{length:180}),tipoCosecha:varchar("tipo_cosecha",{length:50}),modalidad:varchar("modalidad",{length:50}),observaciones:text("observaciones"),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull()});
export const documentos=pgTable("documentos",{id:uuid("id").defaultRandom().primaryKey(),recepcionId:uuid("recepcion_id").references(()=>recepciones.id),nombre:text("nombre").notNull(),url:text("url").notNull(),tipoMime:varchar("tipo_mime",{length:100}),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull()});
export const auditoria=pgTable("auditoria",{id:uuid("id").defaultRandom().primaryKey(),usuarioId:varchar("usuario_id",{length:180}),entidad:varchar("entidad",{length:80}).notNull(),entidadId:uuid("entidad_id").notNull(),accion:varchar("accion",{length:40}).notNull(),antes:jsonb("antes"),despues:jsonb("despues"),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull()});

export const estadoPedido=pgEnum("estado_pedido",["borrador","pendiente_pago","pagado","preparando","enviado","entregado","cancelado"]);
export const tipoMovimientoStock=pgEnum("tipo_movimiento_stock",["entrada","salida","ajuste","reserva","liberacion"]);
export const productos=pgTable("productos",{
 id:uuid("id").defaultRandom().primaryKey(),
 sku:varchar("sku",{length:50}).notNull().unique(),
 slug:varchar("slug",{length:180}).notNull().unique(),
 marca:varchar("marca",{length:120}).notNull(),
 nombre:varchar("nombre",{length:180}).notNull(),
 descripcion:text("descripcion"),
 categoria:varchar("categoria",{length:80}).notNull(),
 presentacion:varchar("presentacion",{length:120}).notNull(),
 precioCentavos:integer("precio_centavos"),
 stock:integer("stock").default(0).notNull(),
 stockMinimo:integer("stock_minimo").default(0).notNull(),
 imagenUrl:text("imagen_url"),
 origenUrl:text("origen_url"),
 disponibilidadExterna:varchar("disponibilidad_externa",{length:30}),
 sincronizadoEn:timestamp("sincronizado_en",{withTimezone:true}),
 publicado:boolean("publicado").default(false).notNull(),
 destacado:boolean("destacado").default(false).notNull(),
 creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull(),
 actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull()
});
export const pedidos=pgTable("pedidos",{
 id:uuid("id").defaultRandom().primaryKey(),
 numero:varchar("numero",{length:30}).notNull().unique(),
 estado:estadoPedido("estado").default("borrador").notNull(),
 clienteNombre:varchar("cliente_nombre",{length:180}).notNull(),
 clienteEmail:varchar("cliente_email",{length:180}).notNull(),
 clienteTelefono:varchar("cliente_telefono",{length:50}).notNull(),
 localidad:varchar("localidad",{length:120}).notNull(),
 domicilio:text("domicilio"),
 observaciones:text("observaciones"),
 subtotalCentavos:integer("subtotal_centavos").default(0).notNull(),
 envioCentavos:integer("envio_centavos").default(0).notNull(),
 totalCentavos:integer("total_centavos").default(0).notNull(),
 mercadoPagoId:varchar("mercado_pago_id",{length:180}),
 pagoEstado:varchar("pago_estado",{length:50}).default("no_iniciado").notNull(),
 creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull(),
 actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull()
});
export const pedidoItems=pgTable("pedido_items",{
 id:uuid("id").defaultRandom().primaryKey(),
 pedidoId:uuid("pedido_id").references(()=>pedidos.id).notNull(),
 productoId:uuid("producto_id").references(()=>productos.id).notNull(),
 sku:varchar("sku",{length:50}).notNull(),
 nombre:varchar("nombre",{length:180}).notNull(),
 cantidad:integer("cantidad").notNull(),
 precioUnitarioCentavos:integer("precio_unitario_centavos").notNull(),
 subtotalCentavos:integer("subtotal_centavos").notNull()
});
export const movimientosStock=pgTable("movimientos_stock_tienda",{
 id:uuid("id").defaultRandom().primaryKey(),
 productoId:uuid("producto_id").references(()=>productos.id).notNull(),
 tipo:tipoMovimientoStock("tipo").notNull(),
 cantidad:integer("cantidad").notNull(),
 stockAnterior:integer("stock_anterior").notNull(),
 stockPosterior:integer("stock_posterior").notNull(),
 referencia:varchar("referencia",{length:180}),
 usuarioId:varchar("usuario_id",{length:180}),
 creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull()
});

export const rolUsuario=pgEnum("rol_usuario",["administrador","bascula","tecnico","tesoreria","consejo","socio"]);
export const usuarios=pgTable("usuarios",{
 id:uuid("id").defaultRandom().primaryKey(),
 proveedorId:varchar("proveedor_id",{length:180}).notNull().unique(),
 productorId:uuid("productor_id").references(()=>productores.id),
 email:varchar("email",{length:180}).notNull().unique(),
 nombre:varchar("nombre",{length:180}).notNull(),
 rol:rolUsuario("rol").default("socio").notNull(),
 activo:boolean("activo").default(false).notNull(),
 ultimoAcceso:timestamp("ultimo_acceso",{withTimezone:true}),
 creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull(),
 actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull()
});


// Operational modules. Checks and partial indexes are maintained in 0006_operaciones.sql.
export const insumos=pgTable("insumos",{
 id:uuid("id").defaultRandom().primaryKey(),codigo:varchar("codigo",{length:60}).notNull().unique(),
 nombre:varchar("nombre",{length:180}).notNull(),unidad:varchar("unidad",{length:30}).notNull(),lote:varchar("lote",{length:80}).notNull(),
 vencimiento:date("vencimiento"),stock:decimal("stock",{precision:14,scale:3}).default("0").notNull(),
 precioCentavos:bigint("precio_centavos",{mode:"number"}).default(0).notNull(),activo:boolean("activo").default(true).notNull()
});
export const movimientosInsumos=pgTable("movimientos_insumos",{
 id:uuid("id").primaryKey(),insumoId:uuid("insumo_id").references(()=>insumos.id).notNull(),productorId:uuid("productor_id").references(()=>productores.id),
 cantidad:decimal("cantidad",{precision:14,scale:3}).notNull(),motivo:varchar("motivo",{length:500}).notNull(),usuarioId:varchar("usuario_id",{length:180}).notNull(),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull()
});
export const importaciones=pgTable("importaciones",{hash:varchar("hash",{length:64}).primaryKey(),usuarioId:varchar("usuario_id",{length:180}).notNull(),entidad:varchar("entidad",{length:40}).notNull(),filas:integer("filas").notNull(),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull()});
export const liquidaciones=pgTable("liquidaciones",{
 id:uuid("id").primaryKey(),productorId:uuid("productor_id").references(()=>productores.id).notNull(),estado:varchar("estado",{length:20}).default("borrador").notNull(),
 kilos:bigint("kilos",{mode:"number"}).notNull(),precioCentavos:bigint("precio_centavos",{mode:"number"}).notNull(),bonificacionCentavos:bigint("bonificacion_centavos",{mode:"number"}).notNull(),descuentoCentavos:bigint("descuento_centavos",{mode:"number"}).notNull(),totalCentavos:bigint("total_centavos",{mode:"number"}).notNull(),
 detalle:varchar("detalle",{length:2000}).notNull(),usuarioId:varchar("usuario_id",{length:180}).notNull(),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull(),confirmadoEn:timestamp("confirmado_en",{withTimezone:true}),motivoAnulacion:varchar("motivo_anulacion",{length:1000})
});
export const liquidacionRecepciones=pgTable("liquidacion_recepciones",{liquidacionId:uuid("liquidacion_id").references(()=>liquidaciones.id).notNull(),recepcionId:uuid("recepcion_id").references(()=>recepciones.id).notNull(),activa:boolean("activa").default(true).notNull()},t=>[primaryKey({columns:[t.liquidacionId,t.recepcionId]})]);

export const limitesApi=pgTable("limites_api",{usuarioId:varchar("usuario_id",{length:180}).primaryKey(),ventana:timestamp("ventana",{withTimezone:true}).notNull(),solicitudes:integer("solicitudes").notNull()});
