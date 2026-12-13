import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateNewsDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  content: string;
}
