import { IsBoolean, IsEmail, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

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
  'companyProfile',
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
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2048) logo?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() onboardingCompleted?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsObject() preferences?: Record<string, any>;
  @ApiPropertyOptional() @IsOptional() @IsObject() notificationPreferences?: Record<string, any>;
  @ApiPropertyOptional() @IsOptional() @IsObject() verification?: Record<string, any>;
}
