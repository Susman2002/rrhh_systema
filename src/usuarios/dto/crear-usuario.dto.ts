import {
  ArrayUnique,
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ROLE_CODES, type RoleCode } from '../../auth/auth.types';

const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class CrearUsuarioDto {
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  username!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(20)
  ci!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  nombres!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  apellidos!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  cargo!: string;

  @IsString()
  @Matches(FECHA_REGEX, {
    message: 'fecha_ingreso debe tener formato YYYY-MM-DD',
  })
  fecha_ingreso!: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(150)
  email?: string | null;

  @IsUUID('4')
  departamento_id!: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(ROLE_CODES, { each: true })
  roles?: RoleCode[];
}
