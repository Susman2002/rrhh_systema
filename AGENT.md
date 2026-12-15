# AGENT.md — Estado del proyecto y guía de continuidad

> **Documento de handoff para agentes de IA.** La especificación funcional completa está en `AGENTS.md`. Este archivo resume qué está implementado, cómo está organizado el código, qué reglas de negocio están confirmadas y por dónde continuar. Leer ambos antes de modificar el proyecto.

**Última actualización:** 2026-12-15
**Proyecto:** `C:\Users\ALEJANDRO\Desktop\rrhh_sistema`
**Rama:** `main`
**Remoto:** `https://github.com/Susman2002/rrhh_systema.git`
**Estado:** Fases 1 a 6 y rediseño del layout implementadas, probadas y publicadas en `origin/main`. El hash exacto del último commit se consulta con `git log -1 --oneline`.
**Siguiente etapa:** **Fase 7 — Saldos iniciales y validación** (no iniciada).

---

## 0. Reglas obligatorias para todas las sesiones

1. **Alcance estricto:** desarrollar únicamente lo que se pide en la etapa actual. Prohibido adelantar código, carpetas o configuraciones de etapas futuras.
2. **Cero infraestructura no solicitada:** no crear monorepos (`apps/`, `packages/`), archivos de Docker (`Dockerfile`, `docker-compose`), linters (ESLint, Prettier) ni configuraciones extra a menos que se pidan explícitamente.
3. **Estructura simple:** usar una estructura de carpetas plana y sencilla; no sobre-ingenierizar.
4. **Plan antes de ejecutar:** antes de crear o editar archivos, mostrar la lista exacta y esperar la aprobación del usuario con un **"Ok, procede"**. La autorización explícita para una tarea concreta (por ejemplo, este push) cuenta como aprobación de esa tarea.
5. **No commitear ni hacer push sin solicitud explícita.** El push de esta entrega fue solicitado por el usuario el 2026-12-15.

---

## 1. Estado actual en una vista

### Completado

- **Fase 1:** monorepo modular NestJS + React + Prisma + PostgreSQL, build integrado y endpoint de salud.
- **Fase 2:** modelo de datos completo, migraciones versionadas, restricciones, vista de saldos y roles semilla.
- **Fase 3:** autenticación híbrida JWT, refresh token rotativo en cookie `HttpOnly`, bloqueo de intentos, guards por rol, paneles y login.
- **Fase 4:** CRUD de departamentos con jerarquía y asignación de superiores inmediatos con historial, validación de ciclos y subordinados.
- **Fase 5:** horarios con días laborables e historial de asignación, gestión anual, feriados, escalas CAS y cálculo de días hábiles.
- **Fase 6:** administración de funcionarios, roles, activación/desactivación, baja lógica, contraseñas, importaciones CSV/XLSX, selección múltiple/edición masiva y filtro “Últimos actualizados”.
- **Layout principal:** sidebar fijo y colapsable, iconos Lucide, pantalla completa, estados activos/hover, drawer responsive y barra superior.

### Pendiente

- **Fase 7 — Saldos iniciales y validación:** interfaz/proceso solo para `ADMIN`, carga validada de saldos históricos, movimientos inmutables y trazables, compensaciones autorizadas, resumen y pruebas con casos de RRHH.
- No implementar todavía boletas, flujo de aprobación, consolidación, reprogramaciones, QR, notificaciones ni reportes finales (ver `AGENTS.md`, sección 5).

### Entorno local al cierre

- API: `http://localhost:3000` (`/api/health` OK).
- Frontend de desarrollo: `http://localhost:5173` (Vite, router por hash).
- Base local PostgreSQL 17.5, base `rrhh`, usuario `rrhh_user`; conexión en `.env` (no versionado).
- Las credenciales del admin local viven en `.env` (`ADMIN_USERNAME`, `ADMIN_PASSWORD`). **No imprimirlas ni registrarlas en archivos del repositorio ni en la respuesta al usuario.**
- La base local contiene datos de prueba (15 usuarios, uno con baja lógica). Los registros de auditoría de las pruebas E2E pueden aparecer primero en “Últimos actualizados”.

---

## 2. Stack y entorno

| Componente | Versión / detalle |
|---|---|
| Node.js | 20.20.2 |
| NestJS | 11.2.12 |
| React | 19.3.1 |
| TypeScript | 5.9.3 |
| Vite | 7.3.8 |
| Ant Design | 6.7.3 |
| Lucide React | `^1.92.0` |
| PostgreSQL | 17.5 |
| Prisma | 6.19.3 |
| Jest | 29.7.0 |
| ExcelJS | dependencia de importaciones XLSX |

- Backend y frontend forman un monolito modular; la versión compilada se sirve desde el backend en el puerto 3000.
- Zona horaria de negocio: `America/La_Paz`. Marcas de tiempo en UTC.
- `.env` y `.env.example`: el primero no está versionado. No incluir secretos en Git.
- `npm run dev:api` y `npm run dev:web` levantan backend y frontend por separado.

---

## 3. Arquitectura y mapa del código

### Backend (`src/`)

```text
src/
  app.module.ts
  main.ts
  auth/            Login, refresh, logout, /me, cambio de contraseña, guards/decoradores, bootstrap admin
  common/          Utilidades compartidas (fechas, auditoría, IP de solicitud)
  usuarios/        CRUD de funcionarios, roles, estado, baja lógica, reset de contraseña, edición masiva
  importaciones/   Parser CSV/XLSX, validación, lotes y aplicación transaccional
  departamentos/   CRUD lógico y jerarquía de departamentos
  jerarquia/       Asignación de superior inmediato y subordinados
  horarios/        Catálogo de horarios y asignaciones con historial
  gestiones/       Gestión anual (alta, edición, activación, cierre)
  feriados/        Calendario oficial de feriados
  escalas/         Catálogo CAS (solo observación y estado)
  calendario/      Cálculo de días hábiles
```

### Frontend (`client/src/`)

```text
client/src/
  App.tsx                     Rutas públicas y protegidas
  main.tsx                    Punto de entrada
  index.css                   Estilos globales y page-shell a ancho completo
  layout.css                  Estilos del sidebar, topbar, drawer y responsive
  api/client.ts               Cliente HTTP, tipos y endpoints
  auth/AuthProvider.tsx       Sesión, login/logout, refresh y usuario actual
  components/
    AppLayout.tsx             Layout con sidebar, topbar y <Outlet />
    ProtectedRoute.tsx        Protección por sesión, rol y cambio obligatorio de contraseña
  pages/
    LoginPage.tsx
    DashboardPage.tsx
    PanelPage.tsx
    UsuariosPage.tsx
    ImportacionesPage.tsx
    DepartamentosPage.tsx
    JerarquiaPage.tsx
    HorariosPage.tsx
    GestionesPage.tsx
    FeriadosPage.tsx
    EscalasPage.tsx
    CambiarPasswordPage.tsx
```

### Layout principal

- `AppLayout.tsx` envuelve todas las rutas protegidas; `/login` queda fuera.
- Contenedor `.app-shell` de `100vw × 100vh` (`100dvh` en móvil), sin `max-width`; el scroll ocurre solo en `.app-content`.
- Sidebar fijo a la izquierda (264 px) con secciones: General, Paneles, Personas, Estructura, Tiempo y escalas, Cuenta.
- Colapsable a 78 px (solo iconos con tooltip). Estado persistido en `localStorage` con la clave `rrhh.sidebar.colapsado`.
- Responsive: por debajo de **991 px** el sidebar se oculta y se abre como `Drawer` de Ant Design con el botón hamburguesa; se cierra al navegar.
- Ruta activa: fondo degradado azul y barra indicadora lateral de 3 px. Hover suave en enlaces y botones.
- Barra superior: botón colapsar/abrir, migas de pan (Inicio / sección) y datos del usuario.
- “Cambiar contraseña” y “Cerrar sesión” viven en el layout; no duplicarlos en las páginas.
- Si `debe_cambiar_password` es verdadero, el sidebar solo muestra la sección Cuenta.

### Base de datos y migraciones

Migraciones aplicadas en local (3):

```text
prisma/migrations/20261214000000_init/migration.sql
prisma/migrations/20261214110000_fix_escala_cas_rangos/migration.sql
prisma/migrations/20261215120000_fix_importacion_lote_constraints/migration.sql
```

- No se modificó el schema Prisma después de la migración inicial; las dos migraciones posteriores corrigen datos/restricciones.
- `importacion_lote` usa `tipo` en minúsculas (`departamentos`, `horarios`, `usuarios`) y estados `VALIDANDO`, `ERROR`, `APLICADO`.
- `hash_sha256` de `importacion_lote` es único: reintentar el mismo archivo responde `409 Este archivo ya fue importado`.
- Valores CAS confirmados: 15/15/20/30 días hábiles y 1,2500/1,2500/1,6667/2,5000 de devengo. `anios_hasta` es límite superior **excluido** (0–2, 2–5, 5–10, 10 o más).
- En local, el delegate Prisma de refresh tokens es `refresh_token` (snake_case), no `refreshToken`.

---

## 4. Fases implementadas

### Fase 1 — Base del proyecto

- Estructura NestJS + React + Prisma + PostgreSQL, build integrado y endpoint de salud.
- Commit publicado: `2a145cb`.

### Fase 2 — Modelo de datos y migraciones

- Schema con usuarios, roles, departamentos, historial de supervisión, horarios, asignaciones, gestión anual, feriados, escalas CAS, refresh tokens y movimientos/saldos de vacaciones.
- Restricciones, triggers, vista `v_saldo_vacacion`, roles semilla y valores CAS.
- Commit publicado: `a7a33e3`.

### Fase 3 — Autenticación y autorización

- Login con Argon2id (`@node-rs/argon2`), access JWT de 15 minutos y refresh token opaco con hash SHA-256.
- Cookie `rrhh_refresh`: `HttpOnly`, 7 días, path `/api/auth`, rotación y detección de reúso.
- Bloqueo de 10 minutos tras 5 intentos fallidos.
- Guards `JwtAuthGuard` y `RolesGuard`; decoradores `@Roles` y `@CurrentUser`.
- Bootstrap de admin con `npm run bootstrap:admin`; sin autorregistro público.
- Endpoints: `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`, `/api/auth/me`; paneles `/api/panel/{usuario,aprobador,rrhh,admin}`.
- Commit publicado: `124bda5`.

### Fase 4 — Departamentos y jerarquía

- CRUD lógico de departamentos:
  - Código y nombre únicos sin distinguir mayúsculas/minúsculas.
  - No se desactiva un departamento con funcionarios o subdepartamentos activos.
  - Sin autoparentesco ni ciclos; solo se puede colgar de un padre activo.
- Superiores inmediatos en `usuario_supervisor` con `vigente_desde` y `vigente_hasta`.
  - Al reasignar, se cierra la asignación abierta con el día anterior a la nueva vigencia.
  - No se permite autosupervisión, duplicar el superior vigente, retroceder la vigencia ni generar ciclos.
  - Listado de subordinados activos.
  - Solo pueden ser superiores funcionarios **activos** con rol `USER_APROBADOR` (frontend y backend).
- Autorización: `ADMIN` y `USER_RRHH`.
- Rutas frontend: `/estructura/departamentos`, `/estructura/jerarquia`.

### Fase 5 — Horarios, gestión anual, feriados y escalas CAS

- Horarios:
  - CRUD con nombre único, entrada/salida, horas de jornada, tolerancia y días laborables.
  - Solo jornadas diurnas en esta etapa; la salida debe ser posterior a la entrada.
  - No se desactiva un horario con funcionarios asignados.
  - Asignación con una sola vigencia abierta por funcionario; al reasignar se cierra la anterior y la nueva debe ser posterior.
  - Historial completo por funcionario.
- Gestión anual:
  - Año único, nombre, fechas y estado.
  - Solo una gestión activa a la vez.
  - El cierre es de una sola vía: una gestión cerrada no se edita, reactiva ni vuelve a activar.
- Feriados:
  - CRUD por fecha, descripción y ámbito; unicidad por fecha + ámbito.
  - Activación/desactivación; sin carga por semilla.
  - Criterio **provisional**: todos los feriados activos afectan el cálculo, sin filtrar por ámbito.
- Escalas CAS:
  - Cuatro tramos fijos; solo se edita `observacion` y estado.
  - Días y devengos no editables.
- Calendario laboral:
  - `GET /api/calendario/dias-habiles` requiere funcionario activo con horario vigente activo.
  - Descuenta días no laborables del horario y feriados activos; devuelve desglose.
- Corrección de datos: la migración `20261214110000_fix_escala_cas_rangos` corrige los límites superiores a 2/5/10.
- Rutas frontend: `/tiempo/horarios`, `/tiempo/gestiones`, `/tiempo/feriados`, `/tiempo/escalas`.

### Fase 6 — Registro y administración de funcionarios

#### Funcionarios y seguridad

- CRUD de funcionarios con búsqueda y filtros (estado, departamento, rol, incluir eliminados).
- Creación individual por `ADMIN` o `USER_RRHH`; **no existe autorregistro público**.
- Edición de datos personales, cargo, fecha de ingreso, departamento, superior y horario.
- Activación, desactivación y baja lógica; no se elimina físicamente información histórica.
- Asignación de roles solo por `ADMIN`; controles para no dejar el sistema sin una cuenta `ADMIN`/`USER_RRHH` activa.
- Restablecimiento de contraseña por `ADMIN`: contraseña temporal generada en el servidor, mostrada una sola vez, con cambio obligatorio en el próximo login y revocación de sesiones.
- Contraseñas hasheadas con Argon2id; nunca en texto plano.
- `PATCH /api/auth/password` permite el cambio autenticado; el frontend fuerza `/cuenta/contrasena` antes de acceder a los paneles.

#### Importaciones (solo `ADMIN`)

- `POST /api/importaciones/:tipo` con `tipo` = `departamentos` | `horarios` | `usuarios`; archivo `archivo` CSV o XLSX (máximo 5 MB y 2000 filas).
- Validación previa de columnas, tipos, referencias, duplicados y reglas de negocio; aplicación **todo-o-nada** en una transacción.
- Registro de lotes y auditoría de cada intento.
- Errores de validación: `400` con `message`, `lote` y `errores` por fila/campo; nunca un 500 genérico por errores del archivo.
- Usuarios:
  - Obligatorias: `username`, `ci`, `nombres`, `apellidos`, `cargo`, `fecha_ingreso`, `departamento_codigo`.
  - Opcionales: `email`, `roles`, `superior_username`, `horario_nombre`.
  - Roles separados por `|` o `;`; por defecto `USER`.
  - Alias: `nombre`→`nombres`, `sigla`→`departamento_codigo`, `correo`→`email`, `horario`→`horario_nombre`, `superior`→`superior_username`.
  - Fechas: `YYYY-MM-DD`, `YYYY/MM/DD`, `DD/MM/YYYY`, `DD-MM-YYYY`.
  - Horario por nombre exacto sin distinguir mayúsculas; superior por `username`.
  - El superior debe existir, estar activo y tener rol `USER_APROBADOR`.
  - **Solo crean registros nuevos; no actualizan usuarios existentes.**
  - Credenciales temporales devueltas una sola vez en `credenciales_temporales`.
- Corrección del error 500: `20261215120000_fix_importacion_lote_constraints` alinea los `CHECK` de `importacion_lote`; `marcarLoteError` ajusta `filas_error` a `total_filas` para archivos ilegibles.

#### Selección múltiple y edición masiva

- `PATCH /api/usuarios/lote` (roles `ADMIN` y `USER_RRHH`).
- DTO `EditarUsuariosLoteDto`: `ids` (1–500 UUID únicos) y al menos uno de `departamento_id`, `cargo`, `horario_id`, `supervisor_id`; opcional `vigente_desde` (`YYYY-MM-DD`).
- Una sola transacción todo-o-nada. Valida funcionarios existentes/no eliminados, departamento y horario activos, superior activo con rol `USER_APROBADOR`, sin autosupervisión ni ciclos (asignaciones abiertas + propuestas del lote).
- Omite sin error a quienes ya tienen el valor (`sin_cambios`); cierra la vigencia anterior el día previo y exige que la nueva sea estrictamente posterior a la actual al reasignar horario/superior.
- No permite “vaciar” campos: los omitidos conservan el valor actual.
- Audita a cada afectado (`ACTUALIZAR`, `ASIGNAR_HORARIO`, `ASIGNAR_SUPERVISOR`; con varios cambios registra `ACTUALIZAR` y `edicion_masiva: true`).
- Respuesta: `{ total, actualizados, sin_cambios, actualizados_usuarios, sin_cambios_usuarios }`.
- UI en `/personas/usuarios`: checkboxes por fila (deshabilitados en eliminados, selección conservada entre páginas/filtros), acción “Seleccionar”/“Quitar de selección”, barra con conteo y botones “Editar seleccionados”/“Limpiar selección”, y modal con departamento, cargo, horario, superior y “Vigente desde”.

#### “Últimos actualizados”

- `GET /api/usuarios` devuelve `ultima_actualizacion` por funcionario (`fecha_hora`, `accion`, `actor`, `aproximado`).
- Se obtiene de la última fila de `auditoria` con `entidad = 'usuario'` y `entidad_id = usuario.id`; el actor es `usuario_id`.
- Sin auditoría propia: respaldo con `created_at` y creador (`CREAR`, `aproximado: true`). **No se usa `updated_at`** porque cambia al registrar el último acceso.
- Se agregó auditoría por funcionario en asignación individual de horario (`ASIGNAR_HORARIO`), de superior (`ASIGNAR_SUPERVISOR`) y creación por importación (`CREAR`).
- UI: opción de filtro “Últimos actualizados”, orden descendente y columnas condicionales “Último cambio” (fecha/hora en `America/La_Paz` + etiqueta de acción) y “Modificado por” (nombre y username).

### Actualización visual — Layout principal

- Nuevos: `client/src/components/AppLayout.tsx`, `client/src/layout.css`.
- Modificados: `client/src/App.tsx`, `client/src/index.css`, `client/src/pages/DashboardPage.tsx`, `package.json`, `package-lock.json`, `AGENT.md`.
- Dependencia nueva: `lucide-react`.
- Sin cambios de backend ni de base de datos.

---

## 5. Permisos y rutas

### Roles

| Rol | Uso |
|---|---|
| `USER` | Funcionario |
| `USER_APROBADOR` | Jefe / aprobador |
| `USER_RRHH` | Personal operativo de RRHH |
| `ADMIN` | Jefe de RRHH / administrador |

- `ADMIN` no concede por sí mismo permisos operativos de RRHH; la cuenta del Jefe de RRHH lleva además `USER_APROBADOR` para la aprobación cruzada con el Director.
- Una cuenta `USER_RRHH` activa puede recibir solicitudes, incluidas las del Director.
- Aprobación cruzada (`ADMIN` ↔ Director) documentada para etapas posteriores; **no implementada**.

### Rutas frontend

| Ruta | Acceso |
|---|---|
| `/login` | Público |
| `/` | Autenticado; dashboard |
| `/panel/usuario` | `USER` |
| `/panel/aprobador` | `USER_APROBADOR` |
| `/panel/rrhh` | `USER_RRHH` |
| `/panel/admin` | `ADMIN` |
| `/cuenta/contrasena` | Autenticado (también con cambio obligatorio) |
| `/personas/usuarios` | `ADMIN`, `USER_RRHH` |
| `/personas/importaciones` | `ADMIN` |
| `/estructura/departamentos` | `ADMIN`, `USER_RRHH` |
| `/estructura/jerarquia` | `ADMIN`, `USER_RRHH` |
| `/tiempo/horarios` | `ADMIN`, `USER_RRHH` |
| `/tiempo/gestiones` | `ADMIN`, `USER_RRHH` |
| `/tiempo/feriados` | `ADMIN`, `USER_RRHH` |
| `/tiempo/escalas` | `ADMIN`, `USER_RRHH` |

- El sidebar se construye según los roles y oculta las secciones no permitidas.
- Las rutas usan `HashRouter` (`/#/...`).
- `ProtectedRoute` redirige a `/login` sin sesión, a `/cuenta/contrasena` si hay cambio obligatorio y a `/` si falta el rol.

---

## 6. Endpoints implementados

### Autenticación

```text
POST   /api/auth/login
POST   /api/auth/refresh
POST   /api/auth/logout
GET    /api/auth/me
PATCH  /api/auth/password
```

### Paneles

```text
GET    /api/panel/usuario
GET    /api/panel/aprobador
GET    /api/panel/rrhh
GET    /api/panel/admin
```

### Funcionarios

```text
GET    /api/usuarios
GET    /api/usuarios/roles
GET    /api/usuarios/:id
POST   /api/usuarios
PATCH  /api/usuarios/lote
PATCH  /api/usuarios/:id
PATCH  /api/usuarios/:id/roles
PATCH  /api/usuarios/:id/desactivar
PATCH  /api/usuarios/:id/reactivar
DELETE /api/usuarios/:id
POST   /api/usuarios/:id/restablecer-password
```

### Importaciones

```text
GET    /api/importaciones
GET    /api/importaciones/:id
POST   /api/importaciones/:tipo
```

### Departamentos y jerarquía

```text
GET    /api/departamentos
POST   /api/departamentos
PATCH  /api/departamentos/:id
PATCH  /api/departamentos/:id/desactivar
PATCH  /api/departamentos/:id/activar
GET    /api/jerarquia/usuarios
POST   /api/jerarquia/asignaciones
GET    /api/jerarquia/usuarios/:id/subordinados
```

### Horarios

```text
GET    /api/horarios
POST   /api/horarios
PATCH  /api/horarios/:id
PATCH  /api/horarios/:id/activar
PATCH  /api/horarios/:id/desactivar
GET    /api/horarios/usuarios
POST   /api/horarios/asignaciones
GET    /api/horarios/usuarios/:id/historial
```

### Gestión anual, feriados y escalas

```text
GET    /api/gestiones
POST   /api/gestiones
PATCH  /api/gestiones/:anio
PATCH  /api/gestiones/:anio/activar
PATCH  /api/gestiones/:anio/desactivar
PATCH  /api/gestiones/:anio/cerrar
GET    /api/feriados?anio=
POST   /api/feriados
PATCH  /api/feriados/:id
PATCH  /api/feriados/:id/activar
PATCH  /api/feriados/:id/desactivar
GET    /api/escalas
PATCH  /api/escalas/:id
PATCH  /api/escalas/:id/activar
PATCH  /api/escalas/:id/desactivar
```

### Calendario

```text
GET    /api/calendario/dias-habiles?usuario_id=&desde=&hasta=
```

---

## 7. Reglas de negocio y decisiones clave

### Confirmadas

- Sin autorregistro público: las cuentas se crean por `ADMIN`/`USER_RRHH` o por importación de `ADMIN`.
- Solo `ADMIN` ejecuta importaciones masivas.
- Los superiores deben estar activos y tener rol `USER_APROBADOR`.
- No se permiten ciclos en la jerarquía ni autosupervisión.
- Horario y superior usan vigencias inclusivas; al reasignar, la anterior se cierra el día anterior.
- La nueva vigencia debe ser estrictamente posterior a la actual; si se asignó hoy, usar una fecha futura.
- Bajas lógicas: no se borran funcionarios con información histórica.
- Contraseñas temporales generadas en servidor, mostradas una vez, con cambio obligatorio.
- Importaciones de usuarios solo crean; no actualizan existentes.
- Edición masiva todo-o-nada, máximo 500 funcionarios.
- “Últimos actualizados” se basa en auditoría, no en `updated_at`.
- El cierre de la gestión anual es irreversible.
- Las fechas de negocio se manejan en `America/La_Paz`.

### Provisionales / pendientes de definición

- Anticipación de vacaciones programadas: **5 días** provisional.
- Reglas completas de emergencia de dos horas y su relación con la consolidación.
- Estructura institucional definitiva y jerarquía completa.
- Bootstrap del Director y superior del `ADMIN` inicial.
- Creación inicial de cuentas `USER_RRHH`.
- Fechas y regla de cierre de cada gestión anual.
- Plazos y cierre de reprogramaciones.
- Tamaño máximo de PDF.
- Datos visibles en verificación QR pública.
- Acumulación/vencimiento de saldos históricos.
- Turnos nocturnos que cruzan medianoche.
- Feriados: todos los activos afectan el calendario sin filtrar por ámbito (criterio provisional).

No inventar políticas institucionales para estos puntos; dejarlos parametrizables o documentados y consultar al responsable.

---

## 8. Validación realizada

- `npm run typecheck`: OK.
- `npm test -- --runInBand`: **12 suites, 99 tests aprobados**.
- `npx nest build`: OK.
- `npm run build:web`: OK.
- Verificación E2E de Fase 4 (API y navegador): CRUD de departamentos, ciclos, asignación de superior, subordinados y `403` sin rol RRHH.
- Verificación E2E de Fase 5 (API): 27 pasos; login, `401` sin token, horarios y validaciones, asignación con cierre de vigencia e historial, calendario, gestión única activa/cierre irreversible, catálogo CAS y observación/estado.
- Verificación E2E de Fase 6 (API): filtros y detalle de usuarios, validaciones de edición masiva (`400`/`409`), omisión sin cambios, actualización reversible de cargo/departamento de dos funcionarios, auditoría y orden por `ultima_actualizacion`.
- Verificación E2E de importaciones (servicio): alias de columnas y fechas, usuario existente → `400` con errores por fila/campo, usuario nuevo importado con credencial temporal y `debe_cambiar_password = true`, archivo `.xls` → `400` sin 500.
- Verificación del layout en navegador (escritorio y móvil): `.app-shell` a `100vw × 100vh` sin desbordamiento; sidebar 264 px → 78 px con persistencia; ruta activa con indicador/fondo; migas de pan; en móvil el sidebar se oculta, el drawer abre, navega y se cierra. Sin errores de consola nuevos.
- `npx prisma migrate status`: base local al día con 3 migraciones aplicadas.

### Avisos conocidos

- Vite advierte que el chunk principal supera 500 kB; no impide el build.
- Ant Design advierte que `Space direction` está deprecado (`orientation` es lo nuevo); es un aviso preexistente.
- `npm audit` reporta vulnerabilidades del tooling de Prisma; **no** ejecutar `audit fix --force` porque instalaría Prisma 7 y rompería compatibilidad.
- `npm run build` completo ejecuta `prisma generate`, que falla con `EPERM` si los servidores de desarrollo están corriendo porque bloquean el motor DLL de Prisma. Usar `npx nest build` y `npm run build:web` por separado, o detener los servidores antes.

---

## 9. Cómo continuar: Fase 7 — Saldos iniciales y validación

### Antes de empezar

1. Leer `AGENTS.md`, especialmente la Fase 7, los criterios de aceptación y los pendientes de la sección 7.
2. Revisar el modelo de saldos/movimientos existente en `prisma/schema.prisma` y la vista `v_saldo_vacacion`.
3. Presentar al usuario la lista exacta de archivos a crear/modificar y esperar **"Ok, procede"**.
4. No tocar el schema sin justificarlo; si hace falta una migración, proponerla.

### Alcance funcional esperado

- Interfaz o proceso controlado, **solo `ADMIN`**, para cargar saldos históricos validados por RRHH.
- Registrar funcionario, gestión, período de origen, días (precisión decimal suficiente), decisión de acumulación, período de destino si corresponde, responsable y fecha.
- Cada carga es un **movimiento inmutable** del libro de vacaciones; las correcciones se hacen con movimientos compensatorios autorizados, nunca editando el original.
- Mostrar por separado saldos disponibles/acumulados según la regla institucional.
- Validar las cargas antes de confirmar y generar un resumen de importación.
- Registrar auditoría del responsable y del lote.
- Probar cálculos y consistencia con casos preparados por RRHH.
- Posible reutilización del patrón de importaciones CSV/XLSX y de auditoría existente.

### Criterios de aceptación relevantes

- Saldos iniciales respaldados por movimientos trazables, no por un campo editable aislado.
- Importación validada, solo `ADMIN`, con resumen de importación.
- Pruebas automatizadas de la carga y consistencia de saldos.
- No implementar boletas ni flujos de aprobación.

### Preguntas abiertas antes de cerrar la fase

- Regla definitiva de acumulación/vencimiento de períodos.
- Cómo se identifican los períodos de origen/destino y su nomenclatura.
- Tratamiento de funcionarios con menos de un año.
- Redondeo y precisión de días.
- Casos de corrección y autorización de movimientos compensatorios.

---

## 10. Comandos de referencia

```powershell
# Desarrollo
npm run dev:api
npm run dev:web

# Calidad
npm run typecheck
npm test -- --runInBand
npx nest build
npm run build:web

# Producción
npm run build
npm start
npm run bootstrap:admin

# Base de datos
npx prisma migrate status
npx prisma migrate deploy
npx prisma studio
```

- Frontend dev: `http://localhost:5173` (rutas con `#/`, por ejemplo `http://localhost:5173/#/personas/usuarios`).
- API: `http://localhost:3000/api`.
- Health: `http://localhost:3000/api/health`.

---

## 11. Archivos clave por área

### Autenticación y seguridad

```text
src/auth/auth.controller.ts
src/auth/auth.service.ts
src/auth/auth.guards.ts
src/auth/auth.types.ts
src/auth/password.ts
src/auth/dto/cambiar-password.dto.ts
client/src/auth/AuthProvider.tsx
client/src/components/ProtectedRoute.tsx
client/src/pages/LoginPage.tsx
client/src/pages/CambiarPasswordPage.tsx
```

### Funcionarios e importaciones

```text
src/usuarios/usuarios.service.ts
src/usuarios/usuarios.controller.ts
src/usuarios/dto/crear-usuario.dto.ts
src/usuarios/dto/actualizar-usuario.dto.ts
src/usuarios/dto/actualizar-roles.dto.ts
src/usuarios/dto/editar-usuarios-lote.dto.ts
src/importaciones/importaciones.service.ts
src/importaciones/importaciones.parser.ts
src/importaciones/importaciones.usuarios.ts
src/importaciones/importaciones.controller.ts
client/src/pages/UsuariosPage.tsx
client/src/pages/ImportacionesPage.tsx
```

### Estructura y tiempo

```text
src/departamentos/
src/jerarquia/
src/horarios/
src/gestiones/
src/feriados/
src/escalas/
src/calendario/
src/common/fechas.ts
src/common/auditoria.ts
client/src/pages/DepartamentosPage.tsx
client/src/pages/JerarquiaPage.tsx
client/src/pages/HorariosPage.tsx
client/src/pages/GestionesPage.tsx
client/src/pages/FeriadosPage.tsx
client/src/pages/EscalasPage.tsx
```

### Layout y estilos

```text
client/src/components/AppLayout.tsx
client/src/layout.css
client/src/index.css
client/src/App.tsx
client/src/pages/DashboardPage.tsx
```

### Base de datos

```text
prisma/schema.prisma
prisma/migrations/20261214000000_init/migration.sql
prisma/migrations/20261214110000_fix_escala_cas_rangos/migration.sql
prisma/migrations/20261215120000_fix_importacion_lote_constraints/migration.sql
```

---

## 12. Notas para la próxima sesión

- El árbol quedó limpio y publicado tras el push solicitado; confirmar con `git status` y `git log -1`.
- No hay cambios pendientes de commit al cierre de esta sesión.
- Mantener las reglas del inicio de este archivo; siguen siendo obligatorias.
- La Fase 6 está cerrada; el siguiente desarrollo es la Fase 7, previa aprobación del plan de archivos.
- No implementar funcionalidades fuera del alcance de la etapa vigente.
- Las credenciales locales están solo en `.env`; no incluirlas en documentación, commits ni respuestas.
- Si se agrega una migración, aplicar `npx prisma migrate deploy` y actualizar este documento.
- Si se agrega una ruta o página nueva, registrarla en `App.tsx`, en el sidebar (`AppLayout.tsx`) y en la tabla de rutas de este archivo.
- Si se agrega un endpoint o regla de negocio, documentarlo en la sección correspondiente de este archivo.
