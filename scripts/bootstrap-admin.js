const { PrismaClient } = require('@prisma/client');
const { Algorithm, hash } = require('@node-rs/argon2');

function required(name) {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Falta la variable de entorno ${name}`);
  }

  return value;
}

function optional(name) {
  const value = process.env[name]?.trim();
  return value || null;
}

async function main() {
  const prisma = new PrismaClient();

  try {
    const username = required('ADMIN_USERNAME');
    const password = required('ADMIN_PASSWORD');
    const ci = required('ADMIN_CI');
    const nombres = required('ADMIN_NOMBRES');
    const apellidos = required('ADMIN_APELLIDOS');
    const cargo = required('ADMIN_CARGO');
    const departamentoCodigo = required('ADMIN_DEPARTAMENTO_CODIGO');
    const departamentoNombre = required('ADMIN_DEPARTAMENTO_NOMBRE');
    const fechaIngresoTexto = required('ADMIN_FECHA_INGRESO');
    const email = optional('ADMIN_EMAIL');

    if (password.length < 12) {
      throw new Error('ADMIN_PASSWORD debe tener al menos 12 caracteres');
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaIngresoTexto)) {
      throw new Error('ADMIN_FECHA_INGRESO debe tener formato YYYY-MM-DD');
    }

    const fechaIngreso = new Date(`${fechaIngresoTexto}T00:00:00.000Z`);

    if (Number.isNaN(fechaIngreso.getTime())) {
      throw new Error('ADMIN_FECHA_INGRESO no es una fecha válida');
    }

    const existingUser = await prisma.usuario.findFirst({
      where: {
        OR: [
          { username: { equals: username, mode: 'insensitive' } },
          { ci },
          ...(email ? [{ email }] : []),
        ],
      },
      select: {
        id: true,
        username: true,
        ci: true,
        email: true,
      },
    });

    if (existingUser) {
      throw new Error(
        `Ya existe un usuario con username, CI o email coincidente (${existingUser.username})`,
      );
    }

    const roles = await prisma.rol.findMany({
      where: {
        codigo: {
          in: ['ADMIN', 'USER_APROBADOR'],
        },
        activo: true,
      },
      select: {
        id: true,
        codigo: true,
      },
    });

    if (roles.length !== 2) {
      throw new Error('No existen los roles ADMIN y USER_APROBADOR activos');
    }

    const passwordHash = await hash(password, {
      algorithm: Algorithm.Argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
      outputLen: 32,
    });

    const created = await prisma.$transaction(async (tx) => {
      let departamento = await tx.departamento.findUnique({
        where: { codigo: departamentoCodigo },
      });

      if (!departamento) {
        departamento = await tx.departamento.create({
          data: {
            codigo: departamentoCodigo,
            nombre: departamentoNombre,
          },
        });
      }

      const usuario = await tx.usuario.create({
        data: {
          username,
          ci,
          nombres,
          apellidos,
          cargo,
          email,
          departamento_id: departamento.id,
          fecha_ingreso: fechaIngreso,
          password_hash: passwordHash,
          debe_cambiar_password: false,
        },
      });

      await tx.usuario_rol.createMany({
        data: roles.map((rol) => ({
          usuario_id: usuario.id,
          rol_id: rol.id,
        })),
      });

      return {
        id: usuario.id,
        username: usuario.username,
        departamento: departamento.nombre,
        roles: roles.map((rol) => rol.codigo),
      };
    });

    console.log('Usuario ADMIN creado correctamente');
    console.log(JSON.stringify(created, null, 2));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
