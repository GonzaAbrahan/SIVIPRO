# SIVIPRO: desarrollo y revisión de seguridad

Fecha: 15 de septiembre de 2026. Base revisada: `ae4722958f0f42c7b9a39b28619229ebba0551a0` de GonzaAbrahan/SIVIPRO.

## Estado de entrega

Cambios preparados para revisión, con compilación y pruebas aisladas. **No constituyen una certificación de seguridad ni una validación de producción.** No se aplicaron migraciones a la base real, no se modificaron claves externas y no se sustituyó el sitio publicado. Se conserva la página institucional, sus imágenes y estilos.

## Funciones implementadas

- Insumos: alta por código de lote, unidad, vencimiento y precio; entradas y retiros con motivo, productor opcional y auditoría. Control atómico de stock, rechazo de saldo negativo y de retiros vencidos. Los movimientos internos no se imputan automáticamente a una liquidación.
- Liquidaciones internas: borrador calculado en servidor a partir de recepciones seleccionadas, precio y ajustes explícitos de Tesorería. Emisión, anulación por administrador con motivo, conservación del historial y restricción contra liquidar dos veces una recepción. Los socios ven únicamente sus liquidaciones emitidas.
- Importación: CSV UTF-8 con encabezados descargables para productores, fincas y recepciones, vista previa, hasta 500 filas por lote, validación de relaciones y duplicados y confirmación con transacción. No es todavía un adaptador específico de SIA Coop: la exportación de origen debe mapearse a las plantillas. No importa documentos adjuntos, saldos históricos ni inventario histórico.
- Auditoría: listado real con paginación para administrador y consejo.
- Administración: alta sin privilegios, habilitación explícita, asignación de rol y productor en una sola confirmación. La desactivación o degradación de un administrador exige intervención del responsable fuera de esta pantalla para evitar bloqueos accidentales.
- Formularios anteriores: tratamiento de fallas de conexión, restricciones de tamaño y hora de recepción explícita de Mendoza.

## Hallazgos corregidos

| Hallazgo | Tratamiento |
|---|---|
| Primer visitante registrado se convertía en administrador | Solo un identificador Clerk definido en el entorno puede iniciar administración; los demás quedan inactivos |
| Correo presente se consideraba verificado | Comprobación del estado de verificación del correo principal |
| Persistían pantallas de operación sin rol validado | Bloqueo de la interfaz hasta verificar cuenta y rol; control de servidor conservado |
| Errores de proveedores podían incluir consultas o datos en logs | Errores genéricos con referencia, sin imprimir excepciones completas |
| Escritura y auditoría separadas | Operaciones de productores, usuarios, fincas, recepciones y documentos agrupadas en transacciones; módulos nuevos usan transacciones o una única sentencia |
| Carga admitía 10 MB a través de función limitada | Hasta 3 MB por comprobante, cuerpo limitado incluso sin Content-Length, verificación de firma básica y formato |
| Descarga inline y nombre sin saneamiento completo | Descarga como adjunto, nombre saneado, no-store y autorización de propietario |
| Operaciones sin controles comunes de origen | Rechazo de mutaciones sin origen o desde otro origen |
| Sin cuota distribuida por usuario | Límite persistente de 120 solicitudes autenticadas por minuto |
| Compilación de una vista previa ejecutaba migraciones | Migraciones separadas del build; control previo de configuración para producción |
| Sin lockfile de dependencias | package-lock.json para instalaciones reproducibles |
| Duplicados por formato CUIT o misma recepción | Índices únicos y control de pesos para nuevas operaciones |

La comprobación de firma de un archivo no equivale a análisis antimalware. El historial de auditoría no es inmutable frente a quien disponga de credenciales administrativas de base de datos.

## Claves y dependencias

- El código actual y los parches devueltos de los 104 commits de la rama principal se revisaron buscando patrones de claves Clerk secretas, tokens GitHub y Blob, claves privadas y conexiones PostgreSQL con contraseña. No hubo coincidencias. No es un escaneo exhaustivo de todos los blobs, ramas borradas, secretos arbitrarios ni servicios externos.
- `DATABASE_URL`, `CLERK_SECRET_KEY`, `BLOB_READ_WRITE_TOKEN` y el identificador de bootstrap permanecen en el servidor. `.env.example` contiene nombres sin valores. `.env.*` se excluye de Git.
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` es pública por diseño; no concede acceso administrativo a los datos.
- `npm audit --omit=dev`: cero vulnerabilidades reportadas en la ejecución de revisión. El inventario completo reportó cuatro hallazgos moderados de herramientas de desarrollo asociados a esbuild/drizzle-kit. No se aplicó la degradación incompatible sugerida automáticamente.
- No se pudieron inspeccionar los valores, permisos, vigencia o rotación de las credenciales en Vercel, Clerk, Neon y Blob mediante las capacidades disponibles. No se declara que estén rotadas o verificadas.

## Verificación realizada

- `npm test`: ocho pruebas de política de identidad, origen, archivos y CSV.
- `npm run test:db`: doce pruebas sobre PostgreSQL aislado (PGlite), aplicando las migraciones por sus separadores. Incluyen stock negativo, reintentos, vencimiento, propiedad de recepciones, importe calculado, doble liquidación, estados, anulación, cuota y reversión cuando falla auditoría.
- `npm run build`: compilación de producción y revisión de TypeScript.
- No se ejecutó una prueba de navegador con cuentas reales de cada rol, una restauración de backup, pruebas de carga ni un pentest externo. No se escribieron datos de prueba en producción.

## Requisitos antes de activar producción

1. Tener backup y comprobar restauración en un entorno separado; identificar y corregir duplicados existentes sin eliminarlos automáticamente.
2. Configurar base de prueba independiente de producción, Clerk y Blob privado. La configuración de vista previa nunca debe apuntar por accidente a la base real.
3. Aplicar `npm run db:migrate` con la conexión del entorno objetivo. La nueva migración es `0006_operaciones.sql`; no se ejecuta desde un build. Verificar los índices y las tablas nuevas. `db:generate` no debe aplicarse sin revisar SQL: el historial anterior no incluye snapshots completos y las restricciones SQL manuales deben conservarse.
4. Configurar claves de producción de Clerk y permisos mínimos para base/Blob. Si no existe administrador, definir `BOOTSTRAP_ADMIN_USER_ID` con el ID exacto autorizado; quitarlo tras el primer acceso. No compartir claves por chat.
5. Habilitar MFA del administrador y revisar usuarios existentes, permisos y vínculo socio-productor; una cuenta creada con el comportamiento antiguo debe revisarse expresamente.
6. Ejecutar acceso, creación, edición, subida/descarga y aislamiento con al menos dos productores y cada rol de empleado. Verificar que cuentas deshabilitadas y socios ajenos reciben rechazo también al llamar directamente a las API.
7. Validar con Tesorería los importes y conceptos: no se implementan fórmulas fiscales automáticas, emisión fiscal, conciliación bancaria ni automatización de retenciones. El módulo es una liquidación interna con ajustes explícitos.
8. Probar exportación SIA Coop, equivalencias de campos, saldos y conciliación de conteos/totales en la base de prueba; luego acordar el corte de carga real.
9. Revisar configuración de dominios, alertas, backups, retención de documentos y permisos de Vercel/Neon/Clerk. La tienda pública existente queda fuera de la validación funcional de los nuevos módulos administrativos.

No es correcto afirmar todavía que «solo falta migrar los datos»: resta la activación y validación real del entorno, y el mapeo de los datos del sistema de origen.

## Continuación del 16 de septiembre

Se reemplazó el migrador HTTP que ejecutaba sentencias y registraba el historial por separado. Cada migración ahora se ejecuta junto a su registro en una transacción, y las migraciones anteriores confirmadas no se repiten ante un fallo posterior. La incorporación idempotente de un valor de enum se confirma antes de utilizarlo, como exige PostgreSQL; si falla el resto, ese valor agregado puede permanecer y se reutiliza al reintentar. El script carga `.env.local` sin imprimir sus valores. No ejecutar operadores de migración en paralelo.

Se agregaron nueve pruebas de permisos y acceso a documentos ejecutando las funciones reales con proveedores simulados, y dos pruebas de instalación/rollback usando PostgreSQL aislado. Total: 19 pruebas con `npm test` y 12 con `npm run test:db`. Esto no sustituye pruebas con cuentas reales de Clerk.

El control previo de producción también exige que el historial de migraciones alcance la versión esperada, no solo que existan algunas tablas.

La vista previa anterior compiló en Vercel. La comprobación remota inicial devolvió HTTP 500; al retomar, esos logs ya no estaban disponibles y las consultas posteriores quedaron en la redirección de protección de Vercel. No se determinó aún la causa. La revisión automática bloqueó la navegación mediante enlace temporal de acceso a la vista previa; no se eludió el bloqueo y la validación de navegador queda pendiente de aprobación para ese mecanismo.
