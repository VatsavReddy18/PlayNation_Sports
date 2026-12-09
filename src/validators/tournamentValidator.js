import { z } from 'zod';

const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/, 'Use local date and time as YYYY-MM-DDTHH:mm.');
const coordinate = (min, max) => z.number().finite().min(min).max(max);
const postalCode = z.string().trim().max(10).optional();

function coordinatePair(value, context) {
  if ((value.venueLat === undefined) !== (value.venueLng === undefined)) {
    context.addIssue({ code: 'custom', path: ['venueLat'], message: 'Latitude and longitude must be provided together.' });
  }
}

export const createTournamentSchema = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(5000).optional().default(''),
  sport: z.string().trim().min(1).max(40).optional().default('pickleball'),
  eventType: z.enum(['tournament', 'league', 'meetup']).optional().default('tournament'),
  country: z.enum(['IN', 'US']),
  state: z.string().trim().max(8).optional(),
  city: z.string().trim().min(1).max(100),
  timezone: z.string().trim().min(1).max(80).optional(),
  venueName: z.string().trim().max(160).optional().default(''),
  venueAddress: z.string().trim().max(300).optional().default(''),
  venuePostalCode: postalCode,
  venueLat: coordinate(-90, 90).optional(),
  venueLng: coordinate(-180, 180).optional(),
  startAt: localDateTime,
  endAt: localDateTime,
  registrationOpensAt: localDateTime.optional(),
  registrationClosesAt: localDateTime.optional(),
  customRules: z.string().trim().max(10000).optional().default(''),
  currency: z.unknown().optional()
}).strict().superRefine(coordinatePair);

export const updateTournamentSchema = z.object({
  name: z.string().trim().min(3).max(120).optional(),
  description: z.string().trim().max(5000).optional(),
  sport: z.string().trim().min(1).max(40).optional(),
  eventType: z.enum(['tournament', 'league', 'meetup']).optional(),
  country: z.enum(['IN', 'US']).optional(),
  state: z.string().trim().max(8).optional(),
  city: z.string().trim().min(1).max(100).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  venueName: z.string().trim().max(160).optional(),
  venueAddress: z.string().trim().max(300).optional(),
  venuePostalCode: postalCode,
  venueLat: coordinate(-90, 90).nullable().optional(),
  venueLng: coordinate(-180, 180).nullable().optional(),
  startAt: localDateTime.optional(),
  endAt: localDateTime.optional(),
  registrationOpensAt: localDateTime.nullable().optional(),
  registrationClosesAt: localDateTime.nullable().optional(),
  customRules: z.string().trim().max(10000).optional(),
  currency: z.unknown().optional()
}).strict().superRefine(coordinatePair);

export const staffListSchema = z.array(z.object({
  email: z.string().trim().email().max(254),
  role: z.enum(['cohost', 'scorekeeper'])
}).strict()).max(50);

export const cancelTournamentSchema = z.object({
  reason: z.string().trim().min(5).max(1000)
}).strict();

export const tournamentRulesSchema = z.object({
  customRules: z.string().trim().max(10000)
}).strict();

export const emptyBodySchema = z.object({}).strict();

export const createDivisionSchema = z.object({
  name: z.string().trim().min(2).max(100),
  format: z.enum(['singles', 'doubles', 'mixed_doubles']),
  skillLevel: z.enum(['beginner', 'intermediate', 'advanced', 'open']).optional().default('open'),
  minAge: z.number().int().min(0).max(120).nullable().optional().default(null),
  feeMinor: z.number().int('Entry fee must use whole minor units.').safe().min(0, 'Entry fee cannot be negative.').optional().default(0),
  maxTeams: z.number().int().min(2).max(4096),
  scoringRules: z.record(z.string(), z.unknown()).optional().default({})
}).strict();

export function parseTournamentSearch(searchParams) {
  const schema = z.object({
    query: z.string().trim().min(1).max(200).optional(),
    country: z.enum(['IN', 'US']).optional(),
    state: z.string().trim().max(8).optional(),
    city: z.string().trim().min(1).max(100).optional(),
    sport: z.string().trim().max(40).optional(),
    startsAfter: z.string().datetime({ offset: true }).optional(),
    startsBefore: z.string().datetime({ offset: true }).optional(),
    latitude: z.coerce.number().finite().min(-90).max(90).optional(),
    longitude: z.coerce.number().finite().min(-180).max(180).optional(),
    radius: z.coerce.number().positive().max(20000).optional(),
    unit: z.enum(['km', 'miles']).optional(),
    page: z.coerce.number().int().min(1).max(100000).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(20)
  }).strict();
  const raw = Object.fromEntries(searchParams.entries());
  if (raw.lat !== undefined && raw.latitude === undefined) raw.latitude = raw.lat;
  if (raw.lng !== undefined && raw.longitude === undefined) raw.longitude = raw.lng;
  if (raw.q !== undefined && raw.query === undefined) raw.query = raw.q;
  delete raw.lat;
  delete raw.lng;
  delete raw.q;
  const parsed = schema.safeParse(raw);
  if (parsed.success && ((parsed.data.latitude === undefined) !== (parsed.data.longitude === undefined))) {
    return { success: false, error: { issues: [{ path: ['latitude'], message: 'Latitude and longitude must be provided together.' }] } };
  }
  if (parsed.success && (parsed.data.radius !== undefined) !== (parsed.data.latitude !== undefined)) {
    return { success: false, error: { issues: [{ path: ['radius'], message: 'A radius requires latitude and longitude.' }] } };
  }
  return parsed;
}
