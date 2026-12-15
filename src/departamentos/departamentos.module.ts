import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DepartamentosController } from './departamentos.controller';
import { DepartamentosService } from './departamentos.service';

@Module({
  imports: [AuthModule],
  controllers: [DepartamentosController],
  providers: [DepartamentosService],
})
export class DepartamentosModule {}
