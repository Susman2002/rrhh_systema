import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { CalendarioModule } from './calendario/calendario.module';
import { DepartamentosModule } from './departamentos/departamentos.module';
import { EscalasModule } from './escalas/escalas.module';
import { FeriadosModule } from './feriados/feriados.module';
import { GestionesModule } from './gestiones/gestiones.module';
import { HealthController } from './health.controller';
import { HorariosModule } from './horarios/horarios.module';
import { ImportacionesModule } from './importaciones/importaciones.module';
import { JerarquiaModule } from './jerarquia/jerarquia.module';
import { PrismaModule } from './prisma.module';
import { UsuariosModule } from './usuarios/usuarios.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (config) => {
        const secret = config.JWT_ACCESS_SECRET;

        if (typeof secret !== 'string' || secret.length < 32) {
          throw new Error('JWT_ACCESS_SECRET debe tener al menos 32 caracteres');
        }

        return config;
      },
    }),
    PrismaModule,
    AuthModule,
    DepartamentosModule,
    JerarquiaModule,
    HorariosModule,
    GestionesModule,
    FeriadosModule,
    EscalasModule,
    CalendarioModule,
    UsuariosModule,
    ImportacionesModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
