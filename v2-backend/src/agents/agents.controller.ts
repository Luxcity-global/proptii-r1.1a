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
  HttpCode,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { FirebaseAuthGuard } from '../guards/firebase-auth.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { CreatePropertyDto } from '../dto/property.dto';
import { AgentOnboardingDto } from '../dto/user-profile.dto';
import { UserProfileService } from '../services/user-profile.service';
import { ViewingRequestService } from '../services/viewing-request.service';
import { AlertsService } from '../services/alerts.service';
import { AddManagedLandlordDto, UpdateManagedLandlordDto } from './dto/add-managed-landlord.dto';
import { AgentInviteActionDto, AgentInvitationClaimDto } from './dto/agent-invitation.dto';
import { AgentsLandlordsService } from './agents-landlords.service';
import { AgentInvitationsService } from './agent-invitations.service';
import { AgentsPropertiesService } from './agents-properties.service';

/**
 * Agent portal endpoints for importing landlords and managing their properties.
 *
 * Landlords:
 *   GET  /api/agents/landlords                       list managed landlords
 *   POST /api/agents/landlords                        add one landlord (links or invites)
 *   POST /api/agents/landlords/import                bulk import landlords
 *   POST /api/agents/landlords/:id/invite             issue / reissue invitation token
 *
 * Properties:
 *   GET  /api/agents/properties                       every property the agent manages
 *   GET  /api/agents/landlords/:id/properties         one managed landlord's portfolio
 *   POST /api/agents/landlords/:id/properties         add one property for that landlord
 *   POST /api/agents/landlords/:id/properties/import  bulk import properties for that landlord
 *
 * Invitations:
 *   GET  /api/agents/invitations/validate             public token validation
 *   POST /api/agents/invitations/claim                authenticated landlord claims the invite
 *
 * The controller stays thin: request mapping and guard wiring only. Record
 * ownership lives in AgentsLandlordsService, invitation lifecycle in
 * AgentInvitationsService, and property writes in AgentsPropertiesService.
 */
@ApiTags('Agents')
@ApiBearerAuth('bearer')
@Controller('agents')
export class AgentsController {
  constructor(
    private readonly landlordsService: AgentsLandlordsService,
    private readonly invitationsService: AgentInvitationsService,
    private readonly propertiesService: AgentsPropertiesService,
    @Optional() private readonly userProfileService?: UserProfileService,
    @Optional() private readonly viewingRequestService?: ViewingRequestService,
    @Optional() private readonly alertsService?: AlertsService,
  ) {}

  // ─── Dashboard summary ────────────────────────────────────────────────────

  @Get('dashboard-summary')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent')
  @ApiOperation({ summary: 'Live summary counts for the agent portal dashboard' })
  @ApiResponse({ status: 200, description: 'Live property, client, viewing, and alert counts' })
  async getDashboardSummary(@Req() req: any) {
    const uid = req.user.uid;
    const email = req.user.email;
    const [properties, landlords, viewings, alertsRes, waitingContracts] = await Promise.all([
      this.propertiesService.listManagedProperties(uid),
      this.landlordsService.listManagedLandlords(uid),
      this.viewingRequestService ? this.viewingRequestService.getViewingRequests(uid, 'agent', email) : Promise.resolve([]),
      this.alertsService ? this.alertsService.getAlerts(uid) : Promise.resolve({ alerts: [] }),
      this.landlordsService.countWaitingContracts(uid),
    ]);

    const propertyList = Array.isArray(properties) ? properties : [];
    const viewingList = Array.isArray(viewings) ? viewings : [];
    const alertList = Array.isArray((alertsRes as any)?.alerts) ? (alertsRes as any).alerts : [];
    const isRentListing = (p: any) => String(p?.listingKind || 'rent').toLowerCase() === 'rent';
    const rentListings = propertyList.filter(isRentListing);
    const rentBookMonthly = rentListings.reduce(
      (sum: number, p: any) => sum + (Number(p?.price ?? p?.rentAmount ?? 0) || 0),
      0,
    );
    return {
      propertyCount: propertyList.length,
      rentListingCount: rentListings.length,
      saleListingCount: propertyList.length - rentListings.length,
      rentBookMonthly,
      vacantPropertyCount: propertyList.filter((p: any) => String(p?.status || 'vacant').toLowerCase() === 'vacant').length,
      occupiedPropertyCount: propertyList.filter((p: any) => String(p?.status || '').toLowerCase() === 'occupied').length,
      clientCount: Array.isArray(landlords) ? landlords.length : 0,
      pendingViewingsCount: viewingList.filter((v: any) => ['pending', 'requested'].includes(String(v?.status || '').toLowerCase())).length,
      upcomingViewingsCount: viewingList.filter((v: any) => ['confirmed', 'rescheduled'].includes(String(v?.status || '').toLowerCase())).length,
      unreadAlertsCount: alertList.filter((a: any) => a?.isRead !== true).length,
      safetyAttentionCount: this.propertiesService.safetyAttentionCount(propertyList),
      contractsWaitingCount: waitingContracts,
    };
  }

  // ─── Agency onboarding ────────────────────────────────────────────────────

  @Get('onboarding')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent')
  @ApiOperation({ summary: 'Get server-persisted onboarding status and agency profile for the calling agent' })
  @ApiResponse({ status: 200, description: 'Onboarding state and company profile' })
  async getOnboarding(@Req() req: any) {
    if (!this.userProfileService) {
      throw new BadRequestException('Profile service is unavailable');
    }
    const profile = await this.userProfileService.getProfile(req.user.uid, 'agent');
    return {
      onboardingCompleted: Boolean(profile.onboardingCompleted),
      onboardingCompletedAt: profile.onboardingCompletedAt || null,
      companyName: profile.companyName || profile.companyProfile?.companyName || '',
      operatingTrack: profile.operatingTrack || profile.companyProfile?.operatingTrack || null,
      companyProfile: profile.companyProfile || null,
    };
  }

  @Put('onboarding')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent')
  @HttpCode(200)
  @ApiOperation({ summary: 'Persist agency onboarding profile and mark onboardingCompleted on server' })
  @ApiResponse({ status: 200, description: 'Agency onboarding saved' })
  async saveOnboarding(@Req() req: any, @Body() body: AgentOnboardingDto) {
    if (!this.userProfileService) {
      throw new BadRequestException('Profile service is unavailable');
    }
    const saved = await this.userProfileService.saveCompanyOnboarding(req.user.uid, body, {
      email: req.user?.email,
      role: 'agent',
    });
    return {
      success: true,
      onboardingCompleted: Boolean(saved.onboardingCompleted),
      onboardingCompletedAt: saved.onboardingCompletedAt || null,
      companyName: saved.companyName || '',
      operatingTrack: saved.operatingTrack || null,
      companyProfile: saved.companyProfile || null,
    };
  }

  // ─── Managed landlords ─────────────────────────────────────────────────────

  @Get('landlords')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent')
  @ApiOperation({ summary: 'List landlords managed by the calling agent' })
  @ApiResponse({ status: 200, description: 'Array of managed landlord records' })
  async listManagedLandlords(@Req() req: any) {
    const landlords = await this.landlordsService.listManagedLandlords(req.user.uid);
    return { landlords };
  }

  @Post('landlords')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent')
  @HttpCode(201)
  @ApiOperation({ summary: 'Add a single landlord to the agency book (link existing account or invite)' })
  @ApiResponse({ status: 201, description: 'Landlord linked or invited' })
  async addManagedLandlord(@Req() req: any, @Body() body: AddManagedLandlordDto) {
    return await this.landlordsService.addManagedLandlord(req.user.uid, body, {
      sendEmail: body.sendInvite === true,
    });
  }

  @Put('landlords/:landlordId')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent')
  @HttpCode(200)
  @ApiOperation({ summary: 'Update a managed landlord record' })
  @ApiParam({ name: 'landlordId', description: 'Managed landlord record ID' })
  @ApiResponse({ status: 200, description: 'Landlord updated' })
  async updateManagedLandlord(
    @Req() req: any,
    @Param('landlordId') landlordId: string,
    @Body() body: UpdateManagedLandlordDto,
  ) {
    return await this.landlordsService.updateManagedLandlord(req.user.uid, landlordId, body);
  }

  @Delete('landlords/:landlordId')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent')
  @HttpCode(200)
  @ApiOperation({ summary: 'Delete a managed landlord record' })
  @ApiParam({ name: 'landlordId', description: 'Managed landlord record ID' })
  @ApiResponse({ status: 200, description: 'Landlord deleted' })
  async deleteManagedLandlord(@Req() req: any, @Param('landlordId') landlordId: string) {
    return await this.landlordsService.deleteManagedLandlord(req.user.uid, landlordId);
  }

  @Post('landlords/import')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent')
  @HttpCode(200)
  @ApiOperation({ summary: 'Bulk import landlords; continues on row errors and reports per-row results' })
  @ApiResponse({ status: 200, description: 'Import summary with per-row status' })
  async importLandlords(@Req() req: any, @Body() body: { landlords?: any[]; sendEmails?: boolean }) {
    const rows = Array.isArray(body?.landlords) ? body.landlords : [];
    if (rows.length === 0) {
      throw new BadRequestException('Provide a non-empty landlords array to import.');
    }
    if (rows.length > this.landlordsService.importLimit) {
      throw new BadRequestException(
        `Import is limited to ${this.landlordsService.importLimit} landlord rows per request.`,
      );
    }
    return await this.landlordsService.importLandlords(req.user.uid, rows, {
      sendEmails: body?.sendEmails === true,
    });
  }

  @Post('landlords/:landlordId/invite')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent')
  @HttpCode(200)
  @ApiOperation({ summary: 'Issue or reissue an invitation token for a managed landlord' })
  @ApiParam({ name: 'landlordId', description: 'Managed landlord record ID' })
  @ApiResponse({ status: 200, description: 'Raw invitation token and expiry' })
  async issueInvitation(
    @Req() req: any,
    @Param('landlordId') landlordId: string,
    @Body() body: AgentInviteActionDto,
  ) {
    // Ownership is verified here so the invitation service can stay record-focused.
    const landlord = await this.landlordsService.getManagedLandlord(req.user.uid, landlordId);
    const token = await this.invitationsService.issueInvitation(
      req.user.uid,
      landlordId,
      landlord.email,
      { sendEmail: body?.sendEmail !== false },
    );
    return { success: true, token, landlordRecordId: landlordId };
  }

  // ─── Managed properties ────────────────────────────────────────────────────

  @Get('properties')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent')
  @ApiOperation({ summary: 'List every property managed by the calling agent' })
  @ApiResponse({ status: 200, description: 'Array of managed properties' })
  async listManagedProperties(@Req() req: any) {
    const properties = await this.propertiesService.listManagedProperties(req.user.uid);
    return { properties };
  }

  @Get('landlords/:landlordId/properties')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent')
  @ApiOperation({ summary: 'List properties belonging to one managed landlord' })
  @ApiParam({ name: 'landlordId', description: 'Managed landlord record ID' })
  @ApiResponse({ status: 200, description: 'Array of properties' })
  async listLandlordProperties(@Req() req: any, @Param('landlordId') landlordId: string) {
    const properties = await this.propertiesService.listLandlordProperties(req.user.uid, landlordId);
    return { properties };
  }

  @Post('landlords/:landlordId/properties')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent')
  @HttpCode(201)
  @ApiOperation({ summary: 'Add one property on behalf of a managed landlord' })
  @ApiParam({ name: 'landlordId', description: 'Managed landlord record ID' })
  @ApiResponse({ status: 201, description: 'Property created' })
  @ApiResponse({ status: 403, description: 'Landlord is not managed by the calling agent' })
  async addLandlordProperty(
    @Req() req: any,
    @Param('landlordId') landlordId: string,
    @Body() body: CreatePropertyDto,
  ) {
    const landlord = await this.landlordsService.getManagedLandlord(req.user.uid, landlordId);
    return await this.propertiesService.createManagedProperty(req.user, landlord, body);
  }

  @Post('landlords/:landlordId/properties/import')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('agent')
  @HttpCode(200)
  @ApiOperation({ summary: 'Bulk import properties for a managed landlord; continues on row errors' })
  @ApiParam({ name: 'landlordId', description: 'Managed landlord record ID' })
  @ApiResponse({ status: 200, description: 'Import summary with per-row status' })
  async importLandlordProperties(
    @Req() req: any,
    @Param('landlordId') landlordId: string,
    @Body() body: { properties?: any[] },
  ) {
    const rows = Array.isArray(body?.properties) ? body.properties : [];
    if (rows.length === 0) {
      throw new BadRequestException('Provide a non-empty properties array to import.');
    }
    if (rows.length > this.propertiesService.importLimit) {
      throw new BadRequestException(
        `Import is limited to ${this.propertiesService.importLimit} property rows per request.`,
      );
    }
    const landlord = await this.landlordsService.getManagedLandlord(req.user.uid, landlordId);
    return await this.propertiesService.importProperties(req.user, landlord, rows);
  }

  // ─── Invitation validate / claim ────────────────────────────────────────────

  @Get('invitations/validate')
  @ApiOperation({ summary: 'Validate an agent landlord invitation token (public)' })
  @ApiQuery({ name: 'token', required: true })
  @ApiResponse({ status: 200, description: 'Token validation result' })
  async validateInvitation(@Query('token') token?: string) {
    return await this.invitationsService.validateInvitationToken(token || '');
  }

  @Post('invitations/claim')
  @UseGuards(FirebaseAuthGuard)
  @HttpCode(200)
  @ApiOperation({ summary: 'Authenticated landlord claims an agent-issued invitation' })
  @ApiResponse({ status: 200, description: 'Invitation claimed and landlord profile linked' })
  async claimInvitation(@Req() req: any, @Body() body: AgentInvitationClaimDto) {
    return await this.invitationsService.claimInvitation(req.user, body.token);
  }
}
