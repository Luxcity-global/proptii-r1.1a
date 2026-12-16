import { IsString, IsNotEmpty, IsEmail, IsOptional, IsBoolean, IsIn } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Body for POST /api/agents/landlords — add a single managed landlord. */
export class AddManagedLandlordDto {
  @ApiProperty({ example: 'client.landlord@example.com', description: 'Landlord contact email (unique key)' })
  @IsEmail()
  email: string;

  @ApiPropertyOptional({ example: 'Jane Smith', description: 'Landlord full name' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: '+442079460958', description: 'Contact phone' })
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({ example: 'Smith Lets Ltd', description: 'Landlord company name' })
  @IsString()
  @IsOptional()
  company?: string;

  @ApiPropertyOptional({ example: 'Portfolio handover from CRM export', description: 'Free-form note stored on the record' })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({ example: true, description: 'Send the invitation email immediately (opt-in; defaults to silent create)' })
  @IsBoolean()
  @IsOptional()
  sendInvite?: boolean;

  @ApiPropertyOptional({ example: 'company', enum: ['individual', 'company', 'joint'], description: 'Owner entity type' })
  @IsString()
  @IsOptional()
  @IsIn(['individual', 'company', 'joint'])
  entityType?: 'individual' | 'company' | 'joint';

  @ApiPropertyOptional({ example: '09876543', description: 'Companies House registration number' })
  @IsString()
  @IsOptional()
  companyRegNumber?: string;

  @ApiPropertyOptional({ example: 'rent', enum: ['rent', 'sale', 'both'], description: 'Owner instruction purpose' })
  @IsString()
  @IsOptional()
  @IsIn(['rent', 'sale', 'both'])
  purpose?: 'rent' | 'sale' | 'both';

  @ApiPropertyOptional({ example: 'uk_resident', enum: ['uk_resident', 'overseas'], description: 'Owner tax residency' })
  @IsString()
  @IsOptional()
  @IsIn(['uk_resident', 'overseas'])
  taxResidency?: 'uk_resident' | 'overseas';

  @ApiPropertyOptional({ example: 'Full management', description: 'Agency service tier for this owner' })
  @IsString()
  @IsOptional()
  serviceTier?: string;
}

/** Body for PUT /api/agents/landlords/:landlordId — update a managed landlord record. */
export class UpdateManagedLandlordDto {
  @ApiPropertyOptional({ example: 'Jane Smith', description: 'Landlord full name' })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiPropertyOptional({ example: '+442079460958', description: 'Contact phone' })
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional({ example: 'Smith Lets Ltd', description: 'Landlord company name' })
  @IsString()
  @IsOptional()
  company?: string;

  @ApiPropertyOptional({ example: 'Updated contact preference', description: 'Agency notes' })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiPropertyOptional({ example: '12 High Street, London', description: 'Postal address' })
  @IsString()
  @IsOptional()
  address?: string;

  @ApiPropertyOptional({ example: 'company', enum: ['individual', 'company', 'joint'], description: 'Owner entity type' })
  @IsString()
  @IsOptional()
  @IsIn(['individual', 'company', 'joint'])
  entityType?: 'individual' | 'company' | 'joint';

  @ApiPropertyOptional({ example: '09876543', description: 'Companies House registration number' })
  @IsString()
  @IsOptional()
  companyRegNumber?: string;

  @ApiPropertyOptional({ example: 'rent', enum: ['rent', 'sale', 'both'], description: 'Owner instruction purpose' })
  @IsString()
  @IsOptional()
  @IsIn(['rent', 'sale', 'both'])
  purpose?: 'rent' | 'sale' | 'both';

  @ApiPropertyOptional({ example: 'uk_resident', enum: ['uk_resident', 'overseas'], description: 'Owner tax residency' })
  @IsString()
  @IsOptional()
  @IsIn(['uk_resident', 'overseas'])
  taxResidency?: 'uk_resident' | 'overseas';

  @ApiPropertyOptional({ example: 'Full management', description: 'Agency service tier for this owner' })
  @IsString()
  @IsOptional()
  serviceTier?: string;
}
