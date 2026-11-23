import { bigint,date,primaryKey, boolean,decimal,integer,jsonb,pgEnum,pgTable,text,timestamp,uuid,varchar } from "drizzle-orm/pg-core";
export const estado=pgEnum("estado_registro",["activo","inactivo"]);
export const productores=pgTable("productores",{id:uuid("id").defaultRandom().primaryKey(),numeroSocio:varchar("numero_socio",{length:30}),nombre:varchar("nombre",{length:180}).notNull(),cuit:varchar("cuit",{length:13}).unique(),inv:varchar("inv",{length:40}),telefono:varchar("telefono",{length:50}),whatsappOptIn:boolean("whatsapp_opt_in").default(false).notNull(),whatsappOptInAt:timestamp("whatsapp_opt_in_at",{withTimezone:true}),email:varchar("email",{length:180}),domicilio:text("domicilio"),estado:estado("estado").default("activo").notNull(),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull(),actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull()});
export const fincas=pgTable("fincas",{id:uuid("id").defaultRandom().primaryKey(),productorId:uuid("productor_id").references(()=>productores.id).notNull(),codigo:varchar("codigo",{length:40}).notNull().unique(),nombre:varchar("nombre",{length:180}).notNull(),domicilio:text("domicilio"),distrito:varchar("distrito",{length:100}),departamento:varchar("departamento",{length:100}),provincia:varchar("provincia",{length:100}),superficieTotal:decimal("superficie_total",{precision:10,scale:2}),superficieVid:decimal("superficie_vid",{precision:10,scale:2}),superficieFrutales:decimal("superficie_frutales",{precision:10,scale:2}),latitud:decimal("latitud",{precision:10,scale:7}),longitud:decimal("longitud",{precision:10,scale:7}),riego:varchar("riego",{length:80}),estado:estado("estado").default("activo").notNull()});
export const vinedos=pgTable("vinedos",{
 id:uuid("id").defaultRandom().primaryKey(), productorId:uuid("productor_id").references(()=>productores.id), codigo:varchar("codigo",{length:40}).notNull().unique(), empresa:varchar("empresa",{length:180}), titularVinedo:varchar("titular_vinedo",{length:250}).notNull(), titularPago:varchar("titular_pago",{length:250}), domicilio:text("domicilio"), localidad:varchar("localidad",{length:120}), superficieTotal:decimal("superficie_total",{precision:12,scale:4}).notNull(), superficieCultivada:decimal("superficie_cultivada",{precision:12,scale:4}).notNull(), activo:boolean("activo").default(true).notNull(), fondoSolidario:boolean("fondo_solidario").default(false).notNull(), creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull(), actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull()
});
export const vinedoVariedades=pgTable("vinedo_variedades",{
 vinedoId:uuid("vinedo_id").references(()=>vinedos.id,{onDelete:"cascade"}).notNull(), codigo:varchar("codigo",{length:30}).notNull(), nombre:varchar("nombre",{length:150}).notNull(), hectareasEspalderoAlto:decimal("hectareas_espaldero_alto",{precision:12,scale:4}).default("0").notNull(), hectareasEspalderoBajo:decimal("hectareas_espaldero_bajo",{precision:12,scale:4}).default("0").notNull(), hectareasParral:decimal("hectareas_parral",{precision:12,scale:4}).default("0").notNull(), actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull()
},t=>[primaryKey({columns:[t.vinedoId,t.codigo]})]);
export const recepciones=pgTable("recepciones",{id:uuid("id").defaultRandom().primaryKey(),productorId:uuid("productor_id").references(()=>productores.id).notNull(),fincaId:uuid("finca_id").references(()=>fincas.id),oblea:varchar("oblea",{length:50}),numeroVale:varchar("numero_vale",{length:50}).notNull(),fechaHora:timestamp("fecha_hora",{withTimezone:true}).notNull(),variedad:varchar("variedad",{length:100}).notNull(),codigoVariedad:varchar("codigo_variedad",{length:30}),organica:boolean("organica").default(false),pesoBruto:integer("peso_bruto").notNull(),tara:integer("tara").notNull(),pesoNeto:integer("peso_neto").notNull(),tenorAzucar:decimal("tenor_azucar",{precision:8,scale:2}),patente:varchar("patente",{length:20}),modeloVehiculo:varchar("modelo_vehiculo",{length:60}),conductor:varchar("conductor",{length:180}),conductorCuil:varchar("conductor_cuil",{length:13}),tipoCosecha:varchar("tipo_cosecha",{length:50}),modalidad:varchar("modalidad",{length:50}),observaciones:text("observaciones"),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull()});
export const documentos=pgTable("documentos",{id:uuid("id").defaultRandom().primaryKey(),recepcionId:uuid("recepcion_id").references(()=>recepciones.id),nombre:text("nombre").notNull(),url:text("url").notNull(),tipoMime:varchar("tipo_mime",{length:100}),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull()});
export const auditoria=pgTable("auditoria",{id:uuid("id").defaultRandom().primaryKey(),usuarioId:varchar("usuario_id",{length:180}),entidad:varchar("entidad",{length:80}).notNull(),entidadId:uuid("entidad_id").notNull(),accion:varchar("accion",{length:40}).notNull(),antes:jsonb("antes"),despues:jsonb("despues"),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull()});
export const estadoPedido=pgEnum("estado_pedido",["borrador","pendiente_pago","pagado","preparando","enviado","entregado","cancelado"]);
export const tipoMovimientoStock=pgEnum("tipo_movimiento_stock",["entrada","salida","ajuste","reserva","liberacion"]);
export const productos=pgTable("productos",{ id:uuid("id").defaultRandom().primaryKey(), sku:varchar("sku",{length:50}).notNull().unique(), slug:varchar("slug",{length:180}).notNull().unique(), marca:varchar("marca",{length:120}).notNull(), nombre:varchar("nombre",{length:180}).notNull(), descripcion:text("descripcion"), categoria:varchar("categoria",{length:80}).notNull(), presentacion:varchar("presentacion",{length:120}).notNull(), precioCentavos:integer("precio_centavos"), stock:integer("stock").default(0).notNull(), stockMinimo:integer("stock_minimo").default(0).notNull(), imagenUrl:text("imagen_url"), origenUrl:text("origen_url"), disponibilidadExterna:varchar("disponibilidad_externa",{length:30}), sincronizadoEn:timestamp("sincronizado_en",{withTimezone:true}), publicado:boolean("publicado").default(false).notNull(), destacado:boolean("destacado").default(false).notNull(), creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull(), actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull() });
export const pedidos=pgTable("pedidos",{ id:uuid("id").defaultRandom().primaryKey(), numero:varchar("numero",{length:30}).notNull().unique(), estado:estadoPedido("estado").default("borrador").notNull(), clienteNombre:varchar("cliente_nombre",{length:180}).notNull(), clienteEmail:varchar("cliente_email",{length:180}).notNull(), clienteTelefono:varchar("cliente_telefono",{length:50}).notNull(), localidad:varchar("localidad",{length:120}).notNull(), domicilio:text("domicilio"), observaciones:text("observaciones"), subtotalCentavos:integer("subtotal_centavos").default(0).notNull(), envioCentavos:integer("envio_centavos").default(0).notNull(), totalCentavos:integer("total_centavos").default(0).notNull(), mercadoPagoId:varchar("mercado_pago_id",{length:180}), pagoEstado:varchar("pago_estado",{length:50}).default("no_iniciado").notNull(), creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull(), actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull() });
export const pedidoItems=pgTable("pedido_items",{ id:uuid("id").defaultRandom().primaryKey(), pedidoId:uuid("pedido_id").references(()=>pedidos.id).notNull(), productoId:uuid("producto_id").references(()=>productos.id).notNull(), sku:varchar("sku",{length:50}).notNull(), nombre:varchar("nombre",{length:180}).notNull(), cantidad:integer("cantidad").notNull(), precioUnitarioCentavos:integer("precio_unitario_centavos").notNull(), subtotalCentavos:integer("subtotal_centavos").notNull() });
export const movimientosStock=pgTable("movimientos_stock_tienda",{ id:uuid("id").defaultRandom().primaryKey(), productoId:uuid("producto_id").references(()=>productos.id).notNull(), tipo:tipoMovimientoStock("tipo").notNull(), cantidad:integer("cantidad").notNull(), stockAnterior:integer("stock_anterior").notNull(), stockPosterior:integer("stock_posterior").notNull(), referencia:varchar("referencia",{length:180}), usuarioId:varchar("usuario_id",{length:180}), creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull() });
export const rolUsuario=pgEnum("rol_usuario",["administrador","bascula","tecnico","tesoreria","consejo","socio"]);
export const usuarios=pgTable("usuarios",{ id:uuid("id").defaultRandom().primaryKey(), proveedorId:varchar("proveedor_id",{length:180}).notNull().unique(), productorId:uuid("productor_id").references(()=>productores.id), email:varchar("email",{length:180}).notNull().unique(), nombre:varchar("nombre",{length:180}).notNull(), rol:rolUsuario("rol").default("socio").notNull(), activo:boolean("activo").default(false).notNull(), ultimoAcceso:timestamp("ultimo_acceso",{withTimezone:true}), creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull(), actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull() }); // Operational modules. Checks and partial indexes are maintained in 0006_operaciones.sql.
export const insumos=pgTable("insumos",{ id:uuid("id").defaultRandom().primaryKey(),codigo:varchar("codigo",{length:60}).notNull().unique(), nombre:varchar("nombre",{length:180}).notNull(),unidad:varchar("unidad",{length:30}).notNull(),lote:varchar("lote",{length:80}).notNull(), vencimiento:date("vencimiento"),stock:decimal("stock",{precision:14,scale:3}).default("0").notNull(), precioCentavos:bigint("precio_centavos",{mode:"number"}).default(0).notNull(),activo:boolean("activo").default(true).notNull() });
export const movimientosInsumos=pgTable("movimientos_insumos",{ id:uuid("id").primaryKey(),insumoId:uuid("insumo_id").references(()=>insumos.id).notNull(),productorId:uuid("productor_id").references(()=>productores.id), cantidad:decimal("cantidad",{precision:14,scale:3}).notNull(),motivo:varchar("motivo",{length:500}).notNull(),usuarioId:varchar("usuario_id",{length:180}).notNull(),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull() });
export const importaciones=pgTable("importaciones",{hash:varchar("hash",{length:64}).primaryKey(),usuarioId:varchar("usuario_id",{length:180}).notNull(),entidad:varchar("entidad",{length:40}).notNull(),filas:integer("filas").notNull(),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull()});
export const liquidaciones=pgTable("liquidaciones",{ id:uuid("id").primaryKey(),productorId:uuid("productor_id").references(()=>productores.id).notNull(),estado:varchar("estado",{length:20}).default("borrador").notNull(), kilos:bigint("kilos",{mode:"number"}).notNull(),precioCentavos:bigint("precio_centavos",{mode:"number"}).notNull(),bonificacionCentavos:bigint("bonificacion_centavos",{mode:"number"}).notNull(),descuentoCentavos:bigint("descuento_centavos",{mode:"number"}).notNull(),totalCentavos:bigint("total_centavos",{mode:"number"}).notNull(), detalle:varchar("detalle",{length:2000}).notNull(),usuarioId:varchar("usuario_id",{length:180}).notNull(),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull(),confirmadoEn:timestamp("confirmado_en",{withTimezone:true}),motivoAnulacion:varchar("motivo_anulacion",{length:1000}) });
export const liquidacionRecepciones=pgTable("liquidacion_recepciones",{liquidacionId:uuid("liquidacion_id").references(()=>liquidaciones.id).notNull(),recepcionId:uuid("recepcion_id").references(()=>recepciones.id).notNull(),activa:boolean("activa").default(true).notNull()},t=>[primaryKey({columns:[t.liquidacionId,t.recepcionId]})]);
export const limitesApi=pgTable("limites_api",{usuarioId:varchar("usuario_id",{length:180}).primaryKey(),ventana:timestamp("ventana",{withTimezone:true}).notNull(),solicitudes:integer("solicitudes").notNull()});

export const estadoConformidadVale=pgEnum("estado_conformidad_vale",["pendiente","conforme","observado"]);
export const liquidacionesSia=pgTable("liquidaciones_sia",{
 id:uuid("id").defaultRandom().primaryKey(),
 secuencial:varchar("secuencial",{length:30}).notNull().unique(),
 productorId:uuid("productor_id").references(()=>productores.id),
 maestro:varchar("maestro",{length:30}).notNull(),
 detalle:varchar("detalle",{length:250}).notNull(),
 tipo:varchar("tipo",{length:10}).notNull(),
 boca:varchar("boca",{length:10}).notNull(),
 numero:varchar("numero",{length:30}).notNull(),
 periodo:varchar("periodo",{length:6}).notNull(),
 cuota:varchar("cuota",{length:20}).notNull(),
 totalCentavos:bigint("total_centavos",{mode:"number"}).notNull(),
 ivaCentavos:bigint("iva_centavos",{mode:"number"}).notNull(),
 netoCentavos:bigint("neto_centavos",{mode:"number"}).notNull(),
 descuentosCentavos:bigint("descuentos_centavos",{mode:"number"}).notNull(),
 retencionIvaCentavos:bigint("retencion_iva_centavos",{mode:"number"}).notNull(),
 gananciasBienesCentavos:bigint("ganancias_bienes_centavos",{mode:"number"}).notNull(),
 ingresosBrutosCentavos:bigint("ingresos_brutos_centavos",{mode:"number"}).notNull(),
 otrosDescuentosCentavos:bigint("otros_descuentos_centavos",{mode:"number"}).notNull(),
 estadoConformidad:estadoConformidadVale("estado_conformidad").default("pendiente").notNull(),
 observacion:text("observacion"),
 revisadoPor:varchar("revisado_por",{length:180}),
 revisadoEn:timestamp("revisado_en",{withTimezone:true}),
 actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull()
});

export const preciosVino=pgTable("precios_vino",{
 clave:varchar("clave",{length:64}).primaryKey(),
 sucursal:varchar("sucursal",{length:20}).notNull(),
 cosecha:integer("cosecha").notNull(),
 zona:varchar("zona",{length:30}).notNull(),
 categoriaCodigo:varchar("categoria_codigo",{length:30}).notNull(),
 categoriaDetalle:varchar("categoria_detalle",{length:180}).notNull(),
 liquidacion:date("liquidacion").notNull(),
 articuloCodigo:varchar("articulo_codigo",{length:40}).notNull(),
 codigoExtendido:varchar("codigo_extendido",{length:40}),
 articuloDetalle:varchar("articulo_detalle",{length:180}).notNull(),
 precio:decimal("precio",{precision:14,scale:5}).notNull(),
 porcentaje:decimal("porcentaje",{precision:10,scale:4}).notNull(),
 mes:integer("mes").notNull(),
 anio:integer("anio").notNull(),
 publicado:boolean("publicado").default(true).notNull(),
 actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull()
});

export const valesSia=pgTable("vales_sia",{
 numeroVale:varchar("numero_vale",{length:50}).primaryKey(),
 fecha:date("fecha").notNull(),
 obleaInv:varchar("oblea_inv",{length:50}).notNull(),
 estado:varchar("estado",{length:20}).notNull(),
 titularCodigo:varchar("titular_codigo",{length:30}).notNull(),
 razonSocial:varchar("razon_social",{length:250}).notNull(),
 productorCuit:varchar("productor_cuit",{length:13}),
 productorInv:varchar("productor_inv",{length:40}),
 tipoCosecha:varchar("tipo_cosecha",{length:30}).notNull(),
 modoPesada:varchar("modo_pesada",{length:30}).notNull(),
 renspa:varchar("renspa",{length:80}),
 actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull()
});

export const valesSiaDocumentos=pgTable("vales_sia_documentos",{
 id:uuid("id").defaultRandom().primaryKey(),
 numeroVale:varchar("numero_vale",{length:50}).references(()=>valesSia.numeroVale,{onDelete:"cascade"}).notNull().unique(),
 obleaInv:varchar("oblea_inv",{length:50}).notNull(),
 productorCuit:varchar("productor_cuit",{length:13}).notNull(),
 nombre:text("nombre").notNull(),
 blobPath:text("blob_path").notNull().unique(),
 sha256:varchar("sha256",{length:64}).notNull().unique(),
 tipoMime:varchar("tipo_mime",{length:100}).default("application/pdf").notNull(),
 estadoConformidad:estadoConformidadVale("estado_conformidad").default("pendiente").notNull(),
 observacion:text("observacion"),
 revisadoPor:varchar("revisado_por",{length:180}),
 revisadoEn:timestamp("revisado_en",{withTimezone:true}),
 creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull(),
 actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull()
});


export const movimientosCuentaCorriente=pgTable("cuenta_corriente_movimientos",{
 id:uuid("id").defaultRandom().primaryKey(),
 productorId:uuid("productor_id").references(()=>productores.id).notNull(),
 fecha:date("fecha").notNull(),
 tipo:varchar("tipo",{length:30}).notNull(),
 naturaleza:varchar("naturaleza",{length:10}).notNull(),
 concepto:varchar("concepto",{length:300}).notNull(),
 referencia:varchar("referencia",{length:100}),
 importeCentavos:bigint("importe_centavos",{mode:"number"}).notNull(),
 usuarioId:varchar("usuario_id",{length:180}).notNull(),
 creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull()
});

export const whatsappLiquidaciones=pgTable("whatsapp_liquidaciones",{id:uuid("id").defaultRandom().primaryKey(),tipoLiquidacion:varchar("tipo_liquidacion",{length:20}).notNull(),liquidacionId:uuid("liquidacion_id").notNull(),productorId:uuid("productor_id").references(()=>productores.id).notNull(),telefono:varchar("telefono",{length:30}).notNull(),periodo:varchar("periodo",{length:6}).notNull(),importeCentavos:bigint("importe_centavos",{mode:"number"}).notNull(),estado:varchar("estado",{length:20}).default("pendiente").notNull(),metaMessageId:varchar("meta_message_id",{length:180}),error:text("error"),solicitadoPor:varchar("solicitado_por",{length:180}).notNull(),creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull(),actualizadoEn:timestamp("actualizado_en",{withTimezone:true}).defaultNow().notNull()});


export const liquidacionesDocumentos=pgTable("liquidaciones_documentos",{
 id:uuid("id").defaultRandom().primaryKey(),
 productorId:uuid("productor_id").references(()=>productores.id).notNull(),
 tipoComprobante:varchar("tipo_comprobante",{length:2}).notNull(),
 boca:varchar("boca",{length:10}).notNull(),
 numero:varchar("numero",{length:30}).notNull(),
 periodo:varchar("periodo",{length:6}).notNull(),
 fechaEmision:date("fecha_emision").notNull(),
 totalCentavos:bigint("total_centavos",{mode:"number"}).notNull(),
 blobPath:text("blob_path").notNull(),
 sha256:varchar("sha256",{length:64}).notNull(),
 nombreArchivo:text("nombre_archivo").notNull(),
 paginaOriginal:integer("pagina_original").notNull(),
 paginaDuplicado:integer("pagina_duplicado").notNull(),
 tamanoBytes:bigint("tamano_bytes",{mode:"number"}).notNull(),
 usuarioId:varchar("usuario_id",{length:180}).notNull(),
 creadoEn:timestamp("creado_en",{withTimezone:true}).defaultNow().notNull()
});
