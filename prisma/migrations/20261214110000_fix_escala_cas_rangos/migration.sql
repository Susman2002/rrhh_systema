-- Corrige los límites superiores del catálogo CAS para que sean excluidos,
-- conforme al modelo de datos: (0,2), (2,5), (5,10), (10,NULL).
UPDATE "escala_cas"
SET "anios_hasta" = "anios_hasta" + 1
WHERE "anios_hasta" IN (1, 4, 9);
