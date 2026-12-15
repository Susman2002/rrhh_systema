import { IsOptional, IsString, IsUUID, Matches } from 'class-validator';

export class AsignarHorarioDto {
  @IsUUID('4')
  usuario_id!: string;

  @IsUUID('4')
  horario_id!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'vigente_desde debe tener formato YYYY-MM-DD',
  })
  vigente_desde?: string;
}
