-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "rol" (
    "id" SMALLINT NOT NULL,
    "codigo" VARCHAR(30) NOT NULL,
    "nombre" VARCHAR(80) NOT NULL,
    "descripcion" VARCHAR(255),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "rol_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuario" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "username" VARCHAR(50) NOT NULL,
    "ci" VARCHAR(20) NOT NULL,
    "nombres" VARCHAR(100) NOT NULL,
    "apellidos" VARCHAR(100) NOT NULL,
    "cargo" VARCHAR(120) NOT NULL,
    "email" VARCHAR(150),
    "departamento_id" UUID NOT NULL,
    "fecha_ingreso" DATE NOT NULL,
    "password_hash" TEXT NOT NULL,
    "debe_cambiar_password" BOOLEAN NOT NULL DEFAULT true,
    "intentos_fallidos" SMALLINT NOT NULL DEFAULT 0,
    "bloqueado_hasta" TIMESTAMPTZ(3),
    "ultimo_acceso_en" TIMESTAMPTZ(3),
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "eliminado_en" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuario_rol" (
    "usuario_id" UUID NOT NULL,
    "rol_id" SMALLINT NOT NULL,
    "asignado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "asignado_por" UUID,

    CONSTRAINT "usuario_rol_pkey" PRIMARY KEY ("usuario_id","rol_id")
);

-- CreateTable
CREATE TABLE "usuario_supervisor" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "usuario_id" UUID NOT NULL,
    "supervisor_id" UUID NOT NULL,
    "vigente_desde" DATE NOT NULL,
    "vigente_hasta" DATE,
    "asignado_por" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuario_supervisor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departamento" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "codigo" VARCHAR(20) NOT NULL,
    "nombre" VARCHAR(120) NOT NULL,
    "padre_id" UUID,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "departamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "horario" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "nombre" VARCHAR(80) NOT NULL,
    "hora_entrada" TIME(0) NOT NULL,
    "hora_salida" TIME(0) NOT NULL,
    "horas_jornada" DECIMAL(4,2) NOT NULL,
    "tolerancia_minutos" SMALLINT NOT NULL DEFAULT 5,
    "dias_laborables" SMALLINT[] DEFAULT ARRAY[]::SMALLINT[],
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "horario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuario_horario" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "usuario_id" UUID NOT NULL,
    "horario_id" UUID NOT NULL,
    "vigente_desde" DATE NOT NULL,
    "vigente_hasta" DATE,
    "asignado_por" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuario_horario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion" (
    "anio" SMALLINT NOT NULL,
    "nombre" VARCHAR(80) NOT NULL,
    "fecha_inicio" DATE NOT NULL,
    "fecha_fin" DATE NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT false,
    "cerrada" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "gestion_pkey" PRIMARY KEY ("anio")
);

-- CreateTable
CREATE TABLE "feriado" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "fecha" DATE NOT NULL,
    "descripcion" VARCHAR(150) NOT NULL,
    "ambito" VARCHAR(60) NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "feriado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "escala_cas" (
    "id" SMALLSERIAL NOT NULL,
    "nombre" VARCHAR(60) NOT NULL,
    "anios_desde" SMALLINT NOT NULL,
    "anios_hasta" SMALLINT,
    "dias_habiles_anio" SMALLINT NOT NULL,
    "devengo_mensual" DECIMAL(8,4) NOT NULL,
    "observacion" VARCHAR(255),
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "escala_cas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimiento_vacacion" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "usuario_id" UUID NOT NULL,
    "gestion" SMALLINT NOT NULL,
    "periodo_origen" SMALLINT,
    "periodo_destino" SMALLINT,
    "acumula" BOOLEAN,
    "bucket" VARCHAR(12) NOT NULL,
    "tipo" VARCHAR(25) NOT NULL,
    "dias" DECIMAL(8,4) NOT NULL,
    "mes_referencia" DATE,
    "boleta_id" UUID,
    "lote_id" UUID,
    "corrige_a" UUID,
    "observacion" VARCHAR(255),
    "fecha_movimiento" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" UUID,

    CONSTRAINT "movimiento_vacacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "importacion_lote" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tipo" VARCHAR(20) NOT NULL,
    "nombre_archivo" VARCHAR(255) NOT NULL,
    "hash_sha256" CHAR(64) NOT NULL,
    "estado" VARCHAR(12) NOT NULL,
    "total_filas" INTEGER NOT NULL,
    "filas_ok" INTEGER NOT NULL,
    "filas_error" INTEGER NOT NULL,
    "errores" JSONB,
    "creado_por" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aplicado_en" TIMESTAMPTZ(3),

    CONSTRAINT "importacion_lote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_token" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "usuario_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "emitido_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expira_en" TIMESTAMPTZ(3) NOT NULL,
    "revocado_en" TIMESTAMPTZ(3),
    "reemplazado_por" UUID,
    "ip" INET,
    "user_agent" VARCHAR(255),

    CONSTRAINT "refresh_token_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria" (
    "id" BIGSERIAL NOT NULL,
    "usuario_id" UUID,
    "entidad" VARCHAR(40) NOT NULL,
    "entidad_id" VARCHAR(64) NOT NULL,
    "accion" VARCHAR(30) NOT NULL,
    "datos_anteriores" JSONB,
    "datos_nuevos" JSONB,
    "ip" INET,
    "fecha_hora" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rol_codigo_key" ON "rol"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "usuario_username_key" ON "usuario"("username");

-- CreateIndex
CREATE UNIQUE INDEX "usuario_ci_key" ON "usuario"("ci");

-- CreateIndex
CREATE UNIQUE INDEX "usuario_email_key" ON "usuario"("email");

-- CreateIndex
CREATE INDEX "usuario_departamento_id_idx" ON "usuario"("departamento_id");

-- CreateIndex
CREATE INDEX "usuario_activo_idx" ON "usuario"("activo");

-- CreateIndex
CREATE INDEX "usuario_rol_rol_id_idx" ON "usuario_rol"("rol_id");

-- CreateIndex
CREATE INDEX "usuario_supervisor_usuario_id_idx" ON "usuario_supervisor"("usuario_id");

-- CreateIndex
CREATE INDEX "usuario_supervisor_supervisor_id_idx" ON "usuario_supervisor"("supervisor_id");

-- CreateIndex
CREATE UNIQUE INDEX "departamento_codigo_key" ON "departamento"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "departamento_nombre_key" ON "departamento"("nombre");

-- CreateIndex
CREATE INDEX "departamento_padre_id_idx" ON "departamento"("padre_id");

-- CreateIndex
CREATE UNIQUE INDEX "horario_nombre_key" ON "horario"("nombre");

-- CreateIndex
CREATE INDEX "usuario_horario_usuario_id_idx" ON "usuario_horario"("usuario_id");

-- CreateIndex
CREATE INDEX "usuario_horario_horario_id_idx" ON "usuario_horario"("horario_id");

-- CreateIndex
CREATE INDEX "feriado_fecha_idx" ON "feriado"("fecha");

-- CreateIndex
CREATE UNIQUE INDEX "feriado_fecha_ambito_key" ON "feriado"("fecha", "ambito");

-- CreateIndex
CREATE INDEX "escala_cas_activo_idx" ON "escala_cas"("activo");

-- CreateIndex
CREATE INDEX "movimiento_vacacion_usuario_id_gestion_bucket_idx" ON "movimiento_vacacion"("usuario_id", "gestion", "bucket");

-- CreateIndex
CREATE INDEX "movimiento_vacacion_lote_id_idx" ON "movimiento_vacacion"("lote_id");

-- CreateIndex
CREATE INDEX "movimiento_vacacion_fecha_movimiento_idx" ON "movimiento_vacacion"("fecha_movimiento");

-- CreateIndex
CREATE UNIQUE INDEX "importacion_lote_hash_sha256_key" ON "importacion_lote"("hash_sha256");

-- CreateIndex
CREATE INDEX "importacion_lote_estado_idx" ON "importacion_lote"("estado");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_token_token_hash_key" ON "refresh_token"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_token_usuario_id_idx" ON "refresh_token"("usuario_id");

-- CreateIndex
CREATE INDEX "auditoria_fecha_hora_idx" ON "auditoria"("fecha_hora");

-- CreateIndex
CREATE INDEX "auditoria_usuario_id_idx" ON "auditoria"("usuario_id");

-- CreateIndex
CREATE INDEX "auditoria_entidad_entidad_id_idx" ON "auditoria"("entidad", "entidad_id");

-- AddForeignKey
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_departamento_id_fkey" FOREIGN KEY ("departamento_id") REFERENCES "departamento"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuario_rol" ADD CONSTRAINT "usuario_rol_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuario_rol" ADD CONSTRAINT "usuario_rol_rol_id_fkey" FOREIGN KEY ("rol_id") REFERENCES "rol"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuario_supervisor" ADD CONSTRAINT "usuario_supervisor_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuario_supervisor" ADD CONSTRAINT "usuario_supervisor_supervisor_id_fkey" FOREIGN KEY ("supervisor_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departamento" ADD CONSTRAINT "departamento_padre_id_fkey" FOREIGN KEY ("padre_id") REFERENCES "departamento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuario_horario" ADD CONSTRAINT "usuario_horario_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usuario_horario" ADD CONSTRAINT "usuario_horario_horario_id_fkey" FOREIGN KEY ("horario_id") REFERENCES "horario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimiento_vacacion" ADD CONSTRAINT "movimiento_vacacion_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimiento_vacacion" ADD CONSTRAINT "movimiento_vacacion_gestion_fkey" FOREIGN KEY ("gestion") REFERENCES "gestion"("anio") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimiento_vacacion" ADD CONSTRAINT "movimiento_vacacion_periodo_origen_fkey" FOREIGN KEY ("periodo_origen") REFERENCES "gestion"("anio") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimiento_vacacion" ADD CONSTRAINT "movimiento_vacacion_periodo_destino_fkey" FOREIGN KEY ("periodo_destino") REFERENCES "gestion"("anio") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimiento_vacacion" ADD CONSTRAINT "movimiento_vacacion_lote_id_fkey" FOREIGN KEY ("lote_id") REFERENCES "importacion_lote"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimiento_vacacion" ADD CONSTRAINT "movimiento_vacacion_corrige_a_fkey" FOREIGN KEY ("corrige_a") REFERENCES "movimiento_vacacion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "importacion_lote" ADD CONSTRAINT "importacion_lote_creado_por_fkey" FOREIGN KEY ("creado_por") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_token" ADD CONSTRAINT "refresh_token_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_token" ADD CONSTRAINT "refresh_token_reemplazado_por_fkey" FOREIGN KEY ("reemplazado_por") REFERENCES "refresh_token"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ============================================================================
-- Restricciones avanzadas, integridad, inmutabilidad y datos semilla
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "horario" ALTER COLUMN "dias_laborables" SET NOT NULL;

-- FKs de trazabilidad (creado_por / asignado_por)
ALTER TABLE "departamento" ADD CONSTRAINT "departamento_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "usuario_rol" ADD CONSTRAINT "usuario_rol_asignado_por_fkey" FOREIGN KEY ("asignado_por") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "usuario_supervisor" ADD CONSTRAINT "usuario_supervisor_asignado_por_fkey" FOREIGN KEY ("asignado_por") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "horario" ADD CONSTRAINT "horario_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "usuario_horario" ADD CONSTRAINT "usuario_horario_asignado_por_fkey" FOREIGN KEY ("asignado_por") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "gestion" ADD CONSTRAINT "gestion_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "feriado" ADD CONSTRAINT "feriado_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "movimiento_vacacion" ADD CONSTRAINT "movimiento_vacacion_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Unicidad funcional y parcial
CREATE UNIQUE INDEX "usuario_username_lower_key" ON "usuario" (LOWER("username"));
CREATE UNIQUE INDEX "gestion_activa_unica" ON "gestion" ("activa") WHERE "activa" = true;
CREATE UNIQUE INDEX "usuario_supervisor_vigente_unica" ON "usuario_supervisor" ("usuario_id") WHERE "vigente_hasta" IS NULL;
CREATE UNIQUE INDEX "usuario_horario_vigente_unica" ON "usuario_horario" ("usuario_id") WHERE "vigente_hasta" IS NULL;
CREATE UNIQUE INDEX "escala_cas_rango_activo_unico" ON "escala_cas" ("anios_desde", COALESCE("anios_hasta", 32767)) WHERE "activo" = true;
CREATE UNIQUE INDEX "movimiento_vacacion_saldo_inicial_unico"
  ON "movimiento_vacacion" ("usuario_id", "gestion", "periodo_origen", "bucket")
  WHERE "tipo" = 'SALDO_INICIAL';

CREATE INDEX "movimiento_vacacion_corrige_a_idx" ON "movimiento_vacacion" ("corrige_a");
CREATE INDEX "refresh_token_expira_en_idx" ON "refresh_token" ("expira_en");

-- Vigencias sin solape
ALTER TABLE "usuario_supervisor" ADD CONSTRAINT "usuario_supervisor_vigencia_excl" EXCLUDE USING gist (
  "usuario_id" WITH =,
  (daterange("vigente_desde", COALESCE("vigente_hasta", 'infinity'::date), '[]')) WITH &&
);

ALTER TABLE "usuario_horario" ADD CONSTRAINT "usuario_horario_vigencia_excl" EXCLUDE USING gist (
  "usuario_id" WITH =,
  (daterange("vigente_desde", COALESCE("vigente_hasta", 'infinity'::date), '[]')) WITH &&
);

ALTER TABLE "escala_cas" ADD CONSTRAINT "escala_cas_rango_excl" EXCLUDE USING gist (
  (int4range("anios_desde", COALESCE("anios_hasta", 32767), '[)')) WITH &&
) WHERE ("activo" = true);

-- Restricciones de dominio
ALTER TABLE "rol" ADD CONSTRAINT "rol_codigo_chk" CHECK (length(btrim("codigo")) > 0);
ALTER TABLE "rol" ADD CONSTRAINT "rol_nombre_chk" CHECK (length(btrim("nombre")) > 0);

ALTER TABLE "departamento" ADD CONSTRAINT "departamento_padre_no_auto" CHECK ("padre_id" IS NULL OR "padre_id" <> "id");
ALTER TABLE "departamento" ADD CONSTRAINT "departamento_codigo_chk" CHECK (length(btrim("codigo")) > 0);
ALTER TABLE "departamento" ADD CONSTRAINT "departamento_nombre_chk" CHECK (length(btrim("nombre")) > 0);

ALTER TABLE "usuario" ADD CONSTRAINT "usuario_username_chk" CHECK (length(btrim("username")) > 0);
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_ci_chk" CHECK (length(btrim("ci")) > 0);
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_intentos_chk" CHECK ("intentos_fallidos" >= 0);

ALTER TABLE "usuario_supervisor" ADD CONSTRAINT "usuario_supervisor_no_auto" CHECK ("usuario_id" <> "supervisor_id");
ALTER TABLE "usuario_supervisor" ADD CONSTRAINT "usuario_supervisor_vigencia_chk" CHECK ("vigente_hasta" IS NULL OR "vigente_hasta" >= "vigente_desde");

ALTER TABLE "usuario_horario" ADD CONSTRAINT "usuario_horario_vigencia_chk" CHECK ("vigente_hasta" IS NULL OR "vigente_hasta" >= "vigente_desde");

ALTER TABLE "horario" ADD CONSTRAINT "horario_nombre_chk" CHECK (length(btrim("nombre")) > 0);
ALTER TABLE "horario" ADD CONSTRAINT "horario_dias_no_vacio_chk" CHECK (cardinality("dias_laborables") > 0);
ALTER TABLE "horario" ADD CONSTRAINT "horario_dias_rango_chk" CHECK ("dias_laborables" <@ ARRAY[1,2,3,4,5,6,7]::smallint[]);
ALTER TABLE "horario" ADD CONSTRAINT "horario_horas_chk" CHECK ("horas_jornada" > 0 AND "horas_jornada" <= 24);
ALTER TABLE "horario" ADD CONSTRAINT "horario_tolerancia_chk" CHECK ("tolerancia_minutos" >= 0);

ALTER TABLE "gestion" ADD CONSTRAINT "gestion_anio_chk" CHECK ("anio" > 0);
ALTER TABLE "gestion" ADD CONSTRAINT "gestion_nombre_chk" CHECK (length(btrim("nombre")) > 0);
ALTER TABLE "gestion" ADD CONSTRAINT "gestion_fechas_chk" CHECK ("fecha_fin" >= "fecha_inicio");
ALTER TABLE "gestion" ADD CONSTRAINT "gestion_estado_chk" CHECK (NOT ("activa" AND "cerrada"));

ALTER TABLE "feriado" ADD CONSTRAINT "feriado_descripcion_chk" CHECK (length(btrim("descripcion")) > 0);
ALTER TABLE "feriado" ADD CONSTRAINT "feriado_ambito_chk" CHECK (length(btrim("ambito")) > 0);

ALTER TABLE "escala_cas" ADD CONSTRAINT "escala_cas_nombre_chk" CHECK (length(btrim("nombre")) > 0);
ALTER TABLE "escala_cas" ADD CONSTRAINT "escala_cas_anios_chk" CHECK ("anios_desde" >= 0 AND ("anios_hasta" IS NULL OR "anios_hasta" >= "anios_desde"));
ALTER TABLE "escala_cas" ADD CONSTRAINT "escala_cas_dias_chk" CHECK ("dias_habiles_anio" > 0);
ALTER TABLE "escala_cas" ADD CONSTRAINT "escala_cas_devengo_chk" CHECK ("devengo_mensual" > 0);
ALTER TABLE "escala_cas" ADD CONSTRAINT "escala_cas_formula_chk" CHECK ("devengo_mensual" = round("dias_habiles_anio"::numeric / 12, 4));

ALTER TABLE "movimiento_vacacion" ADD CONSTRAINT "movimiento_vacacion_dias_chk" CHECK ("dias" <> 0);
ALTER TABLE "movimiento_vacacion" ADD CONSTRAINT "movimiento_vacacion_bucket_chk" CHECK ("bucket" IN ('DEVENGADO', 'CONSOLIDADO'));
ALTER TABLE "movimiento_vacacion" ADD CONSTRAINT "movimiento_vacacion_tipo_chk" CHECK ("tipo" IN ('DEVENGADO_MENSUAL', 'CONSOLIDACION_MENSUAL', 'CONSUMO_BOLETA', 'SALDO_INICIAL', 'CORRECCION'));
ALTER TABLE "movimiento_vacacion" ADD CONSTRAINT "movimiento_vacacion_saldo_inicial_chk" CHECK (
  "tipo" <> 'SALDO_INICIAL' OR (
    "dias" > 0
    AND "periodo_origen" IS NOT NULL
    AND "acumula" IS NOT NULL
    AND "boleta_id" IS NULL
    AND ("acumula" = false OR ("periodo_destino" IS NOT NULL AND "periodo_destino" > "periodo_origen"))
  )
);
ALTER TABLE "movimiento_vacacion" ADD CONSTRAINT "movimiento_vacacion_correccion_chk" CHECK (
  "tipo" <> 'CORRECCION' OR ("corrige_a" IS NOT NULL AND "observacion" IS NOT NULL)
);
ALTER TABLE "movimiento_vacacion" ADD CONSTRAINT "movimiento_vacacion_no_auto_correccion" CHECK ("corrige_a" IS NULL OR "corrige_a" <> "id");

ALTER TABLE "importacion_lote" ADD CONSTRAINT "importacion_lote_archivo_chk" CHECK (length(btrim("nombre_archivo")) > 0);
ALTER TABLE "importacion_lote" ADD CONSTRAINT "importacion_lote_tipo_chk" CHECK ("tipo" IN ('DEPARTAMENTOS', 'HORARIOS', 'USUARIOS', 'SUPERIORES', 'SALDOS'));
ALTER TABLE "importacion_lote" ADD CONSTRAINT "importacion_lote_estado_chk" CHECK ("estado" IN ('VALIDADO', 'APLICADO', 'FALLIDO'));
ALTER TABLE "importacion_lote" ADD CONSTRAINT "importacion_lote_conteos_chk" CHECK (
  "total_filas" >= 0
  AND "filas_ok" >= 0
  AND "filas_error" >= 0
  AND "total_filas" = "filas_ok" + "filas_error"
);

ALTER TABLE "refresh_token" ADD CONSTRAINT "refresh_token_fechas_chk" CHECK ("expira_en" > "emitido_en");
ALTER TABLE "refresh_token" ADD CONSTRAINT "refresh_token_no_auto_reemplazo" CHECK ("reemplazado_por" IS NULL OR "reemplazado_por" <> "id");

ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_entidad_chk" CHECK (length(btrim("entidad")) > 0);
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_entidad_id_chk" CHECK (length(btrim("entidad_id")) > 0);
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_accion_chk" CHECK (length(btrim("accion")) > 0);

-- Inmutabilidad de movimientos y auditoría
CREATE OR REPLACE FUNCTION "fn_solo_insercion"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'La tabla % es de solo inserción', TG_TABLE_NAME
    USING ERRCODE = 'P0001';
END;
$$;

CREATE TRIGGER "movimiento_vacacion_solo_insercion"
BEFORE UPDATE OR DELETE ON "movimiento_vacacion"
FOR EACH ROW EXECUTE FUNCTION "fn_solo_insercion"();

CREATE TRIGGER "auditoria_solo_insercion"
BEFORE UPDATE OR DELETE ON "auditoria"
FOR EACH ROW EXECUTE FUNCTION "fn_solo_insercion"();

CREATE TRIGGER "movimiento_vacacion_no_truncate"
BEFORE TRUNCATE ON "movimiento_vacacion"
FOR EACH STATEMENT EXECUTE FUNCTION "fn_solo_insercion"();

CREATE TRIGGER "auditoria_no_truncate"
BEFORE TRUNCATE ON "auditoria"
FOR EACH STATEMENT EXECUTE FUNCTION "fn_solo_insercion"();

-- Vista de saldos por usuario, gestión y bolsa
CREATE OR REPLACE VIEW "v_saldo_vacacion" AS
SELECT
  "usuario_id",
  "gestion",
  "bucket",
  SUM("dias") AS "dias"
FROM "movimiento_vacacion"
GROUP BY "usuario_id", "gestion", "bucket";

-- Roles base
INSERT INTO "rol" ("id", "codigo", "nombre", "descripcion", "activo", "created_at", "updated_at")
VALUES
  (1, 'USER', 'Funcionario', 'Acceso al panel personal', true, now(), now()),
  (2, 'USER_APROBADOR', 'Jefe inmediato', 'Aprobación de solicitudes de subordinados', true, now(), now()),
  (3, 'USER_RRHH', 'Personal de RRHH', 'Operación y administración de RRHH', true, now(), now()),
  (4, 'ADMIN', 'Administrador', 'Administración del sistema y del módulo RRHH', true, now(), now())
ON CONFLICT DO NOTHING;

-- Escala CAS confirmada para la Etapa 1
INSERT INTO "escala_cas" ("nombre", "anios_desde", "anios_hasta", "dias_habiles_anio", "devengo_mensual", "activo")
VALUES
  ('Menos de 2 años', 0, 1, 15, 1.2500, true),
  ('De 2 a menos de 5 años', 2, 4, 15, 1.2500, true),
  ('De 5 a menos de 10 años', 5, 9, 20, 1.6667, true),
  ('De 10 años o más', 10, NULL, 30, 2.5000, true)
ON CONFLICT DO NOTHING;
