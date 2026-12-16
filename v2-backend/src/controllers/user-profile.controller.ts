import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery, ApiBody } from '@nestjs/swagger';
import { UserProfileService } from '../services/user-profile.service';
import { FirebaseAuthGuard } from '../guards/firebase-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { assertAdminAccess, hasVerifiedAdminAccess } from '../guards/admin.guard';
import { CompanyProfileDto, sanitizeUserProfileUpdate, UpdateUserProfileDto } from '../dto/user-profile.dto';

@ApiTags('Users')
@Controller()
export class UserProfileController {
  private readonly logger = new Logger(UserProfileController.name);

  constructor(private readonly userProfileService: UserProfileService) {}

  private assertAdminUser(req: any): void {
    assertAdminAccess(req?.user);
  }

  private isUserAdmin(req: any): boolean {
    return hasVerifiedAdminAccess(req?.user);
  }

  // ── Profile ───────────────────────────────────────────────────────────────

  @Get(['users/profile', 'users/me'])
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Get current user profile' })
  @ApiResponse({ status: 200, description: 'Own user profile document' })
  async getOwnProfile(@Req() req: any) {
    return req.user.role
      ? this.userProfileService.getProfile(req.user.uid, req.user.role)
      : this.userProfileService.getProfile(req.user.uid);
  }

  /** GET /api/users/check?email= — registration flag for the contract send tab. Does not return the user record. */
  @Get('users/check')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Check whether an email belongs to a registered user' })
  @ApiQuery({ name: 'email', required: true, description: 'Email address to check' })
  @ApiResponse({ status: 200, description: '{ exists, name? } without other profile fields' })
  async checkRegisteredEmail(@Query('email') email?: string) {
    return this.userProfileService.checkRegisteredEmail(typeof email === 'string' ? email : '');
  }

  @Get('users/:id')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Get user profile by ID (sanitized public profile if viewing other user)' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({ status: 200, description: 'User profile or public profile preview' })
  async getProfileById(@Param('id') id: string, @Req() req: any) {
    // Only allow users to view their own full profile or admins
    if (req.user.uid !== id && !this.isUserAdmin(req)) {
      const publicProfile: any = await this.userProfileService.getProfile(id);
      return {
        uid: publicProfile.uid,
        name: publicProfile.name || publicProfile.displayName,
        role: publicProfile.role,
        photoURL: publicProfile.photoURL,
      };
    }
    return this.userProfileService.getProfile(id);
  }

  @Put(['users/profile', 'users/me'])
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Update own user profile' })
  @ApiResponse({ status: 200, description: 'Profile updated successfully' })
  async updateOwnProfile(@Req() req: any, @Body() body: UpdateUserProfileDto) {
    const isAdmin = this.isUserAdmin(req);
    const safeBody = sanitizeUserProfileUpdate(body as Record<string, any>, isAdmin);
    return this.userProfileService.updateProfile(req.user.uid, safeBody);
  }

  /** PUT /api/user/company-profile — save company profile & agency onboarding state inside user document */
  @Put('user/company-profile')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent', 'landlord', 'homeowner')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Save or update company profile for the authenticated landlord/agent' })
  @ApiResponse({ status: 200, description: 'Company profile saved' })
  async updateCompanyProfile(@Req() req: any, @Body() body: CompanyProfileDto) {
    return this.userProfileService.saveCompanyOnboarding(req.user.uid, body, {
      email: req.user?.email,
      role: req.user?.role,
    });
  }

  /** GET /api/users/me/verification — C1 account-level soft verification status */
  @Get(['users/me/verification', 'users/profile/verification'])
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Get own landlord verification (photo ID + proof of address)' })
  @ApiResponse({ status: 200, description: 'Verification status without public download URLs' })
  async getOwnVerification(@Req() req: any) {
    return this.userProfileService.getVerification(req.user.uid);
  }

  /** PUT /api/users/me/verification/:kind — submit/replace photo_id or proof_of_address */
  @Put(['users/me/verification/:kind', 'users/profile/verification/:kind'])
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Upsert account-level verification document metadata' })
  @ApiParam({ name: 'kind', description: 'photo_id | proof_of_address' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['storagePath', 'fileName'],
      properties: {
        storagePath: { type: 'string' },
        fileName: { type: 'string' },
        contentType: { type: 'string' },
      },
    },
  })
  async upsertOwnVerification(
    @Req() req: any,
    @Param('kind') kind: string,
    @Body() body: { storagePath?: string; fileName?: string; contentType?: string },
  ) {
    const normalised = String(kind || '').toLowerCase().replace(/-/g, '_');
    const field =
      normalised === 'photo_id' || normalised === 'photoid'
        ? 'photoId'
        : normalised === 'proof_of_address' || normalised === 'proofofaddress'
          ? 'proofOfAddress'
          : null;
    if (!field) {
      throw new BadRequestException('kind must be photo_id or proof_of_address');
    }
    if (!body?.storagePath || !body?.fileName) {
      throw new BadRequestException('storagePath and fileName are required');
    }
    try {
      return await this.userProfileService.upsertVerificationItem(req.user.uid, field, {
        storagePath: body.storagePath,
        fileName: body.fileName,
        contentType: body.contentType,
      });
    } catch (err: any) {
      throw new BadRequestException(err?.message || 'Invalid verification upload');
    }
  }

  @Put('users/:id')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Update user profile by ID (admin or self)' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({ status: 200, description: 'Profile updated' })
  @ApiResponse({ status: 403, description: 'Forbidden if modifying another user without admin role' })
  async updateProfileById(@Param('id') id: string, @Body() body: UpdateUserProfileDto, @Req() req: any) {
    const isAdmin = this.isUserAdmin(req);
    if (req.user.uid !== id && !isAdmin) {
      throw new ForbiddenException('You do not have permission to modify another user profile.');
    }
    const safeBody = sanitizeUserProfileUpdate(body as Record<string, any>, isAdmin);
    return this.userProfileService.updateProfile(id, safeBody);
  }

  // ── Users admin ───────────────────────────────────────────────────────────

  /** GET /api/users — list all users (admin only) */
  @Get('users')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'List all registered users (admin only)' })
  @ApiResponse({ status: 200, description: 'Array of user documents' })
  @ApiResponse({ status: 403, description: 'Access denied: Admin privileges required' })
  async getAllUsers(@Req() req: any) {
    this.assertAdminUser(req);
    return this.userProfileService.getAllUsers();
  }

  /** POST /api/users — create a user record (admin only) */
  @Post('users')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Create user record (admin only)' })
  @ApiResponse({ status: 201, description: 'User record created' })
  async createUser(@Req() req: any, @Body() body: any) {
    this.assertAdminUser(req);
    return this.userProfileService.createUser(body);
  }

  /** DELETE /api/users/:id (admin only) */
  @Delete('users/:id')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Delete user record (admin only)' })
  @ApiParam({ name: 'id', description: 'User ID' })
  @ApiResponse({ status: 200, description: 'User record deleted' })
  async deleteUser(@Param('id') id: string, @Req() req: any) {
    this.assertAdminUser(req);
    return this.userProfileService.deleteUser(id);
  }

  // ── Reviews ───────────────────────────────────────────────────────────────

  @Get('reviews')
  @ApiOperation({ summary: 'List reviews (optional filter by propertyId)' })
  @ApiQuery({ name: 'propertyId', required: false, description: 'Filter reviews by property ID' })
  @ApiQuery({ name: 'limit', required: false, description: 'Page size (default 100, max 200)' })
  @ApiQuery({ name: 'startAfter', required: false, description: 'Document ID cursor for pagination' })
  @ApiResponse({ status: 200, description: 'Array of review items' })
  async getReviews(
    @Query('propertyId') propertyId?: string,
    @Query('limit') limit?: string,
    @Query('startAfter') startAfter?: string,
  ) {
    if (limit !== undefined || startAfter !== undefined) {
      return this.userProfileService.getReviews(propertyId, limit ? Number(limit) : 100, startAfter);
    }
    return this.userProfileService.getReviews(propertyId);
  }

  @Post('reviews')
  @UseGuards(FirebaseAuthGuard)
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Submit a new review' })
  @ApiResponse({ status: 201, description: 'Review submitted successfully' })
  async createReview(@Req() req: any, @Body() body: any) {
    return this.userProfileService.createReview(req.user.uid, body);
  }

  /** GET /api/reviews/stats */
  @Get('reviews/stats')
  @ApiOperation({ summary: 'Aggregate statistics for reviews' })
  @ApiQuery({ name: 'propertyId', required: false, description: 'Filter review stats by property ID' })
  @ApiResponse({ status: 200, description: 'Review stats object (average rating, count)' })
  async getReviewStats(@Query('propertyId') propertyId?: string) {
    return this.userProfileService.getReviewStats(propertyId);
  }
}
