import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { HealthController } from './health.controller';
import { PrismaModule } from './prisma.module';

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
  ],
  controllers: [HealthController],
})
export class AppModule {}
