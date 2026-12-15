import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { GestionesController } from './gestiones.controller';
import { GestionesService } from './gestiones.service';

@Module({
  imports: [AuthModule],
  controllers: [GestionesController],
  providers: [GestionesService],
})
export class GestionesModule {}
