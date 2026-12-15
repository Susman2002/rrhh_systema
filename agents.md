# Especificación de desarrollo — Etapa 1: Configuración de bases y saldos

> **Nota de continuidad:** este archivo es la especificación funcional del proyecto. El estado implementado, el mapa del código, las decisiones, la validación y el siguiente paso (Fase 7) se mantienen en **`AGENT.md`**. Leerlo antes de continuar el desarrollo.

**Proyecto:** Sistema institucional de Recursos Humanos (RRHH)  
**Documento para:** Agente de desarrollo  
**Alcance:** Primera etapa exclusivamente  
**Estado:** Base funcional inicial; las reglas marcadas como pendientes no deben inventarse ni implementarse como definitivas.

---

## 1. Objetivo de la etapa

Construir la base técnica y administrativa sobre la que crecerá el sistema de RRHH. Al finalizar, el personal autorizado de RRHH debe poder iniciar sesión y administrar la información base de la institución: usuarios/funcionarios, roles, departamentos, superiores inmediatos, horarios, gestión anual, calendario de feriados, escalas CAS, cargas masivas y saldos históricos iniciales de vacaciones.

Esta etapa **no incluye todavía la emisión ni el flujo de aprobación de boletas**. Se deben dejar estructuras preparadas cuando corresponda, pero no desarrollar esos procesos.

## 2. Arquitectura y tecnologías acordadas/propuestas

- **Arquitectura:** monolito modular. Frontend y backend forman parte de un solo proyecto y se construyen/despliegan como una sola aplicación. No crear microservicios ni separar frontend y backend en despliegues independientes.
- **Frontend:** React + TypeScript.
- **Backend:** NestJS sobre Node.js, sirviendo la API y la aplicación web integrada.
- **Base de datos:** PostgreSQL.
- **Acceso a datos:** Prisma ORM, usando SQL explícito cuando se necesiten operaciones transaccionales o restricciones avanzadas.
- **Contenedores:** Docker y Docker Compose. La aplicación será un servicio/contenedor; PostgreSQL puede ejecutarse en un contenedor separado con volumen persistente.
- **Autenticación:** JWT híbrido: access token Bearer de 15 minutos y refresh token en cookie `HttpOnly` de 7 días con rotación. Bloqueo progresivo de 10 minutos tras 5 intentos fallidos.
- **Zona horaria y ámbito:** institución en Bolivia; fechas de negocio en `America/La_Paz` y marcas de tiempo almacenadas en UTC.
- **Despliegue:** on-premise con Docker, reverse proxy HTTPS, red interna y secretos gestionados de forma segura.
- **Control de versiones:** Git.

El agente debe proponer una estructura modular clara, migraciones versionadas y configuración por variables de entorno. No incluir secretos en el repositorio.

## 3. Decisiones confirmadas y reglas de contexto

### 3.1 Roles

Se contemplan cuatro roles de aplicación:

1. `USER`: funcionario.
2. `USER_APROBADOR`: jefe.
3. `USER_RRHH`: personal de Recursos Humanos.
4. `ADMIN`: jefe de Recursos Humanos / administrador del sistema.

Debe existir al menos una cuenta activa con rol `USER_RRHH`; se recomienda más de una para cobertura operativa. El sistema debe impedir desactivar o eliminar lógicamente la última cuenta activa de RRHH. Una cuenta `USER_RRHH` activa podrá recibir y aceptar todo tipo de solicitudes, incluidas las boletas del Director de la institución.

**Aprobación cruzada confirmada:** el `ADMIN` (Jefe de RRHH) es el único que puede aprobar o rechazar formalmente la boleta del Director de la institución, y el Director es el único que puede aprobar o rechazar formalmente la boleta del `ADMIN` (Jefe de RRHH). Ninguna otra cuenta puede realizar esas aprobaciones formales.

**Importante:** mantener separados los permisos administrativos (`ADMIN`) y los permisos operativos de RRHH (`USER_RRHH`). El rol `ADMIN` no concede por sí mismo permisos de consolidación u operación de RRHH. La cuenta del Jefe de RRHH llevará adicionalmente el rol `USER_APROBADOR` para la aprobación cruzada con el Director. No asumir que `ADMIN` puede aprobar o consolidar boletas de otros usuarios solo por ser administrador.

### 3.2 Jerarquía provisional

Para esta etapa utilizar la estructura provisional:

**Funcionario → Jefe inmediato → Director de la institución.**

Cada funcionario debe poder tener asignado un superior inmediato. La estructura definitiva de departamentos y jefaturas se incorporará cuando la institución entregue la información completa.

La aprobación de las solicitudes propias del Director y del Jefe de RRHH queda definida por la regla cruzada del punto 3.1. No desarrollar todavía esos flujos en la Etapa 1.

### 3.3 Gestión anual y calendario

- La gestión anual es el ciclo o período administrativo configurable que se repite cada año; se administra con fechas de inicio y fin, estado y cierre.
- El calendario oficial será una lista administrable de fechas en las que no se trabaja.
- Los feriados registrados deben aplicarse automáticamente al calendario laboral.
- El cálculo de días hábiles deberá excluir los días no laborables definidos en el horario asignado y los feriados aplicables.
- Los horarios deben registrar los días laborables de la semana.

### 3.4 Saldos históricos

- Los funcionarios con más de un año en la institución pueden tener días ganados de períodos anteriores.
- Esos días pueden acumularse para el siguiente año si el funcionario así lo decide, de acuerdo con la regla indicada por RRHH.
- Registrar el saldo inicial validado por RRHH, su período de origen, período de destino cuando aplique, decisión de acumulación, responsable de la carga y fecha.
- No calcular ni inventar saldos históricos a partir de datos incompletos. La carga debe utilizar valores previamente validados por RRHH.
- Mantener trazabilidad mediante movimientos; evitar un campo editable aislado `saldo_actual` como única fuente de verdad.

### 3.5 Otras definiciones

- Anticipación de vacaciones programadas: **5 días de forma provisional**. No tratarla como regla definitiva.
- Emergencia de dos horas en el mismo día: el criterio comunicado es que el funcionario pueda proceder cuando la boleta alcance el estado `APROBADO` por su superior inmediato. Los detalles restantes y el impacto sobre la consolidación/saldo están pendientes; no cerrar el flujo completo todavía.
- Autenticación: JWT híbrido con access token Bearer de 15 minutos y refresh token en cookie `HttpOnly` de 7 días con rotación; bloqueo progresivo de 10 minutos tras 5 intentos fallidos.
- Cada rol accederá a un panel/interfaz según sus permisos.
- Las importaciones masivas de datos base y saldos las ejecuta únicamente el `ADMIN`.
- Zona horaria de negocio: `America/La_Paz` (Bolivia).
- Tamaño máximo de PDF: pendiente de definición técnica.
- Datos visibles en la verificación pública QR: pendiente; en una etapa posterior se contempla mostrar únicamente información general autorizada.
- Plazos y cierre del proceso de reprogramación: pendientes.

## 4. Fases de desarrollo de la Etapa 1

### Fase 1 — Preparación del proyecto y entorno

**Actividades**
- Crear repositorio Git y estructura del monolito modular.
- Configurar React + TypeScript y NestJS en un mismo proyecto.
- Configurar PostgreSQL y conexión desde el backend.
- Preparar Dockerfile y Docker Compose para desarrollo y despliegue on-premise.
- Crear `.env.example`, configuración por entorno y manejo seguro de secretos.
- Preparar la base de seguridad de sesión (cookies, CORS/CSRF y validación de entorno).
- Preparar scripts de ejecución, compilación y pruebas.

**Entregable:** aplicación base que levanta localmente con Docker y se conecta a PostgreSQL.

### Fase 2 — Modelo de datos y migraciones

**Actividades**
- Implementar el esquema inicial de usuarios, roles, departamentos, historial de supervisión, horarios, asignaciones de horario, gestión anual, feriados, escalas CAS, refresh tokens y movimientos/saldos vacacionales.
- Añadir los campos explícitos de período de origen, período de destino y decisión de acumulación en los movimientos de saldo inicial.
- Definir PK, FK, restricciones `UNIQUE`, `CHECK` e índices necesarios.
- Crear migraciones versionadas y datos semilla para los cuatro roles y los valores confirmados de la escala CAS.
- Añadir campos de creación/actualización y baja lógica donde corresponda.
- Definir relaciones para conservar el historial de asignaciones de horario y de supervisión.

**Entregable:** base PostgreSQL creada mediante migraciones reproducibles y con integridad referencial.

### Fase 3 — Autenticación y autorización

**Actividades**
- Implementar autenticación híbrida: access token Bearer de 15 minutos y refresh token en cookie `HttpOnly` de 7 días con rotación.
- Guardar el hash de los refresh tokens y permitir su revocación.
- Implementar bloqueo progresivo de 10 minutos tras 5 intentos fallidos.
- Guardar contraseñas con hash seguro; nunca en texto plano.
- Implementar guards/decoradores de autorización por rol y permisos en backend.
- Implementar manejo seguro de sesión y cierre de sesión; el access token se mantiene en memoria y no en almacenamiento persistente del navegador.
- Crear pantalla de login y rutas/paneles protegidos según rol.
- Crear el primer usuario `ADMIN` mediante un mecanismo de bootstrap seguro (script o comando controlado), no mediante registro público.

**Entregable:** ingreso seguro y acceso diferenciado por rol, validado tanto en backend como en frontend.

### Fase 4 — Departamentos y jerarquía

**Actividades**
- CRUD de departamentos: crear, consultar, editar y desactivar.
- Permitir departamento padre si la estructura organizacional lo requiere.
- Registrar cargo y departamento del funcionario.
- Asignar superior inmediato mediante la tabla de historial `usuario_supervisor`, conservando la vigencia de cada asignación.
- Exponer el superior actual mediante una vista o consulta de la asignación abierta.
- Mostrar subordinados del jefe.
- Validar que no se creen ciclos en la jerarquía (por ejemplo, un usuario no puede ser su propio superior ni un subordinado indirecto).

**Entregable:** estructura organizacional inicial y asignación de superiores inmediatos.

### Fase 5 — Horarios, gestión anual, feriados y escalas CAS

**Actividades**
- CRUD de horarios: nombre, hora de entrada/salida, duración de jornada, tolerancia, días laborables y vigencia según definición institucional.
- Asignar horarios a funcionarios y conservar historial de asignaciones.
- CRUD de la gestión anual: año, nombre, fecha de inicio, fecha de fin y estado activo/cerrado.
- CRUD del calendario oficial de feriados: fecha, descripción, ámbito/alcance y estado.
- Aplicar feriados y días no laborables al calendario laboral.
- Crear catálogo administrable de escalas CAS con los cuatro tramos confirmados (menos de 2, 2 a menos de 5, 5 a menos de 10, 10 o más años).

**Restricción:** usar únicamente los valores confirmados de la escala CAS: 15/15/20/30 días hábiles al año y devengos mensuales de 1,2500/1,2500/1,6667/2,5000. No inventar beneficios, fórmulas ni tramos adicionales; el cálculo automático de devengos queda para una etapa posterior.

**Entregable:** módulos administrativos de gestión anual, horarios, feriados y escalas CAS.

### Fase 6 — Registro y administración de funcionarios

**Actividades**
- Crear, consultar, editar y desactivar usuarios/funcionarios.
- Registrar CI, username, nombres, apellidos, cargo, fecha de ingreso (antigüedad), departamento, superior inmediato, horario y roles.
- Permitir la carga masiva desde Excel/CSV de usuarios (incluidos sus roles), departamentos, horarios y superiores, ejecutada exclusivamente por el `ADMIN`, con validación previa, resumen de importación y auditoría.
- Asignar y modificar roles con controles de autorización.
- Gestionar activación de cuenta y restablecimiento/cambio de contraseña.
- Impedir autorregistro público.
- Preservar registros históricos mediante baja lógica, evitando borrar funcionarios que tengan información asociada.

**Entregable:** módulo de administración de funcionarios y sus asignaciones institucionales.

### Fase 7 — Saldos iniciales y validación

**Actividades**
- Crear interfaz o proceso controlado, ejecutado únicamente por el `ADMIN`, para cargar saldos históricos validados por RRHH.
- Registrar funcionario, gestión, período de origen, días (`NUMERIC/DECIMAL` con precisión suficiente), decisión de acumulación, período de destino si corresponde, responsable y fecha.
- Registrar la carga como movimiento inmutable del libro de vacaciones; las correcciones posteriores deben realizarse mediante movimientos compensatorios autorizados, no editando el movimiento original.
- Mostrar por separado los saldos que la regla institucional defina como disponibles/acumulados.
- Validar las cargas antes de confirmarlas y generar un resumen de importación.
- Probar cálculos y consistencia de los saldos con casos preparados por RRHH.

**Entregable:** saldos iniciales cargados y trazables, listos para ser utilizados por futuras etapas.

## 5. Fuera del alcance de esta etapa

No implementar todavía:
- Emisión de las cuatro boletas.
- Flujo completo de aprobación y consolidación.
- Descuentos por boletas o motor completo de límites mensuales/anuales.
- Reprogramaciones de vacaciones.
- Generación y verificación de QR.
- Notificaciones de boletas.
- Reportes finales de solicitudes.
- Integración biométrica.

No obstante, evitar decisiones de esquema que impidan incorporar estas funcionalidades posteriormente.

## 6. Criterios de aceptación

La Etapa 1 se considerará completada cuando:

1. La aplicación y PostgreSQL se ejecuten correctamente con Docker Compose.
2. Las migraciones creen la base de datos desde cero de forma reproducible.
3. El usuario inicial ADMIN pueda autenticarse con el esquema híbrido JWT (access token y refresh token rotativo).
4. Los cuatro roles tengan paneles/rutas y permisos diferenciados.
5. El backend impida acciones no autorizadas, aunque se invoquen directamente por API.
6. Se puedan crear, editar, consultar y desactivar departamentos.
7. Se puedan registrar funcionarios y asignar departamento, cargo, superior inmediato con historial, horario y roles.
8. Se impidan ciclos en la jerarquía de supervisión.
9. Se puedan administrar horarios con días laborables y conservar su historial de asignación.
10. Se puedan registrar la gestión anual, los feriados y su reflejo en el calendario laboral.
11. Se puedan registrar las escalas CAS con los valores confirmados, sin inventar fórmulas.
12. Se puedan cargar mediante importación validada, ejecutada solo por `ADMIN`, los datos base (departamentos, horarios, usuarios, superiores) y los saldos históricos.
13. Los saldos iniciales queden respaldados por movimientos trazables y no por edición manual de un saldo aislado.
14. Existan pruebas automatizadas de autenticación, refresh y bloqueo, autorización, jerarquía, asignaciones, importaciones y carga de saldos.
15. Exista documentación básica de instalación, configuración, migraciones, ejecución con Docker y despliegue on-premise con HTTPS.

## 7. Pendientes que el agente no debe resolver por su cuenta

- Estructura institucional definitiva y jerarquía completa.
- Bootstrap del Director y asignación del superior del `ADMIN` inicial.
- Datos mínimos y departamento del `ADMIN` inicial para el bootstrap.
- Creación inicial de las cuentas `USER_RRHH`.
- Definición completa de escalas CAS (efectos y beneficios adicionales; los días y devengos ya están confirmados).
- Fechas de inicio y fin, y regla de cierre de cada gestión anual.
- Plazos y flujo de cierre de reprogramaciones.
- Regla definitiva de anticipación de vacaciones programadas (5 días es provisional).
- Reglas completas de emergencias de dos horas el mismo día y su relación con la consolidación.
- Tamaño máximo permitido de PDF.
- Datos exactos visibles en una verificación QR pública.
- Procedimiento normativo completo para acumulación/vencimiento de saldos históricos, más allá de la decisión de acumulación indicada por RRHH.
- Existencia de turnos nocturnos que crucen medianoche.

Ante cualquiera de estos puntos, el agente debe dejar la regla parametrizable o documentada como pendiente y solicitar decisión del responsable; no asumir una política institucional.

## 8. Instrucciones de trabajo para el agente

- Antes de implementar, revisar el modelo ER y los documentos funcionales entregados por el responsable del proyecto.
- Trabajar fase por fase y entregar al cierre de cada fase: código, migraciones, pruebas, instrucciones y resumen de decisiones.
- No saltar a la siguiente fase si la anterior no compila y no supera sus pruebas.
- No introducir microservicios ni tecnologías adicionales sin justificarlo.
- Validar reglas de autorización en el backend, no solo en la interfaz.
- Las importaciones masivas y la carga de saldos iniciales las ejecuta únicamente el `ADMIN`.
- Usar los valores confirmados de la escala CAS y no inventar otros.
- Usar transacciones para operaciones que afecten integridad o saldos.
- No borrar información histórica asociada a usuarios o movimientos.
- Mantener separadas las reglas confirmadas de las provisionales y pendientes.
- No implementar flujos de boletas en la Etapa 1; la regla de aprobación cruzada queda documentada para etapas posteriores.
- No cargar datos reales en entornos externos ni subir información personal al repositorio.

**Prioridad inmediata:** completar las Fases 1, 2 y 3, y luego continuar en orden con las Fases 4 a 7.
