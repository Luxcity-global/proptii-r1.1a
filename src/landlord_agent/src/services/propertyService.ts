/**
 * Native Property Service
 *
 * Replaces the Firestore-based propertyService with calls to the Azure Functions API.
 * Image/document URLs continue to be served from Firebase Storage (upload unchanged).
 */
import { getAccessTokenForApiRequest } from '../../../services/msalAccessToken';
import { getResolvedApiBaseUrl } from '../../../config/apiBaseUrl';
import { doc, setDoc } from 'firebase/firestore';
import { db } from '../../../config/firebaseConfig';
import type { Property, PropertyDocument, PropertyPhoto } from '../types';

/** Resolve per call so .env / HMR changes are not stuck at module load. */
function apiRoot(): string {
    return getResolvedApiBaseUrl().replace(/\/api$/, '');
}

async function authHeaders(): Promise<Record<string, string>> {
    const token = await getAccessTokenForApiRequest().catch(() => null);
    return {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
}

function messageFromResponse(status: number, errText: string, fallback: string): string {
    let errMsg = `${fallback} (HTTP ${status})`;
    try {
        const errJson = JSON.parse(errText);
        const raw = errJson.message ?? errJson;
        const topMissing = Array.isArray(errJson.missing) ? errJson.missing.join(', ') : '';
        // Nest BadRequestException may nest C1 payload: { message, missing, code }
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
            const missing = Array.isArray(raw.missing) ? raw.missing.join(', ') : topMissing;
            const text = typeof raw.message === 'string' ? raw.message : fallback;
            errMsg = missing ? `${text} Missing: ${missing}` : text;
        } else if (Array.isArray(raw)) {
            errMsg = raw.join(', ');
        } else if (typeof raw === 'string') {
            errMsg = topMissing ? `${raw} Missing: ${topMissing}` : raw;
        }
    } catch {
        if (errText) errMsg = errText;
    }
    return errMsg;
}

/** The live API rejects a property save when the account has no stored role. */
async function ensureOwnerRole(role: 'landlord' | 'agent', userId: string): Promise<void> {
    const headers = await authHeaders();
    const root = apiRoot();
    const me = await fetch(`${root}/api/auth/me`, {
        headers,
        signal: AbortSignal.timeout(15000),
    });
    if (me.ok) {
        const profile = await me.json().catch(() => ({}));
        const current = profile?.role || profile?.data?.role;
        if (current === 'landlord' || current === 'agent' || current === 'homeowner') return;
    }

    const assigned = await fetch(`${root}/api/auth/role`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ role, source: 'manual_select' }),
        signal: AbortSignal.timeout(15000),
    });
    if (assigned.ok) return;

    const errText = await assigned.text().catch(() => '');
    const parsed = messageFromResponse(assigned.status, errText, 'Could not assign your account role');
    if (/mock authentication tokens are not allowed/i.test(`${errText} ${parsed}`)) {
        throw new Error(
            'Dev mock login is blocked by the API. Restart v2-backend with ALLOW_DEV_MOCK_AUTH=true in v2-backend/.env, or sign in with a real account.',
        );
    }
    throw new Error(parsed);
}

// ---------------------------------------------------------------------------
// Shape helpers — map API response to the internal Property type
// ---------------------------------------------------------------------------

/**
 * Safely coerce any date-like value (ISO string, Firestore Timestamp object,
 * Date instance, or epoch number) to a proper JS Date.
 * Returns null for null/undefined/unparseable values.
 */
function toDate(value: any): Date | null {
    if (!value) return null;
    if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
    // Firestore Timestamp serialised as { _seconds, _nanoseconds } or { seconds, nanoseconds }
    const secs = value._seconds ?? value.seconds;
    if (typeof secs === 'number') return new Date(secs * 1000);
    // ISO string, numeric timestamp, or other coercible value
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
}

function mapFromApi(data: any): Property {
    return {
        id: data.id ?? data._id,
        address: data.address ?? '',
        type: data.type ?? data.propertyType ?? '',
        bedrooms: data.bedrooms ?? 1,
        bathrooms: data.bathrooms,
        squareFootage: data.squareFootage,
        rent: data.rent ?? data.rentAmount ?? data.price ?? 0,
        status: data.status ?? 'vacant',
        listingVisibility:
          data.listingVisibility === 'public' || data.listingVisibility === 'private'
            ? data.listingVisibility
            : undefined,
        listingEverPublished: Boolean(data.listingEverPublished) || data.listingVisibility === 'public',
        addressMatchKey: data.addressMatchKey,
        claimInReview: Boolean(data.claimInReview),
        claimCaseId: data.claimCaseId || undefined,
        takesDeposit:
          data.takesDeposit === 'yes' || data.takesDeposit === 'no' ? data.takesDeposit : null,
        depositAmount: data.depositAmount ?? '',
        depositProtectionConfirmed: Boolean(data.depositProtectionConfirmed),
        depositProtectedBy:
          data.depositProtectedBy === 'landlord' || data.depositProtectedBy === 'agent'
            ? data.depositProtectedBy
            : null,
        amenities: data.amenities ?? [],
        notes: data.notes ?? '',
        description: data.description ?? '',
        amenityDetails: data.amenityDetails ?? [],
        additionalFeatures: data.additionalFeatures ?? '',
        propertyClassification: data.propertyClassification ?? undefined,
        receptionRooms: data.receptionRooms,
        floorNumber: data.floorNumber,
        constructionType: data.constructionType,
        tenure: data.tenure,
        epcRating: data.epcRating,
        propertyUse: data.propertyUse,
        numberOfFloors: data.numberOfFloors,
        buildingSpecification: data.buildingSpecification,
        permittedUse: data.permittedUse,
        businessRates: data.businessRates,
        landArea: data.landArea,
        planningStatus: data.planningStatus,
        landAccess: data.landAccess,
        landUtilities: data.landUtilities,
        boundaries: data.boundaries,
        photos: (data.photos ?? []) as PropertyPhoto[],
        documents: (data.documents ?? []).map((doc: any) => ({
            ...doc,
            // Convert every date field in each document from string/Timestamp → Date
            issueDate:  toDate(doc.issueDate)  ?? new Date(),
            expiryDate: toDate(doc.expiryDate) ?? undefined,
        })) as PropertyDocument[],
        createdAt: toDate(data.createdAt) ?? new Date(),
        tenantId: data.tenantId,
        userId: data.userId,
        archived: Boolean(data.archived ?? (data.status === 'archived')),
        isArchived: Boolean(data.isArchived ?? data.archived ?? (data.status === 'archived')),
        // Agent-managed portfolio fields (from /agents/properties + native stamps)
        listingKind: data.listingKind,
        landlordId: data.landlordId,
        landlordName: data.landlordName,
        landlordEmail: data.landlordEmail || data.ownerEmail,
        agentId: data.agentId || data.agencyId || data.createdByAgentId,
        postcode: data.postcode,
        gasSafetyExpiry: data.gasSafetyExpiry,
        electricalReportExpiry: data.electricalReportExpiry || data.eicrExpiry,
        title: data.title,
    } as unknown as Property;
}

/** Public mapper for agent portfolio docs from `/api/agents/properties`. */
export function mapPropertyFromApi(data: any): Property {
    return mapFromApi(data);
}

function extractUkPostcode(address?: string): string {
    if (!address) return '';
    const match = address.toUpperCase().match(/\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b/);
    return match ? match[1] : '';
}

function mapToApi(property: Omit<Property, 'id' | 'createdAt' | 'tenant'>): Record<string, any> {
    const photos = (property.photos ?? []).map(p => ({
        id: p.id,
        url: p.url,
        filename: p.filename,
        isCover: p.isCover,
        ...(p.room ? { room: p.room } : {}),
    }));

    const rawRent = Math.max(0, typeof property.rent === 'number'
        ? property.rent
        : parseFloat(String(property.rent || '0').replace(/[^0-9.]/g, '')) || 0);

    const parsedPostcode = (property as any).postcode || extractUkPostcode(property.address) || 'SW1A 1AA';

    const p = property as any;

    return {
        title: property.address || 'Property Listing',
        address: property.address,
        postcode: parsedPostcode,
        price: rawRent,
        rentAmount: rawRent,
        rent: rawRent,
        bedrooms: Number(property.bedrooms) || 0,
        bathrooms: property.bathrooms !== undefined ? Number(property.bathrooms) : undefined,
        squareFootage: property.squareFootage,
        propertyType: property.type || 'Flat',
        type: property.type || 'Flat',
        amenities: property.amenities ?? [],
        notes: property.notes ?? '',
        description: p.description ?? '',
        amenityDetails: p.amenityDetails ?? [],
        additionalFeatures: p.additionalFeatures ?? '',
        ...(p.propertyClassification ? { propertyClassification: p.propertyClassification } : {}),
        ...(p.receptionRooms != null && p.receptionRooms !== '' ? { receptionRooms: p.receptionRooms } : {}),
        ...(p.floorNumber ? { floorNumber: p.floorNumber } : {}),
        ...(p.constructionType ? { constructionType: p.constructionType } : {}),
        ...(p.tenure ? { tenure: p.tenure } : {}),
        ...(p.epcRating ? { epcRating: p.epcRating } : {}),
        ...(p.propertyUse ? { propertyUse: p.propertyUse } : {}),
        ...(p.numberOfFloors != null && p.numberOfFloors !== '' ? { numberOfFloors: p.numberOfFloors } : {}),
        ...(p.buildingSpecification ? { buildingSpecification: p.buildingSpecification } : {}),
        ...(p.permittedUse ? { permittedUse: p.permittedUse } : {}),
        ...(p.businessRates != null && p.businessRates !== '' ? { businessRates: p.businessRates } : {}),
        ...(p.landArea ? { landArea: p.landArea } : {}),
        ...(p.planningStatus ? { planningStatus: p.planningStatus } : {}),
        ...(p.landAccess ? { landAccess: p.landAccess } : {}),
        ...(p.landUtilities ? { landUtilities: p.landUtilities } : {}),
        ...(p.boundaries ? { boundaries: p.boundaries } : {}),
        photos,
        documents: property.documents ?? [],
        status: property.status ?? 'vacant',
        ...(p.listingVisibility === 'public' || p.listingVisibility === 'private'
          ? { listingVisibility: p.listingVisibility }
          : {}),
        ...(typeof p.listingEverPublished === 'boolean'
          ? { listingEverPublished: p.listingEverPublished }
          : {}),
        ...(p.takesDeposit === 'yes' || p.takesDeposit === 'no'
          ? { takesDeposit: p.takesDeposit }
          : {}),
        ...(p.depositAmount != null && p.depositAmount !== ''
          ? { depositAmount: p.depositAmount }
          : {}),
        ...(typeof p.depositProtectionConfirmed === 'boolean'
          ? { depositProtectionConfirmed: p.depositProtectionConfirmed }
          : {}),
        ...(p.depositProtectedBy === 'landlord' || p.depositProtectedBy === 'agent'
          ? { depositProtectedBy: p.depositProtectedBy }
          : {}),
        ...(p.listingKind === 'rent' || p.listingKind === 'sale'
          ? { listingKind: p.listingKind }
          : {}),
        // landlordId stamped again below for agents; include for landlords too when set
        ...(p.landlordId ? { landlordId: p.landlordId } : {}),
        archived: Boolean(p.archived ?? (property.status === 'archived')),
        isArchived: Boolean(p.isArchived ?? p.archived ?? (property.status === 'archived')),
    };
}


// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

class PropertyService {
    async createProperty(
        propertyData: Omit<Property, 'id' | 'createdAt' | 'tenant'>,
        ownerUserId: string,
        ownerEmail?: string,
        ownerRole: 'landlord' | 'agent' = 'landlord',
        options?: { landlordId?: string },
    ): Promise<string> {
        await ensureOwnerRole(ownerRole, ownerUserId);
        const headers = await authHeaders();
        const managedLandlordId =
            options?.landlordId ||
            (propertyData as any)?.landlordId ||
            undefined;
        const payload: Record<string, any> = {
            ...mapToApi(propertyData),
            userId: ownerUserId,
            ownerEmail,
        };
        // Agents creating for a managed landlord: only send landlordId.
        // agentId / agencyId / createdByAgent* are stamped server-side — DTO rejects them on the body.
        if (ownerRole === 'agent' && managedLandlordId) {
            payload.landlordId = managedLandlordId;
        }
        const res = await fetch(`${apiRoot()}/api/native-properties`, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(60000),
        });
        if (!res.ok) {
            const errText = await res.text().catch(() => '');
            throw new Error(messageFromResponse(res.status, errText, 'Failed to save property to database'));
        }
        const data = await res.json();
        const propertyId = data.id || data._id;
        if (!propertyId || propertyId.startsWith('local_') || propertyId.startsWith('prop-')) {
            throw new Error('Database did not return a valid persistent property ID.');
        }
        return propertyId;
    }

    async getProperties(filters?: { status?: Property['status']; type?: string; userId?: string; email?: string }): Promise<Property[]> {
        const userId = filters?.userId;
        const email = filters?.email;
        if (!userId && !email) return [];
        
        const queryParams = new URLSearchParams();
        if (userId) queryParams.append('userId', userId);
        if (email) queryParams.append('email', email);

        const headers = await authHeaders();
        const res = await fetch(`${apiRoot()}/api/native-properties?${queryParams.toString()}`, { headers });
        if (!res.ok) throw new Error(`Failed to get properties (${res.status})`);
        const data: any[] = await res.json();
        let results = data.map(mapFromApi);
        if (filters?.status) results = results.filter(p => p.status === filters.status);
        if (filters?.type) results = results.filter(p => (p as any).type === filters.type);
        return results;
    }

    async getProperty(propertyId: string): Promise<Property | null> {
        const headers = await authHeaders();
        const res = await fetch(`${apiRoot()}/api/native-properties/${encodeURIComponent(propertyId)}`, { headers });
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`Failed to get property (${res.status})`);
        return mapFromApi(await res.json());
    }

    async updateProperty(
        propertyId: string,
        updates: Partial<Omit<Property, 'id' | 'createdAt' | 'tenant'>>
    ): Promise<void> {
        const headers = await authHeaders();
        const cleanPayload: Record<string, any> = { ...updates };
        if (cleanPayload.rent !== undefined) {
            const rawRent = Math.max(0, typeof cleanPayload.rent === 'number'
                ? cleanPayload.rent
                : parseFloat(String(cleanPayload.rent || '0').replace(/[^0-9.]/g, '')) || 0);
            cleanPayload.rent = rawRent;
            cleanPayload.price = rawRent;
            cleanPayload.rentAmount = rawRent;
        }
        if (cleanPayload.address && !cleanPayload.postcode) {
            cleanPayload.postcode = extractUkPostcode(cleanPayload.address) || 'SW1A 1AA';
        }
        if (cleanPayload.type && !cleanPayload.propertyType) {
            cleanPayload.propertyType = cleanPayload.type;
        }
        const res = await fetch(`${apiRoot()}/api/native-properties/${encodeURIComponent(propertyId)}`, {
            method: 'PUT',
            headers,
            body: JSON.stringify(cleanPayload),
        });
        if (!res.ok) {
            const errText = await res.text().catch(() => '');
            throw new Error(messageFromResponse(res.status, errText, 'Failed to update property in database'));
        }
    }

    async deleteProperty(propertyId: string): Promise<void> {
        const headers = await authHeaders();
        const res = await fetch(`${apiRoot()}/api/native-properties/${encodeURIComponent(propertyId)}`, {
            method: 'DELETE',
            headers,
        });
        if (!res.ok) throw new Error(`Failed to delete property (${res.status})`);
    }

    async bulkCreateProperties(
        propertiesData: Omit<Property, 'id' | 'createdAt' | 'tenant'>[],
        ownerUserId: string,
        ownerEmail?: string,
    ): Promise<{
        total: number; succeeded: number; failed: number;
        results: { index: number; success: boolean; id?: string; error?: string }[];
    }> {
        const headers = await authHeaders();
        try {
            const res = await fetch(`${apiRoot()}/api/native-properties/bulk`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    properties: propertiesData.map(p => ({
                        ...mapToApi(p),
                        userId: ownerUserId,
                        ownerEmail: ownerEmail || '',
                        landlordId: ownerUserId,
                    })),
                }),
            });
            if (res.ok) {
                return await res.json();
            }
        } catch { /* fall through to sequential fallback */ }

        // Fallback: sequential individual creates
        const results: { index: number; success: boolean; id?: string; error?: string }[] = [];
        let succeeded = 0;
        let failed = 0;
        for (let i = 0; i < propertiesData.length; i++) {
            try {
                const id = await this.createProperty(propertiesData[i], ownerUserId, ownerEmail);
                results.push({ index: i, success: true, id });
                succeeded++;
            } catch (err: any) {
                results.push({ index: i, success: false, error: err?.message || 'Unknown error' });
                failed++;
            }
        }
        return { total: propertiesData.length, succeeded, failed, results };
    }

    // Stub — used by DocumentManagement component; images live in Firebase Storage, only URL stored
    async addDocumentToProperty(propertyId: string, document: Omit<PropertyDocument, 'id'>): Promise<void> {
        const existing = await this.getProperty(propertyId);
        if (!existing) throw new Error('Property not found');
        const newDoc: PropertyDocument = {
            id: typeof crypto !== 'undefined' && crypto.randomUUID
              ? `doc-${crypto.randomUUID()}`
              : `doc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
            ...document,
        };
        await this.updateProperty(propertyId, {
            documents: [...(existing.documents ?? []), newDoc],
        } as any);
    }
}

export const propertyService = new PropertyService();
