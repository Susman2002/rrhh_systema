import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';
import type { SessionUser } from '../auth/auth.types';
import { obtenerIpSolicitud } from '../common/auditoria';
import { ActualizarRolesDto } from './dto/actualizar-roles.dto';
import { ActualizarUsuarioDto } from './dto/actualizar-usuario.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { EditarUsuariosLoteDto } from './dto/editar-usuarios-lote.dto';
import { UsuariosService } from './usuarios.service';

function parseBooleano(valor: string | undefined, campo: string): boolean | undefined {
  if (valor === undefined) {
    return undefined;
  }

  if (valor === 'true' || valor === '1') {
    return true;
  }

  if (valor === 'false' || valor === '0') {
    return false;
  }

  throw new BadRequestException(`${campo} debe ser true o false`);
}

@Controller('usuarios')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsuariosController {
  constructor(private readonly usuariosService: UsuariosService) {}

  @Get()
  @Roles('ADMIN', 'USER_RRHH')
  listar(
    @Query('busqueda') busqueda?: string,
    @Query('activo') activo?: string,
    @Query('departamento_id') departamentoId?: string,
    @Query('rol') rol?: string,
    @Query('incluir_eliminados') incluirEliminados?: string,
  ) {
    return this.usuariosService.listar({
      busqueda,
      activo: parseBooleano(activo, 'activo'),
      departamento_id: departamentoId,
      rol,
      incluir_eliminados: parseBooleano(incluirEliminados, 'incluir_eliminados'),
    });
  }

  @Get('roles')
  @Roles('ADMIN', 'USER_RRHH')
  listarRoles() {
    return this.usuariosService.listarRoles();
  }

  @Get(':id')
  @Roles('ADMIN', 'USER_RRHH')
  obtener(@Param('id', ParseUUIDPipe) id: string) {
    return this.usuariosService.obtener(id);
  }

  @Post()
  @Roles('ADMIN', 'USER_RRHH')
  crear(
    @Body() dto: CrearUsuarioDto,
    @CurrentUser() actor: SessionUser,
    @Req() request: Request,
  ) {
    return this.usuariosService.crear(dto, actor, obtenerIpSolicitud(request));
  }

  @Patch('lote')
  @Roles('ADMIN', 'USER_RRHH')
  editarLote(
    @Body() dto: EditarUsuariosLoteDto,
    @CurrentUser() actor: SessionUser,
    @Req() request: Request,
  ) {
    return this.usuariosService.editarLote(
      dto,
      actor,
      obtenerIpSolicitud(request),
    );
  }

  @Patch(':id')
  @Roles('ADMIN', 'USER_RRHH')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarUsuarioDto,
    @CurrentUser() actor: SessionUser,
    @Req() request: Request,
  ) {
    return this.usuariosService.actualizar(
      id,
      dto,
      actor,
      obtenerIpSolicitud(request),
    );
  }

  @Patch(':id/roles')
  @Roles('ADMIN')
  actualizarRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarRolesDto,
    @CurrentUser() actor: SessionUser,
    @Req() request: Request,
  ) {
    return this.usuariosService.actualizarRoles(
      id,
      dto,
      actor,
      obtenerIpSolicitud(request),
    );
  }

  @Patch(':id/desactivar')
  @Roles('ADMIN')
  desactivar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: SessionUser,
    @Req() request: Request,
  ) {
    return this.usuariosService.desactivar(
      id,
      actor,
      obtenerIpSolicitud(request),
    );
  }

  @Patch(':id/reactivar')
  @Roles('ADMIN')
  reactivar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: SessionUser,
    @Req() request: Request,
  ) {
    return this.usuariosService.reactivar(
      id,
      actor,
      obtenerIpSolicitud(request),
    );
  }

  @Delete(':id')
  @Roles('ADMIN')
  eliminar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: SessionUser,
    @Req() request: Request,
  ) {
    return this.usuariosService.eliminar(
      id,
      actor,
      obtenerIpSolicitud(request),
    );
  }

  @Post(':id/restablecer-password')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  restablecerPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: SessionUser,
    @Req() request: Request,
  ) {
    return this.usuariosService.restablecerPassword(
      id,
      actor,
      obtenerIpSolicitud(request),
    );
  }
}
