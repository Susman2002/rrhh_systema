import {
  BadRequestException,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';
import type { SessionUser } from '../auth/auth.types';
import { obtenerIpSolicitud } from '../common/auditoria';
import { MAX_BYTES_IMPORTACION } from './importaciones.parser';
import { ImportacionesService } from './importaciones.service';
import type { ArchivoSubido } from './importaciones.types';

@Controller('importaciones')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class ImportacionesController {
  constructor(private readonly importacionesService: ImportacionesService) {}

  @Get()
  listar(@Query('tipo') tipo?: string) {
    return this.importacionesService.listar(tipo);
  }

  @Get(':id')
  obtener(@Param('id', ParseUUIDPipe) id: string) {
    return this.importacionesService.obtener(id);
  }

  @Post(':tipo')
  @UseInterceptors(
    FileInterceptor('archivo', {
      limits: {
        fileSize: MAX_BYTES_IMPORTACION,
      },
    }),
  )
  importar(
    @Param('tipo') tipo: string,
    @UploadedFile() archivo: ArchivoSubido | undefined,
    @CurrentUser() actor: SessionUser,
    @Req() request: Request,
  ) {
    if (!archivo) {
      throw new BadRequestException('Debes adjuntar un archivo CSV o XLSX');
    }

    return this.importacionesService.importar(
      tipo,
      archivo,
      actor,
      obtenerIpSolicitud(request),
    );
  }
}
