import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsNumber, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export const OPERATING_TRACKS = ['rent', 'sale', 'both'] as const;
export type OperatingTrack = (typeof OPERATING_TRACKS)[number];

export const PRIVILEGED_USER_FIELDS = new Set([
  'role',
  'roles',
  'primaryRole',
  'admin',
  'isAdmin',
  'isStaff',
  'subscriptionTier',
  'subscriptionStatus',
  'plan',
  'planId',
  'isSubscribed',
  'billingCadence',
  'stripeCustomerId',
  'stripeSubscriptionId',
  'hasPro',
  'complimentaryAccess',
  'roleSource',
  'roleAssignedAt',
]);

export const SAFE_PROFILE_UPDATE_FIELDS = [
  'name',
  'displayName',
  'givenName',
  'familyName',
  'email',
  'phone',
  'phoneNumber',
  'photoURL',
  'avatar',
  'avatarUrl',
  'bio',
  'location',
  'address',
  'city',
  'postcode',
  'companyName',
  'companyNumber',
  'branchCity',
  'companyProfile',
  'operatingTrack',
  'rentalManagementFeePct',
  'singleAgentSaleFeePct',
  'multiAgentSaleFeePct',
  'logo',
  'onboardingCompleted',
  'preferences',
  'notificationPreferences',
  'verification',
] as const;

const SAFE_PROFILE_FIELD_SET = new Set<string>(SAFE_PROFILE_UPDATE_FIELDS);

/**
 * Picks only non-privileged profile fields for standard user updates.
 * Prevents mass-assignment escalation via `roles`, `primaryRole`, `subscriptionTier`, etc.
 */
export function sanitizeUserProfileUpdate(
  body: Record<string, any> | null | undefined,
  isAdmin = false,
): Record<string, any> {
  if (!body || typeof body !== 'object') return {};
  if (isAdmin) return { ...body };

  const out: Record<string, any> = {};
  for (const key of Object.keys(body)) {
    if (PRIVILEGED_USER_FIELDS.has(key)) continue;
    if (SAFE_PROFILE_FIELD_SET.has(key) && body[key] !== undefined) {
      out[key] = body[key];
    }
  }
  return out;
}

export class CompanyProfileDto {
  @ApiPropertyOptional({ example: 'Bennett & Co Lettings' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  companyName?: string;

  @ApiPropertyOptional({ example: 'Bennett & Co Lettings' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  agencyName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  companyDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  website?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  officeAddress?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  officePhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  officeEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  logo?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  brandColor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  vatNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  registrationNumber?: string;

  @ApiPropertyOptional({ enum: OPERATING_TRACKS })
  @IsOptional()
  @IsIn(OPERATING_TRACKS)
  operatingTrack?: OperatingTrack;

  @ApiPropertyOptional({ example: 'The Property Ombudsman' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  redressScheme?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  redressNumber?: string;

  @ApiPropertyOptional({ example: 'Client Money Protect' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  cmpProvider?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  cmpNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  amlNumber?: string;

  @ApiPropertyOptional({ example: '11849203', description: 'Companies House number' })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  companyNumber?: string;

  @ApiPropertyOptional({ example: 'Manchester', description: 'Primary branch city' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  branchCity?: string;

  @ApiPropertyOptional({ example: 10, description: 'Rental management fee percentage' })
  @IsOptional()
  @IsNumber()
  rentalManagementFeePct?: number;

  @ApiPropertyOptional({ example: 1.5, description: 'Single-agent sale fee percentage' })
  @IsOptional()
  @IsNumber()
  singleAgentSaleFeePct?: number;

  @ApiPropertyOptional({ example: 2.5, description: 'Multi-agent sale fee percentage' })
  @IsOptional()
  @IsNumber()
  multiAgentSaleFeePct?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  onboardingCompleted?: boolean;
}

export class AgentOnboardingDto extends CompanyProfileDto {
  @ApiProperty({ example: 'Bennett & Co Lettings' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  declare companyName: string;
}

export class UpdateUserProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) displayName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) givenName?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) familyName?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) phoneNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2048) photoURL?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2048) avatar?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2048) avatarUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) bio?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) location?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(250) address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) city?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) postcode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) companyName?: string;
  @ApiPropertyOptional() @IsOptional() @IsObject() companyProfile?: Record<string, any>;
  @ApiPropertyOptional({ enum: OPERATING_TRACKS }) @IsOptional() @IsIn(OPERATING_TRACKS) operatingTrack?: OperatingTrack;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2048) logo?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() onboardingCompleted?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsObject() preferences?: Record<string, any>;
  @ApiPropertyOptional() @IsOptional() @IsObject() notificationPreferences?: Record<string, any>;
  @ApiPropertyOptional() @IsOptional() @IsObject() verification?: Record<string, any>;
}
