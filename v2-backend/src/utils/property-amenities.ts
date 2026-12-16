import { validateAmenityIds, getAmenityById } from '../config/propertyCatalogue';

/**
 * Soft-validate amenity ids against the catalogue; drop unknown ids when a subtype is known.
 * Shared by the native properties controller and the agent import endpoints so both write
 * paths normalise amenities identically.
 */
export function sanitizePropertyAmenities<
  T extends {
    amenities?: string[];
    propertyClassification?: { subtypeId?: string };
    type?: any;
    propertyType?: string;
  },
>(body: T): T {
  if (!Array.isArray(body.amenities) || body.amenities.length === 0) return body;

  const subtypeId =
    body.propertyClassification?.subtypeId ||
    (typeof body.type === 'string' ? body.type : undefined) ||
    body.propertyType;

  // Always drop completely unknown ids (not in catalogue / legacy map)
  const known = body.amenities.filter((id) => Boolean(getAmenityById(id)));
  if (!subtypeId) {
    return { ...body, amenities: known };
  }

  const { valid } = validateAmenityIds(known, subtypeId);
  // Backward compatible: if validation would wipe a legacy listing's amenities, keep known ones
  return { ...body, amenities: valid.length > 0 ? valid : known };
}
