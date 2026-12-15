import { Prisma } from '@prisma/client';

type ClienteAuditoria = {
  auditoria: {
    create: (args: {
      data: Prisma.auditoriaUncheckedCreateInput;
    }) => Promise<unknown>;
  };
};

export type EntradaAuditoria = {
  usuario_id: string | null;
  entidad: string;
  entidad_id: string;
  accion: string;
  datos_anteriores?: Prisma.InputJsonValue;
  datos_nuevos?: Prisma.InputJsonValue;
  ip?: string | null;
};

export async function registrarAuditoria(
  cliente: ClienteAuditoria,
  entrada: EntradaAuditoria,
): Promise<void> {
  const data: Prisma.auditoriaUncheckedCreateInput = {
    usuario_id: entrada.usuario_id,
    entidad: entrada.entidad,
    entidad_id: entrada.entidad_id,
    accion: entrada.accion,
    ip: entrada.ip ?? null,
  };

  if (entrada.datos_anteriores !== undefined) {
    data.datos_anteriores = entrada.datos_anteriores;
  }

  if (entrada.datos_nuevos !== undefined) {
    data.datos_nuevos = entrada.datos_nuevos;
  }

  await cliente.auditoria.create({ data });
}

export function obtenerIpSolicitud(solicitud: {
  ip?: string;
  socket?: { remoteAddress?: string };
}): string | null {
  return solicitud.ip ?? solicitud.socket?.remoteAddress ?? null;
}
