import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PanelController } from '../panel.controller';
import { AuthController } from './auth.controller';
import { JwtAuthGuard, RolesGuard } from './auth.guards';
import { AuthService } from './auth.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const secret = configService.get<string>('JWT_ACCESS_SECRET');

        if (!secret || secret.length < 32) {
          throw new Error('JWT_ACCESS_SECRET debe tener al menos 32 caracteres');
        }

        return {
          secret,
          signOptions: {
            expiresIn: 15 * 60,
            issuer: 'rrhh-sistema',
            audience: 'rrhh-web',
          },
          verifyOptions: {
            issuer: 'rrhh-sistema',
            audience: 'rrhh-web',
          },
        };
      },
    }),
  ],
  controllers: [AuthController, PanelController],
  providers: [AuthService, JwtAuthGuard, RolesGuard],
  exports: [JwtModule, JwtAuthGuard, RolesGuard],
})
export class AuthModule {}
