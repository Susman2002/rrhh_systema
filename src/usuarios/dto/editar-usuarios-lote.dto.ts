import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class EditarUsuariosLoteDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ArrayUnique()
  @IsUUID('4', { each: true })
  ids!: string[];

  @IsOptional()
  @IsUUID('4')
  departamento_id?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  cargo?: string;

  @IsOptional()
  @IsUUID('4')
  horario_id?: string;

  @IsOptional()
  @IsUUID('4')
  supervisor_id?: string;

  @IsOptional()
  @IsString()
  @Matches(FECHA_REGEX, {
    message: 'vigente_desde debe tener formato YYYY-MM-DD',
  })
  vigente_desde?: string;
}
