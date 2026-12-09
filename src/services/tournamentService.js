import { randomUUID } from 'node:crypto';
import {
  cityFor, countryFor, formatMoney, formatPostalCode, maxEntryFeeMinor,
  regionConfig, stateFor, timezoneFor, validatePostalCode
} from '../../playnation_all_in_one_app/components/region-config.js';
import { ApiError } from '../middlewares/errorHandler.js';
import { requireTournamentManager, requireTournamentOwner, canReadTournament } from './tournamentPermissions.js';
import {
  getTournament, insertDivision, insertTournament, listPublishedTournaments,
  listTournamentStaff, replaceTournamentStaff, setTournamentStatus, tournamentDistanceKm,
  tournamentDivision, tournamentOwner, tournamentUsersExist, updateTournament
} from '../models/tournamentModel.js';

function invalid(message, field) {
  throw new ApiError(400, 'VALIDATION_ERROR', message, field ? [{ field, message }] : undefined);
}

export function validateTournamentRegion(country, city, state) {
  const countryConfig = countryFor(country);
  if (!countryConfig) return { error: 'Choose India or United States.', field: 'country' };
  const cityConfig = cityFor(country, city);
  if (!cityConfig) return { error: `Choose a city listed for ${countryConfig.name}.`, field: 'city' };
  if (state && (!stateFor(country, state) || state !== cityConfig.state)) {
    return { error: 'Choose the state or union territory that matches the selected city.', field: 'state' };
  }
  return { countryConfig, cityConfig };
}

export function validateTournamentPostalCode(value, country) {
  return value === undefined || value === '' || validatePostalCode(value, country);
}

function resolveTimezone(country, city, requested) {
  const fallback = city.timezone || country.defaultTimezone;
  if (requested === undefined) return fallback;
  const timezone = timezoneFor(country.code, requested);
  if (!timezone) invalid(`Choose a valid time zone for ${country.name}.`, 'timezone');
  return timezone;
}

function safeTimezoneParts(epoch, timezone) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
  });
  const values = Object.fromEntries(formatter.formatToParts(new Date(epoch)).map(part => [part.type, part.value]));
  return [Number(values.year), Number(values.month), Number(values.day), Number(values.hour), Number(values.minute), Number(values.second)];
}

export function localDateTimeToUtc(value, timezone) {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) invalid('Use local date and time as YYYY-MM-DDTHH:mm.', 'startAt');
  const wanted = match.slice(1).map(part => Number(part || 0));
  const [year, month, day, hour, minute, second] = wanted;
  const targetEpoch = Date.UTC(year, month - 1, day, hour, minute, second);
  const canonical = new Date(targetEpoch);
  if (canonical.getUTCFullYear() !== year || canonical.getUTCMonth() + 1 !== month || canonical.getUTCDate() !== day || canonical.getUTCHours() !== hour || canonical.getUTCMinutes() !== minute || canonical.getUTCSeconds() !== second) {
    invalid('Enter a real calendar date and time.', 'startAt');
  }
  const offsets = new Set();
  for (const hours of [-36, -24, -12, 0, 12, 24, 36]) {
    const sample = targetEpoch + hours * 60 * 60 * 1000;
    const local = safeTimezoneParts(sample, timezone);
    offsets.add(Date.UTC(local[0], local[1] - 1, local[2], local[3], local[4], local[5]) - sample);
  }
  const candidates = [...offsets].map(offset => targetEpoch - offset)
    .filter(candidate => safeTimezoneParts(candidate, timezone).every((part, index) => part === wanted[index]))
    .sort((a, b) => a - b);
  if (!candidates.length) invalid('That local time does not exist in the selected city because of a clock change.', 'startAt');
  return new Date(candidates[0]).toISOString();
}

export function validateEntryFee(feeMinor, country, env = (typeof process === 'undefined' ? {} : process.env)) {
  if (!Number.isSafeInteger(feeMinor) || feeMinor < 0) invalid('Entry fee must be a non-negative whole number of minor currency units.', 'feeMinor');
  const config = countryFor(country);
  const limit = maxEntryFeeMinor(country, env);
  if (feeMinor > limit) {
    const message = `Entry fee cannot exceed ${formatMoney(limit, config.currency)}.`;
    throw new ApiError(400, 'ENTRY_FEE_LIMIT', message, [{ field: 'feeMinor', message }]);
  }
  return feeMinor;
}

function validatedDates(input, timezone, fallback = {}) {
  const date = (value, prior) => value === undefined ? prior ?? null : value === null ? null : localDateTimeToUtc(value, timezone);
  const startAt = date(input.startAt, fallback.startAt);
  const endAt = date(input.endAt, fallback.endAt);
  const registrationOpensAt = date(input.registrationOpensAt, fallback.registrationOpensAt);
  const registrationClosesAt = date(input.registrationClosesAt, fallback.registrationClosesAt);
  if (startAt && endAt && new Date(endAt) <= new Date(startAt)) invalid('End time must be after start time.', 'endAt');
  if (registrationOpensAt && registrationClosesAt && new Date(registrationOpensAt) >= new Date(registrationClosesAt)) {
    invalid('Registration must open before it closes.', 'registrationClosesAt');
  }
  return { startAt, endAt, registrationOpensAt, registrationClosesAt };
}

function validateSport(sport) {
  const found = regionConfig.sports.find(item => item.id === sport || item.name.toLowerCase() === String(sport).toLowerCase());
  if (!found?.enabled) invalid('Pickleball is the only enabled sport for Phase 1A.', 'sport');
  return found.id;
}

function userCanCreate(user) {
  if (!user) throw new ApiError(401, 'UNAUTHORIZED', 'Please sign in to continue.');
  if (!['host', 'admin'].includes(user.role)) {
    throw new ApiError(403, 'HOST_REQUIRED', 'Become a host to create tournaments.');
  }
}

function assertDraft(tournament) {
  if (tournament.status !== 'draft') throw new ApiError(409, 'TOURNAMENT_NOT_DRAFT', 'Only a draft tournament can be edited.');
}

function prepareTournament(input, user, fallback = {}) {
  const country = input.country || fallback.country;
  const city = input.city || fallback.city;
  const regionChanged = Boolean(fallback.country && (fallback.country !== country || fallback.city !== city));
  const state = input.state === undefined ? (regionChanged ? undefined : fallback.state) : input.state;
  const region = validateTournamentRegion(country, city, state);
  if (region.error) invalid(region.error, region.field);
  const { countryConfig, cityConfig } = region;
  const requestedTimezone = input.timezone !== undefined ? input.timezone : (regionChanged ? undefined : fallback.timezone);
  const timezone = resolveTimezone(countryConfig, cityConfig, requestedTimezone);
  const rawPostal = input.venuePostalCode === undefined ? fallback.venuePostalCode : input.venuePostalCode;
  if (!validateTournamentPostalCode(rawPostal, country)) {
    invalid(`Enter a valid ${countryConfig.postalCodeLabel}.`, 'venuePostalCode');
  }
  const dates = validatedDates(input, timezone, fallback);
  const hasLat = input.venueLat !== undefined;
  const hasLng = input.venueLng !== undefined;
  const coordinatesProvided = hasLat && hasLng;
  const sameRegionCity = fallback.country === country && fallback.city === city;
  return {
    country: countryConfig.code,
    state: cityConfig.state,
    city: cityConfig.name,
    timezone,
    currency: countryConfig.currency,
    venuePostalCode: rawPostal ? formatPostalCode(rawPostal, countryConfig.code) : null,
    venueLat: coordinatesProvided ? input.venueLat : (sameRegionCity ? fallback.venueLat : cityConfig.latitude),
    venueLng: coordinatesProvided ? input.venueLng : (sameRegionCity ? fallback.venueLng : cityConfig.longitude),
    sport: validateSport(input.sport || fallback.sport || 'pickleball'),
    ...dates
  };
}

export function createTournament(db, user, input) {
  userCanCreate(user);
  const values = prepareTournament(input, user);
  const tournament = {
    id: randomUUID(), organizerId: user.id, name: input.name, description: input.description || '',
    sport: values.sport, eventType: input.eventType || 'tournament', country: values.country,
    state: values.state, city: values.city, currency: values.currency, timezone: values.timezone,
    venueName: input.venueName || '', venueAddress: input.venueAddress || '', venuePostalCode: values.venuePostalCode,
    venueLat: values.venueLat, venueLng: values.venueLng, startAt: values.startAt, endAt: values.endAt,
    registrationOpensAt: values.registrationOpensAt, registrationClosesAt: values.registrationClosesAt,
    customRules: input.customRules || ''
  };
  return insertTournament(db, tournament);
}

export function editTournament(db, user, id, input) {
  requireTournamentManager(db, user, id);
  const current = getTournament(db, id);
  assertDraft(current);
  const values = { ...input };
  delete values.currency;
  const regionInput = ['country', 'city', 'state', 'timezone'].some(key => values[key] !== undefined);
  const location = regionInput ? prepareTournament(values, user, current) : null;
  const timezone = location?.timezone || current.timezone;
  if (location) {
    values.country = location.country;
    values.state = location.state;
    values.city = location.city;
    values.currency = location.currency;
    values.timezone = location.timezone;
    if (values.venueLat === undefined && values.venueLng === undefined && values.city !== current.city) {
      values.venueLat = location.venueLat;
      values.venueLng = location.venueLng;
    }
  } else if (values.timezone !== undefined) values.timezone = resolveTimezone(countryFor(current.country), cityFor(current.country, current.city), values.timezone);
  if (values.sport !== undefined) values.sport = validateSport(values.sport);
  if (values.venuePostalCode !== undefined) {
    const targetCountry = location?.country || current.country;
    if (!validateTournamentPostalCode(values.venuePostalCode, targetCountry)) invalid(`Enter a valid ${countryFor(targetCountry).postalCodeLabel}.`, 'venuePostalCode');
    values.venuePostalCode = values.venuePostalCode ? formatPostalCode(values.venuePostalCode, targetCountry) : null;
  }
  if (values.startAt !== undefined || values.endAt !== undefined || values.registrationOpensAt !== undefined || values.registrationClosesAt !== undefined) {
    Object.assign(values, validatedDates(values, timezone, current));
  }
  return updateTournament(db, id, values);
}

export function publishTournament(db, user, id) {
  const current = requireTournamentOwner(db, user, id);
  assertDraft(current);
  const tournament = getTournament(db, id);
  if (!tournament.venueName.trim() || !tournament.venueAddress.trim()) invalid('Add the venue name and address before publishing.', 'venueName');
  if (!tournament.city || !tournament.state) invalid('Choose a valid city and state before publishing.', 'city');
  if (!Number.isFinite(tournament.venueLat) || !Number.isFinite(tournament.venueLng)) invalid('Add valid venue coordinates before publishing.', 'venueLat');
  if (!tournament.registrationOpensAt || !tournament.registrationClosesAt) invalid('Set registration open and close times before publishing.', 'registrationOpensAt');
  const startAt = new Date(tournament.startAt);
  const endAt = new Date(tournament.endAt);
  const registrationOpensAt = new Date(tournament.registrationOpensAt);
  const registrationClosesAt = new Date(tournament.registrationClosesAt);
  if (registrationOpensAt >= registrationClosesAt) invalid('Registration must open before it closes.', 'registrationClosesAt');
  if (registrationClosesAt > startAt) invalid('Registration must close by the tournament start.', 'registrationClosesAt');
  if (startAt > endAt) invalid('Tournament start must be before its end.', 'endAt');
  if (startAt <= new Date()) invalid('Choose a future start time before publishing.', 'startAt');
  const region = validateTournamentRegion(tournament.country, tournament.city, tournament.state);
  if (tournament.currency !== region.countryConfig.currency) invalid('Currency must match the tournament country.', 'currency');
  if (!tournament.divisions.length) invalid('Add at least one division before publishing.', 'divisions');
  return setTournamentStatus(db, id, 'published');
}

export function cancelTournament(db, user, id, reason) {
  const current = requireTournamentOwner(db, user, id);
  if (!['draft', 'published'].includes(current.status)) throw new ApiError(409, 'INVALID_STATUS_TRANSITION', 'Only a draft or published tournament can be cancelled.');
  const cleaned = String(reason || '').trim();
  if (cleaned.length < 5 || cleaned.length > 1000) invalid('Enter a cancellation reason between 5 and 1000 characters.', 'reason');
  return setTournamentStatus(db, id, 'cancelled', cleaned);
}

export function replaceStaff(db, user, tournamentId, members) {
  requireTournamentOwner(db, user, tournamentId);
  const owner = tournamentOwner(db, tournamentId);
  const emails = members.map(member => member.email.trim().toLowerCase());
  if (new Set(emails).size !== emails.length) invalid('Each staff email can appear only once.', 'staff');
  const existing = tournamentUsersExist(db, emails);
  if (existing.length !== emails.length) {
    const found = new Set(existing.map(account => account.email.toLowerCase()));
    const missing = emails.find(email => !found.has(email));
    throw new ApiError(404, 'STAFF_USER_NOT_FOUND', `No account exists for ${missing}.`);
  }
  const idByEmail = new Map(existing.map(account => [account.email.toLowerCase(), account.id]));
  const staff = members.map(member => ({ userId: idByEmail.get(member.email.trim().toLowerCase()), role: member.role }));
  if (staff.some(member => member.userId === owner.organizerId)) invalid('The organizer cannot be added as tournament staff.', 'staff');
  return replaceTournamentStaff(db, tournamentId, staff);
}

export function editTournamentRules(db, user, tournamentId, input) {
  const current = requireTournamentManager(db, user, tournamentId);
  if (current.status === 'cancelled' || current.status === 'completed') throw new ApiError(409, 'TOURNAMENT_CLOSED', 'Rules cannot be changed on a closed tournament.');
  return updateTournament(db, tournamentId, { customRules: input.customRules });
}

export function createDivision(db, user, tournamentId, input) {
  requireTournamentManager(db, user, tournamentId);
  const current = getTournament(db, tournamentId);
  assertDraft(current);
  validateEntryFee(input.feeMinor, current.country);
  const division = { id: randomUUID(), tournamentId, ...input };
  try { return insertDivision(db, division); }
  catch (error) {
    if (String(error.message).includes('UNIQUE constraint failed: divisions.tournament_id, divisions.name')) throw new ApiError(409, 'DIVISION_EXISTS', 'A division with that name already exists in this tournament.');
    throw error;
  }
}

export function searchTournaments(db, filters) {
  if (filters.sport) validateSport(filters.sport);
  const country = filters.country ? countryFor(filters.country) : null;
  const unit = filters.unit || country?.distanceUnit || 'km';
  if (country && filters.unit && filters.unit !== country.distanceUnit) invalid(`Use ${country.distanceUnit} for ${country.name} search.`, 'unit');
  const rows = listPublishedTournaments(db, filters);
  let results = rows;
  if (filters.latitude !== undefined && filters.longitude !== undefined) {
    const radius = filters.radius;
    results = rows.map(tournament => {
      const distanceKm = tournamentDistanceKm({ latitude: filters.latitude, longitude: filters.longitude }, tournament);
      const distance = unit === 'miles' ? distanceKm * 0.621371 : distanceKm;
      return { ...tournament, distance, distanceUnit: unit };
    }).filter(tournament => tournament.distance <= radius);
  }
  const total = results.length;
  const offset = (filters.page - 1) * filters.limit;
  return { tournaments: results.slice(offset, offset + filters.limit), pagination: { total, page: filters.page, limit: filters.limit, pages: Math.ceil(total / filters.limit) } };
}

export function readTournament(db, id, user) {
  const tournament = getTournament(db, id);
  if (!tournament || !canReadTournament(db, user, id)) throw new ApiError(404, 'TOURNAMENT_NOT_FOUND', 'Tournament was not found.');
  return tournament;
}

export function readTournamentDivisions(db, id, user) {
  return readTournament(db, id, user).divisions;
}
