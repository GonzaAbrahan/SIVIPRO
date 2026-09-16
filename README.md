# SIVIPRO

Sistema administrativo vitivinícola y portal privado de productores. Web institucional conservada.

## Desarrollo

Instalar con `npm ci`, configurar las variables de `.env.example` fuera del repositorio y ejecutar `npm run dev`.

## Validación

- `npm test`
- `npm run test:db` (base PostgreSQL aislada, sin datos reales)
- `npm run build`

## Base de datos y producción

Aplicar explícitamente `npm run db:migrate` en la base del entorno correcto. Los builds no modifican la estructura de datos. Vercel verifica configuración mínima antes de compilar producción.

Ver [auditoría y requisitos de entrega](docs/AUDITORIA-Y-ENTREGA.md) para el alcance real, pruebas y pendientes de activación. No usar una base de producción para pruebas.
