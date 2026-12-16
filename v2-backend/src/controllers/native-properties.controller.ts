import { Controller, Get, Post, Put, Delete, Body, Param, Query, UseGuards, Req, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { NativePropertiesService } from '../services/native-properties.service';
import { ReadyToPublishService } from '../services/ready-to-publish.service';
import { FirebaseAuthGuard, OptionalFirebaseAuthGuard } from '../guards/firebase-auth.guard';
import { hasVerifiedAdminAccess } from '../guards/admin.guard';
import { RolesGuard } from '../guards/roles.guard';
import { Roles } from '../decorators/roles.decorator';
import { CreatePropertyDto, UpdatePropertyDto } from '../dto/property.dto';
import * as admin from 'firebase-admin';
import { sanitizePropertyAmenities } from '../utils/property-amenities';
import { mapWithConcurrency } from '../utils/http-client';

const PRIVATE_PROPERTY_FIELDS = [
  'ownerEmail',
  'landlordEmail',
  'userEmail',
  'email',
  'contactPhone',
  'phone',
  'documents',
  'tenantId',
  'verification',
  'verificationStatus',
  'auditTrail',
  'privateNotes',
];

function isPropertyOwner(property: any, user: any): boolean {
  if (!property || !user) return false;
  const uid = String(user.uid || user.id || '').trim();
  const email = String(user.email || '').trim().toLowerCase();
  if (
    uid &&
    (property.userId === uid ||
      property.landlordId === uid ||
      property.ownerId === uid ||
      property.agentId === uid ||
      property.agencyId === uid ||
      property.createdByAgentId === uid)
  ) {
    return true;
  }
  if (!email) return false;
  return [
    property.ownerEmail,
    property.landlordEmail,
    property.email,
    property.userEmail,
    property.agentEmail,
    property.createdByAgentEmail,
  ].some((v) => typeof v === 'string' && v.trim().toLowerCase() === email);
}

function isPublicListing(property: any): boolean {
  if (!property) return false;
  const status = String(property.status || '').toLowerCase().trim();
  if (status === 'draft' || status === 'private' || status === 'archived') return false;
  if (String(property.visibility || '').toLowerCase().trim() === 'private') return false;
  if (property.searchable === false || property.isPublished === false) return false;
  return true;
}

function sanitizePublicProperty(property: Record<string, any>): Record<string, any> {
  const copy: Record<string, any> = { ...property };
  for (const field of PRIVATE_PROPERTY_FIELDS) {
    delete copy[field];
  }
  return copy;
}

function normaliseForSearch(doc: any): Record<string, any> {
  const locationParts = [doc.address, doc.city, doc.postcode].filter(Boolean);
  const location = locationParts.join(', ') || doc.title || 'Location not specified';

  const imageUrls: string[] = Array.isArray(doc.photos)
    ? doc.photos.map((ph: any) => typeof ph === 'string' ? ph : ph?.url).filter(Boolean)
    : [];

  const propertyType = doc.propertyType || doc.type || 'Property';

  const createdAt = doc.createdAt?.toDate ? doc.createdAt.toDate().toISOString() : (typeof doc.createdAt === 'string' ? doc.createdAt : undefined);
  const updatedAt = doc.updatedAt?.toDate ? doc.updatedAt.toDate().toISOString() : (typeof doc.updatedAt === 'string' ? doc.updatedAt : undefined);

  let addedOrReduced: string | undefined = undefined;
  let modifiedReason: string | undefined = undefined;
  let modifiedOn: string | undefined = undefined;

  if (createdAt) {
    addedOrReduced = `Added ${new Date(createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
  }

  if (updatedAt && createdAt) {
    const diffMs = Math.abs(new Date(updatedAt).getTime() - new Date(createdAt).getTime());
    if (diffMs > 60000) {
      modifiedOn = updatedAt;
      modifiedReason = 'Listing updated';
      addedOrReduced = `Updated ${new Date(updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    }
  }

  return {
    id: doc.id,
    source: 'native',
    landlordId: doc.landlordId || doc.userId,
    title: doc.title,
    price: doc.price ?? '',
    location,
    bedrooms: (doc.bedrooms !== undefined && doc.bedrooms !== null && doc.bedrooms !== '') ? Number(doc.bedrooms) : undefined,
    bathrooms: (doc.bathrooms ?? doc.bathroom_count ?? doc.bathroomCount) !== undefined ? Number(doc.bathrooms ?? doc.bathroom_count ?? doc.bathroomCount) : undefined,
    bathroom_count: (doc.bathrooms ?? doc.bathroom_count ?? doc.bathroomCount) !== undefined ? Number(doc.bathrooms ?? doc.bathroom_count ?? doc.bathroomCount) : undefined,
    propertyType,
    description: doc.description ?? doc.notes ?? '',
    notes: doc.notes ?? '',
    propertyClassification: doc.propertyClassification ?? undefined,
    amenityDetails: Array.isArray(doc.amenityDetails) ? doc.amenityDetails : undefined,
    additionalFeatures: doc.additionalFeatures ?? undefined,
    squareFootage: (doc.squareFootage ?? doc.sq_ft ?? doc.sqft ?? doc.square_footage) ? String(doc.squareFootage ?? doc.sq_ft ?? doc.sqft ?? doc.square_footage) : undefined,
    sq_ft: (doc.squareFootage ?? doc.sq_ft ?? doc.sqft ?? doc.square_footage) ? Number(String(doc.squareFootage ?? doc.sq_ft ?? doc.sqft ?? doc.square_footage).replace(/[^0-9]/g, '')) : undefined,
    amenities: Array.isArray(doc.amenities) ? doc.amenities : [],
    imageUrls,
    agent: {
      id: doc.landlordId || doc.userId,
      name: doc.agentName || 'Proptii Landlord',
      email: '',
      phone: undefined,
      company: doc.agentCompany ?? undefined,
    },
    street: doc.address,
    city: doc.city,
    postcode: doc.postcode,
    status: doc.status || 'vacant',
    createdAt,
    updatedAt,
    publishedOn: createdAt,
    modifiedOn,
    modifiedReason,
    addedOrReduced,
  };
}

@ApiTags('Properties')
@Controller(['native-properties', 'properties'])
export class NativePropertiesController {
  constructor(
    private readonly propertiesService: NativePropertiesService,
    private readonly readyToPublish: ReadyToPublishService,
  ) {}

  @Get('search')
  @ApiOperation({ summary: 'Public property search across native catalog with cursor pagination' })
  @ApiQuery({ name: 'q', required: false, description: 'Search term/location' })
  @ApiQuery({ name: 'status', required: false, schema: { default: 'vacant' } })
  @ApiQuery({ name: 'limit', required: false, schema: { default: '50' } })
  @ApiQuery({ name: 'cursor', required: false, description: 'Cursor document ID for pagination' })
  @ApiResponse({ status: 200, description: 'Matched normalized properties' })
  async search(
    @Query('q') q = '',
    @Query('status') status = 'vacant',
    @Query('limit') limit = '50',
    @Query('cursor') cursor?: string,
  ) {
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
    if (typeof this.propertiesService.searchPublicPaginated === 'function') {
      const { results, nextCursor, total } = await this.propertiesService.searchPublicPaginated({
        query: q,
        status,
        limit: limitNum,
        cursor,
      });
      return { results: results.map(normaliseForSearch), total, nextCursor, query: q };
    }
    const results = await this.propertiesService.searchPublic(q, limitNum);
    return { results: results.map(normaliseForSearch), total: results.length, query: q };
  }

  @Get()
  @UseGuards(OptionalFirebaseAuthGuard)
  @ApiOperation({ summary: 'List native properties for authenticated owner, or public vacant catalog when no userId/email given' })
  @ApiQuery({ name: 'userId', required: false })
  @ApiQuery({ name: 'email', required: false })
  @ApiResponse({ status: 200, description: 'List of properties' })
  async list(@Query('userId') userId?: string, @Query('email') email?: string, @Req() req?: any) {
    const requestedUid = userId?.trim();
    const requestedEmail = email?.trim().toLowerCase();

    if (requestedUid || requestedEmail) {
      const caller = req?.user;
      if (!caller || caller.role === 'guest' || !caller.uid) {
        throw new ForbiddenException('Authentication required to query a landlord portfolio');
      }
      if (!hasVerifiedAdminAccess(caller)) {
        const callerUid = String(caller.uid || '').trim();
        const callerEmail = String(caller.email || '').trim().toLowerCase();
        const callerRole = String(caller.role || '').toLowerCase();
        if (callerRole === 'agent') {
          // Agents may query their own portfolio or one belonging to a managed client landlord.
          const own =
            (requestedUid && requestedUid === callerUid) ||
            (requestedEmail && requestedEmail === callerEmail);
          const managed = own || (await this.agentManagesTarget(caller, requestedUid, requestedEmail));
          if (managed) {
            return await this.propertiesService.findAllByUser(userId, email);
          }
          throw new ForbiddenException('Cannot query a portfolio your agency does not manage');
        }
        if (requestedUid && requestedUid !== callerUid && requestedUid.toLowerCase() !== callerEmail) {
          throw new ForbiddenException('Cannot query another landlord portfolio');
        }
        if (requestedEmail && (!callerEmail || requestedEmail !== callerEmail)) {
          throw new ForbiddenException('Cannot query another landlord portfolio');
        }
      }
      return await this.propertiesService.findAllByUser(userId, email);
    }

    // Unauthenticated catalog listing: return only public searchable listings without owner PII
    const publicDocs = await this.propertiesService.searchPublic('', 100);
    return publicDocs.filter(isPublicListing).map(sanitizePublicProperty);
  }

  @Get(':id/ready-to-publish')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('landlord', 'agent', 'homeowner')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'C1 shared ready-to-publish check for a property' })
  @ApiParam({ name: 'id', description: 'Property ID' })
  @ApiResponse({ status: 200, description: '{ ok, missing[], gateEnabled }' })
  async readyToPublishCheck(@Req() req: any, @Param('id') id: string) {
    const property = await this.propertiesService.findById(id);
    if (!property) {
      throw new NotFoundException('Property not found');
    }
    const uid = req.user?.uid;
    const owns = hasVerifiedAdminAccess(req.user) || isPropertyOwner(property, req.user);
    if (!owns) {
      throw new ForbiddenException('Not allowed to check readiness for this property');
    }
    return this.readyToPublish.check(uid, id, (property as any).documents);
  }

  @Get(':id')
  @UseGuards(OptionalFirebaseAuthGuard)
  @ApiOperation({ summary: 'Get single native property by ID (private/draft listings restricted to owner/staff)' })
  @ApiParam({ name: 'id', description: 'Property ID' })
  @ApiResponse({ status: 200, description: 'Property details' })
  @ApiResponse({ status: 404, description: 'Property not found' })
  async getById(@Param('id') id: string, @Req() req?: any) {
    const property = await this.propertiesService.findById(id);
    if (!property) {
      throw new NotFoundException('Property not found');
    }
    const caller = req?.user;
    const isPrivileged = hasVerifiedAdminAccess(caller) || isPropertyOwner(property, caller);
    if (isPrivileged) {
      return property;
    }
    if (!isPublicListing(property)) {
      throw new ForbiddenException('This listing is private');
    }
    return sanitizePublicProperty(property);
  }

  @Post()
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('landlord', 'agent', 'homeowner')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Create new native property listing (landlord, agent, homeowner)' })
  @ApiResponse({ status: 201, description: 'Property created' })
  @ApiResponse({ status: 400, description: 'Validation failed on required fields' })
  @ApiResponse({ status: 403, description: 'Forbidden if not landlord, agent, or homeowner' })
  async create(@Req() req: any, @Body() body: CreatePropertyDto) {
    const email = req.user?.email || '';
    const userId = req.user?.uid;
    const sanitized = sanitizePropertyAmenities(body);
    if (Array.isArray(body.amenities) && body.amenities.length > 0) {
      const dropped = body.amenities.filter((id) => !(sanitized.amenities || []).includes(id));
      // Unknown amenity ids are rejected when every submitted id is invalid
      if (dropped.length === body.amenities.length && body.amenities.length > 0) {
        throw new BadRequestException({
          message: 'None of the submitted amenity ids are recognised',
          invalid: dropped,
        });
      }
    }
    const callerRole = String(req.user?.role || '').toLowerCase();
    const requestedLandlordId = typeof body.landlordId === 'string' ? body.landlordId.trim() : '';

    if (callerRole === 'agent' && requestedLandlordId && requestedLandlordId !== userId) {
      const managedLandlord = await this.resolveManagedLandlord(req.user, requestedLandlordId);
      if (!managedLandlord) {
        throw new ForbiddenException('This landlord is not managed by your agency');
      }
      return await this.propertiesService.create({
        ...sanitized,
        userId: requestedLandlordId,
        landlordId: requestedLandlordId,
        ownerEmail: managedLandlord.email || email.toLowerCase().trim(),
        landlordEmail: managedLandlord.email || email.toLowerCase().trim(),
        ...(managedLandlord.name ? { landlordName: managedLandlord.name } : {}),
        ...(managedLandlord.company ? { agentCompany: managedLandlord.company } : {}),
        agentId: userId,
        agencyId: userId,
        createdByAgentId: userId,
        createdByAgentEmail: email.toLowerCase().trim(),
      });
    }

    const agentAttribution = callerRole === 'agent'
      ? { agentId: userId, agencyId: userId, createdByAgentId: userId, createdByAgentEmail: email }
      : {};
    return await this.propertiesService.create({
      ...sanitized,
      userId,
      ownerEmail: email.toLowerCase().trim(),
      landlordId: userId,
      ...agentAttribution,
    });
  }

  /**
   * POST /api/native-properties/bulk
   * Import up to 500 properties. Continues on individual failures — never stops early.
   * Returns { total, succeeded, failed, results[] } with per-row status.
   */
  @Post('bulk')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('landlord', 'agent', 'homeowner')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Bulk import up to 500 properties — continues and reports all errors' })
  @ApiResponse({ status: 200, description: 'Bulk import result with per-row success/failure detail' })
  async bulkCreate(@Req() req: any, @Body() body: { properties: any[] }) {
    const email = (req.user?.email || '').toLowerCase().trim();
    const userId = req.user?.uid;
    const rows: any[] = Array.isArray(body?.properties) ? body.properties : [];

    const results: { index: number; success: boolean; id?: string; error?: string }[] =
      await mapWithConcurrency(rows, 10, async (row, index) => {
        try {
          const result = await this.propertiesService.create({
            ...row,
            userId,
            ownerEmail: email,
            landlordId: userId,
            ...(String(req.user?.role || '').toLowerCase() === 'agent'
              ? { agentId: userId, agencyId: userId, createdByAgentId: userId, createdByAgentEmail: email }
              : {}),
          });
          return { index, success: true, id: (result as any)?.id || (result as any)?._id };
        } catch (err: any) {
          return { index, success: false, error: err?.message || 'Unknown error' };
        }
      });

    const succeeded = results.filter((r) => r.success).length;
    const failed = results.length - succeeded;

    return { total: rows.length, succeeded, failed, results };
  }

  @Put(':id')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('landlord', 'agent', 'homeowner')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Update native property listing' })
  @ApiParam({ name: 'id', description: 'Property ID' })
  @ApiResponse({ status: 200, description: 'Property updated' })
  @ApiResponse({ status: 400, description: 'Validation failed on update payload' })
  async update(@Req() req: any, @Param('id') id: string, @Body() body: UpdatePropertyDto) {
    const userId = req.user?.uid;
    const userEmail = (req.user?.email || '').toLowerCase().trim();
    const sanitized = sanitizePropertyAmenities(body);
    return await this.propertiesService.update(id, userId, userEmail, sanitized);
  }

  @Delete(':id')
  @UseGuards(FirebaseAuthGuard, RolesGuard)
  @Roles('landlord', 'agent', 'homeowner')
  @ApiBearerAuth('bearer')
  @ApiOperation({ summary: 'Delete native property listing' })
  @ApiParam({ name: 'id', description: 'Property ID' })
  @ApiResponse({ status: 200, description: 'Property deleted' })
  async remove(@Req() req: any, @Param('id') id: string) {
    const userId = req.user?.uid;
    const userEmail = (req.user?.email || '').toLowerCase().trim();
    await this.propertiesService.remove(id, userId, userEmail);
    return { message: 'Property deleted' };
  }

  private async resolveManagedLandlord(
    caller: any,
    landlordId: string,
  ): Promise<{ email: string; name?: string; company?: string } | null> {
    try {
      if (!admin.apps.length || !caller?.uid || !landlordId) return null;
      const agentUid = String(caller.uid).trim();
      const doc = await admin.firestore().collection('users').doc(landlordId).get();
      if (!doc.exists) return null;
      const data: any = doc.data() || {};
      const managed = data.agencyId === agentUid || data.managedByAgentId === agentUid;
      if (!managed) return null;
      return {
        email: String(data.email || '').toLowerCase().trim(),
        name: data.name || data.displayName || undefined,
        company: data.company || data.companyName || undefined,
      };
    } catch {
      return null;
    }
  }

  /**
   * Agent portfolio read check — true when the requested uid/email resolves to a
   * landlord record managed by the calling agent (agencyId / managedByAgentId).
   */
  private async agentManagesTarget(caller: any, requestedUid?: string, requestedEmail?: string): Promise<boolean> {
    try {
      if (!admin.apps.length) return false;
      const agentUid = String(caller?.uid || '').trim();
      if (!agentUid) return false;
      const users = admin.firestore().collection('users');
      const isManaged = (data: any) =>
        data?.agencyId === agentUid || data?.managedByAgentId === agentUid;
      if (requestedUid) {
        const doc = await users.doc(requestedUid).get();
        if (doc.exists && isManaged(doc.data())) return true;
      }
      if (requestedEmail) {
        const snap = await users.where('email', '==', requestedEmail).limit(5).get();
        if (snap.docs.some((d: any) => isManaged(d.data()))) return true;
      }
      return false;
    } catch {
      return false;
    }
  }
}
