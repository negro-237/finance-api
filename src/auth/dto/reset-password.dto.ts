import { IsByteLength, IsString, Matches, MinLength } from 'class-validator';
import { ForgotPasswordDto } from './forgot-password.dto.js';

export class ResetPasswordDto extends ForgotPasswordDto {
  @IsString()
  @Matches(/^\d{6}$/)
  code: string;

  @IsString()
  @MinLength(8)
  @IsByteLength(8, 72)
  password: string;
}
