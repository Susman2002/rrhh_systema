# Modelo de datos: Etapa 1 (configuración, bases y saldos)

Fase 1 del plan de desarrollo: estructura de datos para el login, los usuarios, los departamentos, la supervisión, los horarios, la gestión anual, los feriados, las escalas CAS, los saldos iniciales y las cargas masivas. Se basa en el documento funcional (§5 y §12.2) y en los ajustes acordados el 13-12-2026. Ámbito: Bolivia; zona horaria de negocio `America/La_Paz`. Motor propuesto: PostgreSQL.

## 1. Alcance y decisiones de modelado

### 1.1 Tablas de la Etapa 1

| Tabla | Para qué sirve | Casos de uso |
| --- | --- | --- |
| `rol` | Los 4 roles definitivos del sistema | CU-01, CU-16 |
| `usuario` | Funcionarios: credenciales, departamento y fecha de ingreso | CU-01, CU-16 |
| `usuario_rol` | Roles de cada usuario (relación muchos a muchos) | CU-16 |
| `usuario_supervisor` | Historial de asignaciones de jefe inmediato | CU-16, CU-17 |
| `departamento` | Departamentos y su jerarquía opcional | CU-17 |
| `horario` | Definición de horarios: entrada, salida, jornada, tolerancia y días laborables | CU-18 |
| `usuario_horario` | Historial de horarios asignados a cada usuario | CU-16, CU-18 |
| `gestion` | Configuración de los ciclos o períodos administrativos anuales | CU-22 |
| `feriado` | Calendario oficial de fechas no laborables | CU-18 |
| `escala_cas` | Tramos de antigüedad con sus días de vacación al año | CU-29 (uso posterior) |
| `movimiento_vacacion` | Libro de saldos de vacaciones, de solo inserción | CU-22 |
| `importacion_lote` | Trazabilidad de cada carga desde Excel o CSV | Carga de datos |
| `refresh_token` | Sesiones renovables con rotación y revocación | CU-01 |
| `auditoria` | Registro inmutable de las acciones administrativas | CU-21 |

### 1.2 Fuera de esta etapa

Quedan para etapas posteriores: `boleta`, `adjunto`, `boleta_historial`, `reprogramacion_vacacion`, `notificacion`, `secuencia_correlativo` y `configuracion_normativa`. La columna `movimiento_vacacion.boleta_id` existe desde ahora, pero **sin clave foránea** hasta que se cree la tabla `boleta`.

### 1.3 Decisiones adoptadas

1. **Admin es el Jefe de RRHH.** Se modela con el rol `ADMIN` y, además, con el rol `USER_APROBADOR`, porque la aprobación formal es cruzada con el Director. El `ADMIN` es el único que puede aprobar o rechazar formalmente la boleta del Director, y el Director es el único que puede aprobar o rechazar formalmente la boleta del `ADMIN`. Debe existir al menos una cuenta activa con rol `USER_RRHH`; una cuenta `USER_RRHH` activa podrá recibir y aceptar todo tipo de solicitudes, incluidas las boletas del Director. El rol `ADMIN` no concede por sí mismo permisos operativos de RRHH.
2. **Escala CAS con 4 tramos y valores confirmados.** El ámbito es Bolivia. El umbral de 2 años corresponde al bono de antigüedad y **no cambia los días de vacación**. Los valores institucionales confirmados son 15/15/20/30 días hábiles al año y devengos mensuales de 1,2500/1,2500/1,6667/2,5000. No se deben inventar otros valores, beneficios ni fórmulas.
3. **Saldos de solo inserción.** Un saldo no se edita ni se borra; si hay un error se registra un movimiento compensatorio que apunta al original.
4. **Horarios con historial y días laborables.** Cambiar el horario de un funcionario cierra la asignación anterior y abre otra; no se sobrescribe. Cada horario define los días de la semana en que aplica.
5. **Baja lógica.** Un usuario no se elimina: se marca `eliminado_en`, y se conservan sus movimientos y su historial.
6. **Identificadores y fechas.** Claves UUID en las tablas de negocio, fechas y horas con zona horaria (`TIMESTAMPTZ`, almacenadas en UTC) y días de vacación como `NUMERIC(8,4)`. Las fechas de negocio se interpretan en `America/La_Paz`.
7. **Gestión anual configurable.** La gestión anual es el ciclo o período administrativo que se repite cada año. Se administra en la tabla `gestion` con año, nombre, fecha de inicio, fecha de fin y estado. Los movimientos de vacaciones y los saldos iniciales referencian la gestión correspondiente.
8. **Supervisión con historial.** El jefe inmediato se registra en `usuario_supervisor` con fecha de vigencia. Solo puede existir una asignación abierta por usuario y el superior actual se obtiene de esa asignación. El Director es el único usuario activo sin superior, una vez completada la jerarquía.
9. **Feriados y calendario dentro de la Etapa 1.** La tabla `feriado` forma parte de esta etapa. El cálculo de días hábiles excluye los días no laborables del horario asignado y los feriados activos que correspondan.
10. **Autenticación híbrida.** El access token es un JWT Bearer de 15 minutos. El refresh token viaja en una cookie `HttpOnly`, `Secure` y `SameSite`, dura 7 días y rota en cada renovación. En la base solo se guarda su hash. Tras 5 intentos fallidos se aplica un bloqueo progresivo de 10 minutos.
11. **Cargas masivas exclusivas del ADMIN.** Las importaciones de departamentos, horarios, usuarios, superiores y saldos históricos las ejecuta únicamente el `ADMIN`, con validación previa, resumen y auditoría.

## 2. Diagrama entidad-relación

Cada línea une una clave primaria con su clave foránea; **1** marca el lado uno y **N** el lado muchos. Las relaciones de una tabla consigo misma (`departamento.padre_id`, `movimiento_vacacion.corrige_a`, `refresh_token.reemplazado_por`) se indican en los campos de cada tabla.

&#91;embedded content: Modelo de datos Etapa 1 · 14 tablas, relaciones principales dibujadas\]

`usuario` concentra casi todas las relaciones. `feriado` y `escala_cas` quedan aparte porque no dependen de una clave foránea; `gestion` se referencia desde los movimientos de vacaciones.

## 3. Relaciones y cardinalidades

| Relación | Cardinalidad | Clave foránea | Observaciones |
| --- | --- | --- | --- |
| `rol` con `usuario_rol` | 1 a N | `usuario_rol.rol_id` | Un rol lo tienen muchos usuarios. |
| `usuario` con `usuario_rol` | 1 a N | `usuario_rol.usuario_id` | Un usuario puede tener varios roles, por ejemplo `ADMIN` y `USER_APROBADOR`. |
| `usuario` con `usuario_supervisor` (titular) | 1 a N | `usuario_supervisor.usuario_id` | Un usuario acumula asignaciones de superior a lo largo del tiempo. |
| `usuario` con `usuario_supervisor` (supervisor) | 1 a N | `usuario_supervisor.supervisor_id` | Un jefe puede supervisar a varios usuarios. |
| `departamento` con `usuario` | 1 a N | `usuario.departamento_id` | Todo usuario pertenece a un departamento. |
| `departamento` consigo mismo | 1 a N | `departamento.padre_id` | Jerarquía opcional, sin ciclos. |
| `usuario` con `usuario_horario` | 1 a N | `usuario_horario.usuario_id` | Un usuario acumula asignaciones a lo largo del tiempo. |
| `horario` con `usuario_horario` | 1 a N | `usuario_horario.horario_id` | Un horario lo usan muchos usuarios. |
| `gestion` con `movimiento_vacacion` (gestión) | 1 a N | `movimiento_vacacion.gestion` | Año o ciclo al que pertenece el movimiento. |
| `gestion` con `movimiento_vacacion` (período de origen) | 1 a N | `movimiento_vacacion.periodo_origen` | Opcional; obligatorio en los saldos iniciales. |
| `gestion` con `movimiento_vacacion` (período de destino) | 1 a N | `movimiento_vacacion.periodo_destino` | Opcional; obligatorio cuando el saldo se acumula. |
| `usuario` con `movimiento_vacacion` | 1 a N | `movimiento_vacacion.usuario_id` | El saldo es la suma de sus movimientos. |
| `importacion_lote` con `movimiento_vacacion` | 1 a N | `movimiento_vacacion.lote_id` | Opcional: solo si el saldo vino de una carga. |
| `movimiento_vacacion` consigo mismo | 1 a N | `movimiento_vacacion.corrige_a` | Un movimiento compensatorio apunta al original que corrige. |
| `usuario` con `refresh_token` | 1 a N | `refresh_token.usuario_id` | Un usuario puede tener varias sesiones renovables. |
| `refresh_token` consigo mismo | 1 a N | `refresh_token.reemplazado_por` | Encadena la rotación de tokens. |
| `usuario` con `auditoria` | 1 a N | `auditoria.usuario_id` | Es nulo cuando la acción la hace el sistema. |
| `usuario` con `importacion_lote` | 1 a N | `importacion_lote.creado_por` | Quién ejecutó la carga; debe ser `ADMIN`. |
| `feriado` | Sin clave foránea | — | Se aplica por fecha y ámbito al calendario laboral. |
| `escala_cas` | Sin clave foránea | — | El tramo se calcula por antigüedad a partir de `usuario.fecha_ingreso`. |

Los campos `created_by` y `asignado_por` de varias tablas también apuntan a `usuario`; no se dibujan para no saturar el diagrama.

## 4. Diccionario de datos

### 4.1 rol

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | SMALLINT | PK, identidad | Identificador. |
| `codigo` | VARCHAR(30) | NOT NULL, único | `USER`, `USER_APROBADOR`, `USER_RRHH`, `ADMIN`. |
| `nombre` | VARCHAR(60) | NOT NULL | Nombre visible. |
| `descripcion` | VARCHAR(255) | Nulo | Para qué sirve el rol. |

### 4.2 usuario

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | UUID | PK | Identificador. |
| `username` | VARCHAR(50) | NOT NULL, único sin distinguir mayúsculas | Usuario de acceso, por ejemplo `rnavia`. |
| `ci` | VARCHAR(20) | NOT NULL, único | Cédula de identidad (Bolivia). |
| `nombres` | VARCHAR(100) | NOT NULL |  |
| `apellidos` | VARCHAR(100) | NOT NULL |  |
| `cargo` | VARCHAR(120) | NOT NULL | Cargo del funcionario. |
| `email` | VARCHAR(150) | Nulo, único si existe | Opcional; reservado para notificaciones por correo futuras. |
| `departamento_id` | UUID | NOT NULL, FK `departamento` | Departamento al que pertenece. |
| `fecha_ingreso` | DATE | NOT NULL | Base del cálculo de antigüedad. |
| `password_hash` | TEXT | NOT NULL | Hash de la contraseña (nunca en claro). |
| `debe_cambiar_password` | BOOLEAN | NOT NULL, por defecto verdadero | Obliga a cambiar la contraseña temporal. |
| `intentos_fallidos` | SMALLINT | NOT NULL, por defecto 0 | Para el bloqueo progresivo por intentos. |
| `bloqueado_hasta` | TIMESTAMPTZ | Nulo | Fin del bloqueo temporal de 10 minutos. |
| `ultimo_acceso_en` | TIMESTAMPTZ | Nulo | Último ingreso correcto. |
| `activo` | BOOLEAN | NOT NULL, por defecto verdadero | Habilitado para ingresar. |
| `eliminado_en` | TIMESTAMPTZ | Nulo | Baja lógica. |
| `created_at`, `updated_at` | TIMESTAMPTZ | NOT NULL | Control de cambios. |
| `created_by` | UUID | FK `usuario`, nulo | Quién lo creó. Nulo en el primer administrador. |

El superior inmediato no se almacena en esta tabla; se obtiene de `usuario_supervisor`.

### 4.3 usuario\_rol

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `usuario_id` | UUID | PK compuesta, FK `usuario` |  |
| `rol_id` | SMALLINT | PK compuesta, FK `rol` |  |
| `asignado_en` | TIMESTAMPTZ | NOT NULL | Cuándo se asignó. |
| `asignado_por` | UUID | FK `usuario`, nulo | Quién lo asignó. |

### 4.4 usuario\_supervisor

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | UUID | PK |  |
| `usuario_id` | UUID | NOT NULL, FK `usuario` | Funcionario supervisado. |
| `supervisor_id` | UUID | NOT NULL, FK `usuario`, distinto de `usuario_id` | Jefe inmediato. |
| `vigente_desde` | DATE | NOT NULL | Inicio de la asignación. |
| `vigente_hasta` | DATE | Nulo, posterior a `vigente_desde` | Nulo mientras la asignación siga abierta. |
| `asignado_por` | UUID | FK `usuario`, nulo | Quién registró la asignación. |
| `created_at` | TIMESTAMPTZ | NOT NULL |  |

Restricciones de integridad:

- Un usuario no puede ser su propio supervisor.
- Solo puede existir una asignación abierta (`vigente_hasta IS NULL`) por usuario.
- Las asignaciones de un mismo usuario **no pueden solaparse en fechas**.
- El `supervisor_id` debe tener el rol `USER_APROBADOR`, estar activo y no formar ciclos en la cadena de superiores; lo valida la aplicación.
- El Director es el único usuario activo sin asignación abierta, una vez completada la jerarquía.

### 4.5 departamento

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | UUID | PK |  |
| `codigo` | VARCHAR(20) | NOT NULL, único | Código corto, útil para las cargas desde Excel. |
| `nombre` | VARCHAR(120) | NOT NULL, único |  |
| `padre_id` | UUID | FK `departamento`, distinto de `id` | Departamento superior, opcional. |
| `activo` | BOOLEAN | NOT NULL, por defecto verdadero |  |
| `created_at`, `updated_at` | TIMESTAMPTZ | NOT NULL |  |
| `created_by` | UUID | FK `usuario`, nulo |  |

### 4.6 horario

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | UUID | PK |  |
| `nombre` | VARCHAR(80) | NOT NULL, único | Por ejemplo “Administrativo 08:00-16:00”. |
| `hora_entrada` | TIME | NOT NULL |  |
| `hora_salida` | TIME | NOT NULL, posterior a la entrada |  |
| `horas_jornada` | NUMERIC(4,2) | NOT NULL, mayor que 0, por defecto 8 | En la v1 todos tienen jornada de 8 horas. |
| `tolerancia_minutos` | SMALLINT | NOT NULL, entre 0 y 60, por defecto 5 |  |
| `dias_laborables` | SMALLINT[] | NOT NULL, arreglo no vacío, cada valor entre 1 y 7 | Días ISO de la semana en que aplica: 1=lunes, 2=martes, 3=miércoles, 4=jueves, 5=viernes, 6=sábado, 7=domingo. |
| `activo` | BOOLEAN | NOT NULL, por defecto verdadero |  |
| `created_at`, `updated_at` | TIMESTAMPTZ | NOT NULL |  |
| `created_by` | UUID | FK `usuario`, nulo |  |

La v1 asume jornada diurna. Si la institución requiere turnos nocturnos que crucen medianoche, se ajustará la restricción de `hora_salida`; queda como punto pendiente. La vigencia de la asignación se controla mediante `usuario_horario`; el catálogo `horario` no tiene vigencia propia en esta etapa.

### 4.7 usuario\_horario

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | UUID | PK |  |
| `usuario_id` | UUID | NOT NULL, FK `usuario` |  |
| `horario_id` | UUID | NOT NULL, FK `horario` |  |
| `vigente_desde` | DATE | NOT NULL | Inicio de la asignación. |
| `vigente_hasta` | DATE | Nulo, posterior a `vigente_desde` | Nulo mientras la asignación siga vigente. |
| `asignado_por` | UUID | FK `usuario`, nulo |  |
| `created_at` | TIMESTAMPTZ | NOT NULL |  |

Restricción de integridad: las asignaciones de un mismo usuario **no pueden solaparse en fechas**.

### 4.8 gestion

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `anio` | SMALLINT | PK, entre 2000 y 2100 | Año o código de la gestión. |
| `nombre` | VARCHAR(80) | NOT NULL | Nombre visible del ciclo administrativo. |
| `fecha_inicio` | DATE | NOT NULL | Inicio del ciclo. |
| `fecha_fin` | DATE | NOT NULL, posterior a `fecha_inicio` | Fin del ciclo. |
| `activa` | BOOLEAN | NOT NULL, por defecto falso | Solo una gestión puede estar activa; lo valida la aplicación. |
| `cerrada` | BOOLEAN | NOT NULL, por defecto falso | Indica que el ciclo fue cerrado. |
| `created_at`, `updated_at` | TIMESTAMPTZ | NOT NULL |  |
| `created_by` | UUID | FK `usuario`, nulo |  |

### 4.9 feriado

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | UUID | PK |  |
| `fecha` | DATE | NOT NULL | Fecha no laborable. |
| `descripcion` | VARCHAR(150) | NOT NULL | Motivo o nombre del feriado. |
| `ambito` | VARCHAR(60) | NOT NULL | Ámbito de aplicación (nacional, departamental, institucional u otro definido por la institución). |
| `activo` | BOOLEAN | NOT NULL, por defecto verdadero | Solo los feriados activos se excluyen del cálculo de días hábiles. |
| `created_at`, `updated_at` | TIMESTAMPTZ | NOT NULL |  |
| `created_by` | UUID | FK `usuario`, nulo |  |

Restricción de integridad: no puede repetirse la misma combinación de `fecha` y `ambito`.

### 4.10 escala\_cas

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | SMALLINT | PK, identidad |  |
| `nombre` | VARCHAR(60) | NOT NULL | Nombre visible del tramo. |
| `anios_desde` | SMALLINT | NOT NULL, mayor o igual a 0 | Años cumplidos, límite inferior incluido. |
| `anios_hasta` | SMALLINT | Nulo, mayor que `anios_desde` | Límite superior excluido; nulo significa sin tope. |
| `dias_habiles_anio` | SMALLINT | NOT NULL, mayor que 0 | Días hábiles de vacación por año. |
| `devengo_mensual` | NUMERIC(8,4) | NOT NULL | Debe ser igual a `dias_habiles_anio / 12` redondeado a 4 decimales. |
| `observacion` | VARCHAR(255) | Nulo |  |
| `activo` | BOOLEAN | NOT NULL, por defecto verdadero |  |

Restricción de integridad: los tramos activos **no pueden solaparse**.

### 4.11 movimiento\_vacacion

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | UUID | PK |  |
| `usuario_id` | UUID | NOT NULL, FK `usuario` |  |
| `gestion` | SMALLINT | NOT NULL, FK `gestion.anio` | Ciclo administrativo al que pertenece el movimiento. |
| `periodo_origen` | SMALLINT | Nulo, FK `gestion.anio` | Período de origen del saldo histórico; obligatorio en `SALDO_INICIAL`. |
| `periodo_destino` | SMALLINT | Nulo, FK `gestion.anio` | Período de destino; obligatorio cuando `acumula` es verdadero. |
| `acumula` | BOOLEAN | Nulo | Decisión de acumulación; obligatorio en `SALDO_INICIAL`. |
| `bucket` | VARCHAR(12) | `DEVENGADO` o `CONSOLIDADO` | Bolsa afectada; separa los saldos disponibles (`DEVENGADO`) de los acumulados (`CONSOLIDADO`) según la regla institucional. |
| `tipo` | VARCHAR(25) | `DEVENGADO_MENSUAL`, `CONSOLIDACION_MENSUAL`, `CONSUMO_BOLETA`, `SALDO_INICIAL` o `CORRECCION` | Origen del movimiento. |
| `dias` | NUMERIC(8,4) | NOT NULL, distinto de 0 | Días con signo. |
| `mes_referencia` | DATE | Nulo | Primer día del mes al que corresponde. |
| `boleta_id` | UUID | Nulo, **sin FK por ahora** | Boleta asociada; se enlaza cuando exista la tabla. |
| `lote_id` | UUID | FK `importacion_lote`, nulo | Carga de la que proviene. |
| `corrige_a` | UUID | FK `movimiento_vacacion`, nulo | Movimiento que este corrige. |
| `observacion` | VARCHAR(255) | Obligatoria en `CORRECCION` y si `corrige_a` no es nulo |  |
| `fecha_movimiento` | TIMESTAMPTZ | NOT NULL |  |
| `created_by` | UUID | FK `usuario`, nulo | Responsable del movimiento. |

Restricciones de integridad:

- **Solo inserción:** la base de datos rechaza `UPDATE` y `DELETE` sobre esta tabla.
- **Un saldo inicial original** por usuario, gestión de destino, período de origen y bolsa; las correcciones son movimientos `CORRECCION` con `corrige_a` y observación.
- Un `SALDO_INICIAL` no puede tener `boleta_id`, debe indicar `periodo_origen` y `acumula`. Si `acumula` es verdadero, debe indicar `periodo_destino`, que debe ser posterior al período de origen.
- Un `CORRECCION` debe indicar `corrige_a` y `observacion`.
- La carga inicial no se calcula ni se inventa: usa los valores previamente validados por RRHH.

El saldo de un funcionario no se guarda: se obtiene con la vista `v_saldo_vacacion`, que suma `dias` agrupando por usuario, gestión y bolsa.

### 4.12 importacion\_lote

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | UUID | PK |  |
| `tipo` | VARCHAR(20) | `DEPARTAMENTOS`, `HORARIOS`, `USUARIOS`, `SUPERIORES` o `SALDOS` | Qué se cargó. |
| `nombre_archivo` | VARCHAR(255) | NOT NULL |  |
| `hash_sha256` | CHAR(64) | NOT NULL, único | Evita aplicar dos veces el mismo archivo. |
| `estado` | VARCHAR(12) | `VALIDADO`, `APLICADO` o `FALLIDO` |  |
| `total_filas` | INTEGER | NOT NULL |  |
| `filas_ok` | INTEGER | NOT NULL |  |
| `filas_error` | INTEGER | NOT NULL |  |
| `errores` | JSONB | Nulo | Lista de errores por fila y columna. |
| `creado_por` | UUID | NOT NULL, FK `usuario` | Quién ejecutó la carga; debe ser `ADMIN`. |
| `created_at` | TIMESTAMPTZ | NOT NULL |  |
| `aplicado_en` | TIMESTAMPTZ | Nulo |  |

La aplicación valida el archivo antes de aplicarlo, guarda el resumen y audita la operación. Solo el `ADMIN` puede ejecutar importaciones. La carga de `USUARIOS` puede incluir la asignación de roles validada.

### 4.13 refresh\_token

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | UUID | PK |  |
| `usuario_id` | UUID | NOT NULL, FK `usuario` | Titular de la sesión. |
| `token_hash` | CHAR(64) | NOT NULL, único | Hash SHA-256 del refresh token; nunca se guarda el token en claro. |
| `emitido_en` | TIMESTAMPTZ | NOT NULL | Momento de emisión. |
| `expira_en` | TIMESTAMPTZ | NOT NULL, posterior a `emitido_en` | Vencimiento (7 días). |
| `revocado_en` | TIMESTAMPTZ | Nulo | Revocación por rotación, cierre de sesión o seguridad. |
| `reemplazado_por` | UUID | FK `refresh_token`, nulo | Token que sustituyó a este durante la rotación. |
| `ip` | INET | Nulo |  |
| `user_agent` | VARCHAR(255) | Nulo |  |

Reglas de rotación:

- En cada renovación se marca el token actual como revocado y se crea uno nuevo enlazado con `reemplazado_por`.
- Si se detecta la reutilización de un token revocado, la aplicación revoca los tokens activos del usuario.
- El cierre de sesión revoca el refresh token.
- El refresh token viaja únicamente en cookie `HttpOnly`, `Secure` y `SameSite`.

### 4.14 auditoria

| Campo | Tipo | Restricciones | Descripción |
| --- | --- | --- | --- |
| `id` | BIGINT | PK, identidad |  |
| `usuario_id` | UUID | FK `usuario`, nulo | Quién actuó; nulo si fue el sistema. |
| `entidad` | VARCHAR(40) | NOT NULL | Tabla afectada. |
| `entidad_id` | VARCHAR(64) | NOT NULL | Registro afectado. |
| `accion` | VARCHAR(30) | NOT NULL | Por ejemplo `CREAR`, `MODIFICAR`, `BAJA`, `ASIGNAR_ROL`, `CAMBIAR_SUPERIOR`, `CARGAR_SALDO`, `IMPORTAR`, `LOGIN`, `LOGOUT`, `REFRESH`. |
| `datos_anteriores` | JSONB | Nulo | Estado previo. |
| `datos_nuevos` | JSONB | Nulo | Estado posterior. |
| `ip` | INET | Nulo |  |
| `fecha_hora` | TIMESTAMPTZ | NOT NULL |  |

La base de datos rechaza `UPDATE` y `DELETE` sobre esta tabla.

## 5. Reglas que valida la aplicación

Estas reglas no caben en una restricción simple de la base de datos y las valida el código:

1. **Superior válido:** debe tener el rol `USER_APROBADOR`, estar activo, no ser el propio usuario y no formar un ciclo en la cadena de superiores.
2. **Un solo Director:** solo un usuario activo puede quedar sin superior, una vez completada la jerarquía. Todos los demás usuarios activos deben tener una asignación abierta en `usuario_supervisor`.
3. **Departamento padre sin ciclos.**
4. **Baja lógica:** un usuario dado de baja no puede ingresar ni ser superior de otro.
5. **Horario v1:** la jornada es de 8 horas para todos y los días laborables deben ser valores ISO entre 1 y 7.
6. **Escala por antigüedad:** se calcula con **años cumplidos** desde `fecha_ingreso`; el tramo es el que cumple `anios_desde <= años < anios_hasta`. Se usan los valores confirmados de 15/15/20/30 días y sus devengos.
7. **Contraseña temporal:** al crear o importar un usuario se genera una contraseña aleatoria y se obliga a cambiarla en el primer ingreso.
8. **Auditoría:** toda alta, cambio, asignación de rol, cambio de superior, importación y carga de saldos deja un registro.
9. **Gestión anual:** solo una gestión puede estar activa; las fechas deben ser coherentes y el cierre debe ser una acción controlada.
10. **Feriados:** no se repite la misma combinación de fecha y ámbito; solo los feriados activos afectan el cálculo de días hábiles.
11. **Importaciones:** solo el `ADMIN` puede ejecutarlas; se valida el archivo antes de aplicar, no se reaplica un archivo con el mismo hash y se genera un resumen.
12. **Autenticación:** access token de 15 minutos; refresh token de 7 días con rotación y hash persistido; bloqueo progresivo de 10 minutos tras 5 intentos fallidos; el access token se mantiene en memoria y no en almacenamiento persistente del navegador.
13. **Saldos iniciales:** se registran con período de origen, decisión de acumulación, período de destino cuando corresponda, responsable, fecha y lote de importación cuando aplique. Las correcciones se hacen con movimientos compensatorios, nunca editando el original.
14. **Cuentas RRHH:** no se puede desactivar ni eliminar lógicamente la última cuenta activa con rol `USER_RRHH`. Una cuenta `USER_RRHH` activa podrá recibir y aceptar todo tipo de solicitudes, incluidas las boletas del Director.
15. **Aprobación cruzada:** el `ADMIN` es el único que aprueba o rechaza la boleta del Director, y el Director es el único que aprueba o rechaza la boleta del `ADMIN`. Ninguna otra cuenta puede realizar esas aprobaciones.

## 6. Datos semilla

### 6.1 Roles

| Código | Nombre | Quién lo tiene |
| --- | --- | --- |
| `USER` | Funcionario | Todos los funcionarios |
| `USER_APROBADOR` | Aprobador | Jefes de departamento, Director y Jefe de RRHH |
| `USER_RRHH` | Personal de RRHH | Personal que opera y consolida boletas; puede aprobar o rechazar la solicitud que le corresponda |
| `ADMIN` | Administrador | Jefe de RRHH |

### 6.2 Escala CAS

Ámbito: Bolivia. Valores institucionales confirmados.

| Tramo | Años cumplidos | Días hábiles al año | Devengo mensual |
| --- | --- | --- | --- |
| Menos de 2 años | 0 a menos de 2 | 15 | 1,2500 |
| De 2 a menos de 5 años | 2 a menos de 5 | 15 | 1,2500 |
| De 5 a menos de 10 años | 5 a menos de 10 | 20 | 1,6667 |
| 10 años o más | 10 en adelante | 30 | 2,5000 |

### 6.3 Administrador inicial

Un usuario con los roles `ADMIN` y `USER_APROBADOR` (el Jefe de RRHH), creado por el proceso de semilla con una contraseña temporal tomada del entorno y la obligación de cambiarla en el primer ingreso.

### 6.4 Gestión y feriados iniciales

La gestión anual se configura desde la aplicación; la semilla no fija fechas de gestión. Tampoco se cargan feriados por semilla: se registran o importan desde el calendario oficial aprobado por la institución.

## 7. Puntos a confirmar
No tenemos la informacion completa del sistema lo dejamos pendiente.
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
- Procedimiento normativo completo para acumulación y vencimiento de saldos históricos.
- Existencia de turnos nocturnos que crucen medianoche.
