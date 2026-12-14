# Sistema institucional de Recursos Humanos

Etapa 1 — base del proyecto: backend NestJS, frontend React con Ant Design y PostgreSQL mediante Prisma.

## Requisitos

- Node.js 20.19 o superior
- PostgreSQL 17 en `localhost:5432`
- Base de datos `rrhh` con un usuario con permisos sobre ella

## Base de datos

Si aún no existen, crear el usuario y la base:

```powershell
psql -U postgres -h localhost -c "CREATE ROLE rrhh_user LOGIN PASSWORD 'TU_CLAVE';"
psql -U postgres -h localhost -c "CREATE DATABASE rrhh OWNER rrhh_user;"
```

## Configuración

Copiar `.env.example` a `.env` y ajustar la cadena de conexión:

```text
DATABASE_URL="postgresql://rrhh_user:TU_CLAVE@localhost:5432/rrhh?schema=public"
PORT=3000
NODE_ENV=development
```

El archivo `.env` no se versiona.

## Instalación

```powershell
npm install
npx prisma generate
```

## Desarrollo

Abrir dos terminales en la raíz del proyecto:

```powershell
npm run dev:api
npm run dev:web
```

- API: `http://localhost:3000/api`
- Estado de la API y la base de datos: `http://localhost:3000/api/health`
- Aplicación web: `http://localhost:5173`

## Compilación

```powershell
npm run typecheck
npm run build
```

El backend se compila en `dist/` y el frontend en `client/dist/`.

## Estructura

```text
prisma/        Esquema de base de datos
src/           Backend NestJS
client/        Frontend React
```
