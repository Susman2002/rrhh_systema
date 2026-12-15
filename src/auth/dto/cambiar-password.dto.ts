import { IsString, MaxLength, MinLength } from 'class-validator';
import { PASSWORD_MIN_LENGTH } from '../password';

export class CambiarPasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password_actual!: string;

  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(128)
  password_nueva!: string;
}
