import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SendEmailDto {
  @ApiProperty({ description: 'Recipient email address' })
  @IsEmail()
  to!: string;

  @ApiPropertyOptional({ description: 'Email subject line' })
  @IsOptional()
  @IsString()
  @MaxLength(250)
  subject?: string;

  @ApiPropertyOptional({ description: 'HTML body content' })
  @IsOptional()
  @IsString()
  @MaxLength(200_000)
  html?: string;

  @ApiPropertyOptional({ description: 'Semantic email category' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  emailType?: string;
}

export class SendEmailBase64Dto extends SendEmailDto {
  @ApiPropertyOptional({ description: 'Base64 encoded attachment content' })
  @IsOptional()
  @IsString()
  @MaxLength(35_000_000)
  attachmentBase64?: string;

  @ApiPropertyOptional({ description: 'Attachment file name' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  attachmentFilename?: string;

  @ApiPropertyOptional({ description: 'Attachment MIME type' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  attachmentMimeType?: string;
}
