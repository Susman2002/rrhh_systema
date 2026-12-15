import {
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class ActualizarUsuarioDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  username?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  ci?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  nombres?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  apellidos?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  cargo?: string;

  @IsOptional()
  @IsString()
  @Matches(FECHA_REGEX, {
    message: 'fecha_ingreso debe tener formato YYYY-MM-DD',
  })
  fecha_ingreso?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(150)
  email?: string | null;

  @IsOptional()
  @IsUUID('4')
  departamento_id?: string;
}
