-- Alinear las restricciones de importacion_lote con el flujo de la Fase 6:
-- tipos en minusculas, estados VALIDANDO/ERROR/APLICADO y conteos parciales
-- mientras el lote esta en validacion o contiene errores.

ALTER TABLE "importacion_lote" DROP CONSTRAINT IF EXISTS "importacion_lote_tipo_chk";
ALTER TABLE "importacion_lote" DROP CONSTRAINT IF EXISTS "importacion_lote_estado_chk";
ALTER TABLE "importacion_lote" DROP CONSTRAINT IF EXISTS "importacion_lote_conteos_chk";

ALTER TABLE "importacion_lote"
  ADD CONSTRAINT "importacion_lote_tipo_chk"
  CHECK ("tipo" IN ('departamentos', 'horarios', 'usuarios', 'superiores', 'saldos'));

ALTER TABLE "importacion_lote"
  ADD CONSTRAINT "importacion_lote_estado_chk"
  CHECK ("estado" IN ('VALIDANDO', 'ERROR', 'APLICADO'));

ALTER TABLE "importacion_lote"
  ADD CONSTRAINT "importacion_lote_conteos_chk"
  CHECK (
    "total_filas" >= 0
    AND "filas_ok" >= 0
    AND "filas_error" >= 0
    AND "filas_ok" <= "total_filas"
    AND "filas_error" <= "total_filas"
  );
