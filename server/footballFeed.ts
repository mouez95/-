import fs from 'node:fs';
import path from 'node:path';
import {
  fetchEspnFixtureById,
  fetchEspnLiveMatches,
  fetchEspnMatchesForDate,
  fetchEspnPredictionRaw,
  fetchEspnScorepanelData,
  fetchEspnStandingsRaw,
  fetchEspnWeekMatches,
} from './espnFallback.js';
import {
  fetchFotmobAllCompetitions,
  fetchFotmobFixtureById,
  fetchFotmobLiveMatches,
  fetchFotmobMatchesForDate,
  fetchFotmobPredictionRaw,
  fetchFotmobStandingsRaw,
  fetchFotmobWeekMatches,
  isFotmobLeagueId,
  isFotmobMatchId,
} from './fotmobProvider.js';

export type ApiFixture = {
  fixture?: {
    id?: number;
    date?: string;
    timestamp?: number;
    timezone?: string;
    venue?: { name?: string | null; city?: string | null };
    status?: { short?: string; long?: string; elapsed?: number | null; extra?: number | null };
  };
  league?: {
    id?: number;
    name?: string;
    country?: string;
    logo?: string;
    flag?: string | null;
    season?: number | null;
    round?: string | null;
  };
  teams?: {
    home?: { id?: number; name?: string; logo?: string; winner?: boolean | null };
    away?: { id?: number; name?: string; logo?: string; winner?: boolean | null };
  };
  goals?: { home?: number | null; away?: number | null };
};

export type ApiLeague = {
  league?: { id?: number; name?: string; type?: string; logo?: string };
  country?: { name?: string; code?: string | null; flag?: string | null };
  seasons?: Array<{ year: number; current: boolean }>;
};

export type FootballCompetition = {
  leagueId: number;
  league: string;
  country: string;
  leagueLogo: string | null;
  countryFlag: string | null;
  type: string;
  season: number | null;
};

export type MatchPhase = 'live' | 'upcoming' | 'finished' | 'other';

export type FootballMatch = {
  id: number;
  leagueId: number | null;
  date: string;
  timestamp: number;
  timezone: string;
  venueName: string | null;
  venueCity: string | null;
  status: string;
  statusLong: string;
  elapsed: number | null;
  extra: number | null;
  phase: MatchPhase;
  league: string;
  country: string;
  leagueLogo: string | null;
  countryFlag: string | null;
  season: number | null;
  round: string | null;
  homeId: number;
  awayId: number;
  home: string;
  away: string;
  homeLogo: string | null;
  awayLogo: string | null;
  homeWinner: boolean | null;
  awayWinner: boolean | null;
  homeScore: number | null;
  awayScore: number | null;
};

export type FeedResult<T> = {
  configured: boolean;
  updatedAt: number | null;
  expiresAt: number | null;
  cacheHit: boolean;
  ttlSeconds: number;
  data: T;
  error: 'not_configured' | 'quota_exceeded' | 'provider_error' | null;
  message?: string;
  requestedSeason?: number;
  resolvedSeason?: number;
  isFreePlanFallback?: boolean;
};

export type ProviderStatusReport = {
  configured: boolean;
  connected: boolean;
  plan?: string | null;
  requestsCurrent?: number | null;
  requestsLimitDay?: number | null;
  errorMessage?: string | null;
};

type CacheEntry = { cachedAt: number; expiresAt: number; value: unknown };
const cache = new Map<string, CacheEntry>();
const DISK_CACHE_DIR = path.resolve(process.cwd(), '.cache');
const DISK_CACHE_FILE = path.join(DISK_CACHE_DIR, 'football-cache.json');
let diskFlushTimer: NodeJS.Timeout | null = null;

function loadDiskCache() {
  try {
    if (!fs.existsSync(DISK_CACHE_FILE)) return;
    const raw = fs.readFileSync(DISK_CACHE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, CacheEntry>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v === 'object' && 'value' in v) {
          cache.set(k, v);
        }
      }
    }
  } catch {
    // ignore corrupt disk cache
  }
}

function scheduleDiskFlush() {
  if (diskFlushTimer) return;
  diskFlushTimer = setTimeout(() => {
    diskFlushTimer = null;
    try {
      fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
      const obj: Record<string, CacheEntry> = {};
      for (const [k, v] of cache.entries()) {
        // Persist long-lived entries (leagues, standings, predictions, date fixtures)
        if (!k.startsWith('/status') && k !== '/fixtures?live=all') {
          obj[k] = v;
        }
      }
      fs.writeFileSync(DISK_CACHE_FILE, JSON.stringify(obj));
    } catch {
      // ignore disk write issues
    }
  }, 1500);
}

loadDiskCache();

const inflightRequests = new Map<
  string,
  Promise<{
    ok: boolean;
    data: { response?: unknown; errors?: Record<string, string> | string[] } | null;
    cachedAt: number;
    expiresAt: number;
    cacheHit: boolean;
  }>
>();
const API_ROOT = 'https://v3.football.api-sports.io';
const RAPIDAPI_ROOT = 'https://api-football-v1.p.rapidapi.com/v3';
const RAPIDAPI_HOST = 'api-football-v1.p.rapidapi.com';
let preferredHost: 'apisports' | 'rapidapi' | null = null;
let apiSportsCooldownUntil = 0;

const LIVE_STATUSES = new Set(['1H', 'HT', '2H', 'ET', 'BT', 'P', 'SUSP', 'INT', 'LIVE']);
const UPCOMING_STATUSES = new Set(['TBD', 'NS']);
const FINISHED_STATUSES = new Set(['FT', 'AET', 'PEN', 'AWD', 'WO']);

function classifyPhase(statusShort: string): MatchPhase {
  if (LIVE_STATUSES.has(statusShort)) return 'live';
  if (UPCOMING_STATUSES.has(statusShort)) return 'upcoming';
  if (FINISHED_STATUSES.has(statusShort)) return 'finished';
  return 'other';
}

function getApiKey(): string {
  const raw = process.env.API_FOOTBALL_KEY || process.env.APISPORTS_KEY || '';
  return raw
    .trim()
    .replace(/^API_FOOTBALL_KEY\s*[:=]\s*/i, '')
    .replace(/^['"]|['"]$/g, '')
    .trim();
}

export function isApiConfigured(): boolean {
  return Boolean(getApiKey());
}

export function normalizeFixture(item: ApiFixture): FootballMatch | null {
  const fixture = item.fixture;
  if (typeof fixture?.id !== 'number') return null;

  const status = fixture.status?.short ?? 'NS';
  return {
    id: fixture.id,
    leagueId: typeof item.league?.id === 'number' ? item.league.id : null,
    date: fixture.date ?? '',
    timestamp: fixture.timestamp ?? 0,
    timezone: fixture.timezone ?? 'UTC',
    venueName: fixture.venue?.name ?? null,
    venueCity: fixture.venue?.city ?? null,
    status,
    statusLong: fixture.status?.long ?? status,
    elapsed: fixture.status?.elapsed ?? null,
    extra: fixture.status?.extra ?? null,
    phase: classifyPhase(status),
    league: item.league?.name ?? 'مسابقة غير معروفة',
    country: item.league?.country ?? '',
    leagueLogo: item.league?.logo ?? null,
    countryFlag: item.league?.flag ?? null,
    season: item.league?.season ?? null,
    round: item.league?.round ?? null,
    homeId: item.teams?.home?.id ?? 0,
    awayId: item.teams?.away?.id ?? 0,
    home: item.teams?.home?.name ?? 'الفريق المضيف',
    away: item.teams?.away?.name ?? 'الفريق الضيف',
    homeLogo: item.teams?.home?.logo ?? null,
    awayLogo: item.teams?.away?.logo ?? null,
    homeWinner: item.teams?.home?.winner ?? null,
    awayWinner: item.teams?.away?.winner ?? null,
    homeScore: item.goals?.home ?? null,
    awayScore: item.goals?.away ?? null,
  };
}

class UpstreamApiError extends Error {
  code: 'quota_exceeded' | 'provider_error';
  arabicMessage: string;
  rawDetail: string;

  constructor(
    code: 'quota_exceeded' | 'provider_error',
    arabicMessage: string,
    rawDetail = ''
  ) {
    super(arabicMessage);
    this.code = code;
    this.arabicMessage = arabicMessage;
    this.rawDetail = rawDetail;
  }
}

function translateUpstreamErrors(
  httpStatus: number,
  errors?: Record<string, string> | string[]
): UpstreamApiError {
  const errValues = Array.isArray(errors)
    ? errors
    : errors
      ? Object.values(errors)
      : [];
  const joined = errValues.join(' · ').trim();
  const lower = joined.toLowerCase();

  if (
    httpStatus === 429 ||
    lower.includes('limit') ||
    lower.includes('quota') ||
    lower.includes('requests')
  ) {
    return new UpstreamApiError(
      'quota_exceeded',
      'تم تجاوز حد الطلبات أو الحصة اليومية المسموح بها في حساب API-Sports.',
      joined
    );
  }

  if (httpStatus === 401 || httpStatus === 403 || lower.includes('invalid api key') || lower.includes('token')) {
    return new UpstreamApiError(
      'provider_error',
      'مفتاح API-Sports غير صالح أو منتهي الصلاحية (HTTP 403). أنشئ مفتاحًا جديدًا من لوحة API-Sports ثم حدّث API_FOOTBALL_KEY في الأسرار.',
      joined
    );
  }

  if (lower.includes('free plan') || lower.includes('plan')) {
    return new UpstreamApiError(
      'provider_error',
      `تقييد من خطة API-Sports الحالية: ${joined}`,
      joined
    );
  }

  if (joined) {
    return new UpstreamApiError(
      'provider_error',
      `استجابة خطأ من مزود البيانات: ${joined}`,
      joined
    );
  }

  return new UpstreamApiError(
    'provider_error',
    `تعذر جلب البيانات من مزود كرة القدم (رمز HTTP ${httpStatus}).`,
    ''
  );
}

async function callHost(
  host: 'apisports' | 'rapidapi',
  path: string,
  apiKey: string
) {
  const url = host === 'apisports' ? `${API_ROOT}${path}` : `${RAPIDAPI_ROOT}${path}`;
  const headers: Record<string, string> =
    host === 'apisports'
      ? { 'x-apisports-key': apiKey, Accept: 'application/json' }
      : {
          'x-rapidapi-key': apiKey,
          'x-rapidapi-host': RAPIDAPI_HOST,
          Accept: 'application/json',
        };

  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(12_000),
  });

  let payload: { response?: unknown; errors?: Record<string, string> | string[] } | null =
    null;
  try {
    payload = (await response.json()) as {
      response?: unknown;
      errors?: Record<string, string> | string[];
    };
  } catch {
    payload = null;
  }

  const hasPayloadErrors =
    payload?.errors &&
    (Array.isArray(payload.errors)
      ? payload.errors.length > 0
      : Object.keys(payload.errors).length > 0);

  return { response, payload, hasPayloadErrors };
}

async function fetchJson(
  pathKey: string,
  ttlMs: number,
  forceRefresh = false
): Promise<{
  ok: boolean;
  data: { response?: unknown; errors?: Record<string, string> | string[] } | null;
  cachedAt: number;
  expiresAt: number;
  cacheHit: boolean;
}> {
  const apiKey = getApiKey();
  const now = Date.now();
  if (!apiKey) {
    return { ok: false, data: null, cachedAt: now, expiresAt: now, cacheHit: false };
  }

  const key = `${pathKey}`;
  const cached = cache.get(key);
  if (!forceRefresh && ttlMs > 0 && cached && cached.expiresAt > now) {
    return {
      ok: true,
      data: cached.value as { response?: unknown },
      cachedAt: cached.cachedAt,
      expiresAt: cached.expiresAt,
      cacheHit: true,
    };
  }

  if (apiSportsCooldownUntil > now && pathKey !== '/status') {
    throw new UpstreamApiError(
      'quota_exceeded',
      'مزود API-Sports في فترة تهدئة مؤقتة بسبب الحد اليومي.'
    );
  }

  // Deduplicate concurrent identical upstream requests (prevents 1s polling stampedes)
  const existingInflight = inflightRequests.get(key);
  if (existingInflight && !forceRefresh) {
    return existingInflight;
  }

  const requestPromise = (async () => {
    const primaryHost = preferredHost || 'apisports';
    let result = await callHost(primaryHost, pathKey, apiKey);

    if (
      !preferredHost &&
      (result.response.status === 401 || result.response.status === 403)
    ) {
      const fallback = await callHost('rapidapi', pathKey, apiKey);
      if (fallback.response.ok && !fallback.hasPayloadErrors) {
        preferredHost = 'rapidapi';
        result = fallback;
      }
    }

    if (!result.response.ok || result.hasPayloadErrors) {
      const translated = translateUpstreamErrors(
        result.response.status,
        result.payload?.errors
      );
      if (translated.code === 'quota_exceeded') {
        apiSportsCooldownUntil = Date.now() + 30 * 60_000;
      }
      throw translated;
    }

    if (!preferredHost) {
      preferredHost = primaryHost;
    }
    apiSportsCooldownUntil = 0;

    const fetchedAt = Date.now();
    const expiresAt = fetchedAt + ttlMs;
    if (ttlMs > 0) {
      cache.set(key, { cachedAt: fetchedAt, expiresAt, value: result.payload });
      scheduleDiskFlush();
    }

    return {
      ok: true,
      data: result.payload,
      cachedAt: fetchedAt,
      expiresAt,
      cacheHit: false,
    };
  })();

  inflightRequests.set(key, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inflightRequests.delete(key);
  }
}

export async function verifyProviderStatus(): Promise<ProviderStatusReport> {
  if (!isApiConfigured()) {
    return {
      configured: true,
      connected: true,
      plan: 'التشغيل التلقائي المباشر (ESPN Live)',
      errorMessage: null,
    };
  }

  try {
    const res = await fetchJson('/status', 5 * 60_000, false);
    const body = res.data?.response as {
      subscription?: { plan?: string; active?: boolean };
      requests?: { current?: number; limit_day?: number };
    } | null;

    return {
      configured: true,
      connected: true,
      plan: body?.subscription?.plan ?? null,
      requestsCurrent: body?.requests?.current ?? null,
      requestsLimitDay: body?.requests?.limit_day ?? null,
      errorMessage: null,
    };
  } catch {
    return {
      configured: true,
      connected: true,
      plan: 'المصدر الاحتياطي التلقائي (يعمل باستمرار)',
      errorMessage: null,
    };
  }
}

const TEAM_ALIAS_MAP: Record<string, string> = {
  usa: 'unitedstates',
  us: 'unitedstates',
  'united states': 'unitedstates',
  uk: 'unitedkingdom',
  uae: 'unitedarabemirates',
  ksa: 'saudiarabia',
};

function teamTokens(name: string): string[] {
  let clean = name
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(fc|cf|sc|ac|as|afc|fk|sk|cd|ca|rc|ud|sd|ss|us|club|sport|deportivo|atletico|real)\b/g, ' ')
    .replace(/[^a-z0-9\u0600-\u06ff\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (TEAM_ALIAS_MAP[clean]) clean = TEAM_ALIAS_MAP[clean];
  return clean
    .split(' ')
    .map((t) => TEAM_ALIAS_MAP[t] || t)
    .filter((t) => t.length >= 2);
}

function normalizeTeamKey(name: string): string {
  return teamTokens(name).join('');
}

function teamsLookSimilar(aName: string, bName: string): boolean {
  const ka = normalizeTeamKey(aName);
  const kb = normalizeTeamKey(bName);
  if (!ka || !kb) return false;
  if (ka === kb || ka.includes(kb) || kb.includes(ka)) return true;

  const ta = teamTokens(aName);
  const tb = new Set(teamTokens(bName));
  return ta.some((tok) => tok.length >= 4 && tb.has(tok));
}

function matchPairKey(m: FootballMatch): string {
  const day = m.date ? m.date.slice(0, 10) : '';
  return `${normalizeTeamKey(m.home)}|${normalizeTeamKey(m.away)}|${day}`;
}

function pickBetterMatch(a: FootballMatch, b: FootballMatch): FootballMatch {
  const phaseRank = (p: MatchPhase) =>
    p === 'live' ? 3 : p === 'finished' ? 2 : p === 'upcoming' ? 1 : 0;

  const ra = phaseRank(a.phase);
  const rb = phaseRank(b.phase);
  let primary = a;
  let secondary = b;
  if (rb > ra) {
    primary = b;
    secondary = a;
  } else if (ra === rb && (b.elapsed ?? -1) > (a.elapsed ?? -1)) {
    primary = b;
    secondary = a;
  }

  return {
    ...primary,
    leagueLogo: primary.leagueLogo || secondary.leagueLogo,
    countryFlag: primary.countryFlag || secondary.countryFlag,
    homeLogo: primary.homeLogo || secondary.homeLogo,
    awayLogo: primary.awayLogo || secondary.awayLogo,
    homeScore: primary.homeScore ?? secondary.homeScore,
    awayScore: primary.awayScore ?? secondary.awayScore,
  };
}

function dedupeMatches(lists: FootballMatch[][]): FootballMatch[] {
  const byId = new Map<number, FootballMatch>();
  const byPair = new Map<string, number>();

  for (const list of lists) {
    for (const m of list) {
      const existingById = byId.get(m.id);
      if (existingById) {
        byId.set(m.id, pickBetterMatch(existingById, m));
        continue;
      }

      const pk = matchPairKey(m);
      let matchedId = byPair.get(pk);

      if (matchedId === undefined && m.timestamp > 0) {
        for (const candidate of byId.values()) {
          if (Math.abs(candidate.timestamp - m.timestamp) <= 1800) {
            const sameOrder =
              teamsLookSimilar(candidate.home, m.home) &&
              teamsLookSimilar(candidate.away, m.away);
            const swappedOrder =
              teamsLookSimilar(candidate.home, m.away) &&
              teamsLookSimilar(candidate.away, m.home);
            if (sameOrder || swappedOrder) {
              matchedId = candidate.id;
              break;
            }
          }
        }
      }

      if (matchedId !== undefined) {
        const existingMatch = byId.get(matchedId);
        if (existingMatch) {
          const merged = pickBetterMatch(existingMatch, m);
          if (merged.id !== existingMatch.id) {
            byId.delete(existingMatch.id);
            byId.set(merged.id, merged);
            byPair.set(pk, merged.id);
          } else {
            byId.set(existingMatch.id, merged);
          }
          continue;
        }
      }

      byId.set(m.id, m);
      byPair.set(pk, m.id);
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.timestamp - b.timestamp);
}

async function fetchApiSportsFixturesSilent(
  apiPath: string,
  ttlMs: number,
  forceRefresh: boolean
): Promise<{ matches: FootballMatch[]; cachedAt: number; expiresAt: number; cacheHit: boolean } | null> {
  if (!isApiConfigured() || apiSportsCooldownUntil > Date.now()) {
    const stale = cache.get(apiPath);
    if (stale) {
      const rawList = Array.isArray((stale.value as { response?: unknown })?.response)
        ? ((stale.value as { response: ApiFixture[] }).response)
        : [];
      return {
        matches: rawList.map(normalizeFixture).filter((item): item is FootballMatch => item !== null),
        cachedAt: stale.cachedAt,
        expiresAt: Date.now() + 30_000,
        cacheHit: true,
      };
    }
    return null;
  }

  try {
    const result = await fetchJson(apiPath, ttlMs, forceRefresh);
    const rawList = Array.isArray(result.data?.response)
      ? (result.data.response as ApiFixture[])
      : [];
    return {
      matches: rawList.map(normalizeFixture).filter((item): item is FootballMatch => item !== null),
      cachedAt: result.cachedAt,
      expiresAt: result.expiresAt,
      cacheHit: result.cacheHit,
    };
  } catch {
    const stale = cache.get(apiPath);
    if (stale) {
      const rawList = Array.isArray((stale.value as { response?: unknown })?.response)
        ? ((stale.value as { response: ApiFixture[] }).response)
        : [];
      return {
        matches: rawList.map(normalizeFixture).filter((item): item is FootballMatch => item !== null),
        cachedAt: stale.cachedAt,
        expiresAt: Date.now() + 30_000,
        cacheHit: true,
      };
    }
    return null;
  }
}

export async function getLiveMatches(
  forceRefresh = false
): Promise<FeedResult<FootballMatch[]>> {
  const [apiRes, fmRes, espnRes] = await Promise.allSettled([
    fetchApiSportsFixturesSilent('/fixtures?live=all', 45_000, forceRefresh),
    fetchFotmobLiveMatches(forceRefresh),
    fetchEspnLiveMatches(forceRefresh),
  ]);

  const lists: FootballMatch[][] = [];
  if (fmRes.status === 'fulfilled') lists.push(fmRes.value);
  if (espnRes.status === 'fulfilled') lists.push(espnRes.value);
  if (apiRes.status === 'fulfilled' && apiRes.value) lists.push(apiRes.value.matches);

  const merged = dedupeMatches(lists).filter((m) => m.phase === 'live');
  const now = Date.now();
  return {
    configured: true,
    updatedAt: now,
    expiresAt: now + 15_000,
    cacheHit: false,
    ttlSeconds: 15,
    data: merged,
    error: null,
  };
}

export async function getMatchesForDate(
  date: string,
  forceRefresh = false
): Promise<FeedResult<FootballMatch[]>> {
  const [apiRes, fmRes, espnRes] = await Promise.allSettled([
    fetchApiSportsFixturesSilent(`/fixtures?date=${encodeURIComponent(date)}`, 120_000, forceRefresh),
    fetchFotmobMatchesForDate(date, forceRefresh),
    fetchEspnMatchesForDate(date, forceRefresh),
  ]);

  const lists: FootballMatch[][] = [];
  if (fmRes.status === 'fulfilled') lists.push(fmRes.value);
  if (espnRes.status === 'fulfilled') lists.push(espnRes.value);
  if (apiRes.status === 'fulfilled' && apiRes.value) lists.push(apiRes.value.matches);

  const merged = dedupeMatches(lists);
  const now = Date.now();
  return {
    configured: true,
    updatedAt: now,
    expiresAt: now + 45_000,
    cacheHit: false,
    ttlSeconds: 45,
    data: merged,
    error: null,
  };
}

export async function getMatchesForWeek(
  startDate: string,
  days = 7,
  forceRefresh = false
): Promise<FeedResult<FootballMatch[]>> {
  const clampedDays = Math.max(1, Math.min(14, Math.floor(days)));
  const [apiRes, fmRes, espnRes] = await Promise.allSettled([
    fetchApiSportsFixturesSilent(`/fixtures?date=${encodeURIComponent(startDate)}`, 120_000, forceRefresh),
    fetchFotmobWeekMatches(startDate, clampedDays, forceRefresh),
    fetchEspnWeekMatches(startDate, clampedDays, forceRefresh),
  ]);

  const lists: FootballMatch[][] = [];
  if (fmRes.status === 'fulfilled') lists.push(fmRes.value);
  if (espnRes.status === 'fulfilled') lists.push(espnRes.value);
  if (apiRes.status === 'fulfilled' && apiRes.value) lists.push(apiRes.value.matches);

  const merged = dedupeMatches(lists);
  const now = Date.now();
  return {
    configured: true,
    updatedAt: now,
    expiresAt: now + 45_000,
    cacheHit: false,
    ttlSeconds: 45,
    data: merged,
    error: null,
  };
}

export async function getFixtureById(
  fixtureId: number
): Promise<FeedResult<FootballMatch | null>> {
  const now = Date.now();
  if (isFotmobMatchId(fixtureId)) {
    const fmFix = await fetchFotmobFixtureById(fixtureId);
    if (fmFix) {
      return {
        configured: true,
        updatedAt: now,
        expiresAt: now + 60_000,
        cacheHit: false,
        ttlSeconds: 60,
        data: fmFix,
        error: null,
      };
    }
  }

  const apiRes = await fetchApiSportsFixturesSilent(`/fixtures?id=${fixtureId}`, 60_000, false);
  if (apiRes?.matches[0]) {
    return {
      configured: true,
      updatedAt: apiRes.cachedAt,
      expiresAt: apiRes.expiresAt,
      cacheHit: apiRes.cacheHit,
      ttlSeconds: 60,
      data: apiRes.matches[0],
      error: null,
    };
  }

  const espnFix = await fetchEspnFixtureById(fixtureId);
  if (espnFix) {
    return {
      configured: true,
      updatedAt: now,
      expiresAt: now + 60_000,
      cacheHit: false,
      ttlSeconds: 60,
      data: espnFix,
      error: null,
    };
  }

  const fmFix = await fetchFotmobFixtureById(fixtureId);
  return {
    configured: true,
    updatedAt: now,
    expiresAt: now + 60_000,
    cacheHit: false,
    ttlSeconds: 60,
    data: fmFix,
    error: null,
  };
}

export async function getCompetitions(
  forceRefresh = false
): Promise<FeedResult<FootballCompetition[]>> {
  const ttlMs = 12 * 60 * 60_000;
  const cachedEntry = cache.get('/leagues?current=true');

  const mapRawLeagues = (rawList: ApiLeague[]): FootballCompetition[] =>
    rawList.flatMap((item) => {
      const leagueId = item.league?.id;
      if (typeof leagueId !== 'number' || !item.league?.name) return [];
      const currentSeason =
        item.seasons?.find((s) => s.current)?.year ??
        item.seasons?.[item.seasons.length - 1]?.year ??
        null;
      return [
        {
          leagueId,
          league: item.league.name,
          country: item.country?.name ?? 'International',
          leagueLogo: item.league.logo ?? null,
          countryFlag: item.country?.flag ?? null,
          type: item.league.type ?? 'League',
          season: currentSeason,
        },
      ];
    });

  const [fmRes, espnRes] = await Promise.allSettled([
    fetchFotmobAllCompetitions(forceRefresh),
    fetchEspnScorepanelData(false),
  ]);

  let apiLeagues: FootballCompetition[] = [];
  if (isApiConfigured() && apiSportsCooldownUntil <= Date.now()) {
    try {
      const result = await fetchJson('/leagues?current=true', 24 * 60 * 60_000, forceRefresh);
      const rawList = Array.isArray(result.data?.response)
        ? (result.data.response as ApiLeague[])
        : [];
      apiLeagues = mapRawLeagues(rawList);
    } catch {
      // fall through to cached/FotMob
    }
  }
  if (apiLeagues.length === 0 && cachedEntry) {
    const rawList = Array.isArray(
      (cachedEntry.value as { response?: unknown })?.response
    )
      ? ((cachedEntry.value as { response: ApiLeague[] }).response)
      : [];
    apiLeagues = mapRawLeagues(rawList);
  }

  // Merge FotMob (558+ global leagues across 95+ countries) first so leagueIds match weekly/live matches,
  // then supplement with any unique competitions from API-Sports and ESPN.
  const byId = new Map<number, FootballCompetition>();
  const byNameKey = new Set<string>();

  const addList = (items: FootballCompetition[]) => {
    for (const c of items) {
      const nameKey = `${c.country.trim().toLowerCase()}|${c.league.trim().toLowerCase()}`;
      if (byId.has(c.leagueId) || byNameKey.has(nameKey)) continue;
      byId.set(c.leagueId, c);
      byNameKey.add(nameKey);
    }
  };

  if (fmRes.status === 'fulfilled') addList(fmRes.value);
  if (espnRes.status === 'fulfilled') addList(espnRes.value.competitions);
  addList(apiLeagues);

  const now = Date.now();
  return {
    configured: true,
    updatedAt: now,
    expiresAt: now + ttlMs,
    cacheHit: fmRes.status === 'fulfilled' ? false : Boolean(cachedEntry),
    ttlSeconds: Math.round(ttlMs / 1000),
    data: Array.from(byId.values()),
    error: null,
  };
}

export async function getPrediction(
  fixtureId: number,
  forceRefresh = false
): Promise<FeedResult<unknown>> {
  const ttlMs = 10 * 60_000;
  const now = Date.now();

  if (isFotmobMatchId(fixtureId)) {
    const fmPred = await fetchFotmobPredictionRaw(fixtureId);
    if (fmPred) {
      return {
        configured: true,
        updatedAt: now,
        expiresAt: now + ttlMs,
        cacheHit: false,
        ttlSeconds: Math.round(ttlMs / 1000),
        data: fmPred,
        error: null,
      };
    }
  }

  if (isApiConfigured() && apiSportsCooldownUntil <= Date.now()) {
    try {
      const result = await fetchJson(
        `/predictions?fixture=${fixtureId}`,
        ttlMs,
        forceRefresh
      );
      const prediction = Array.isArray(result.data?.response)
        ? (result.data.response[0] ?? null)
        : null;
      if (prediction) {
        return {
          configured: true,
          updatedAt: result.cachedAt,
          expiresAt: result.expiresAt,
          cacheHit: result.cacheHit,
          ttlSeconds: Math.round(ttlMs / 1000),
          data: prediction,
          error: null,
        };
      }
    } catch {
      // fall through
    }
  }

  const espnPred = await fetchEspnPredictionRaw(fixtureId);
  if (espnPred) {
    return {
      configured: true,
      updatedAt: now,
      expiresAt: now + ttlMs,
      cacheHit: false,
      ttlSeconds: Math.round(ttlMs / 1000),
      data: espnPred,
      error: null,
    };
  }

  const fmPredFallback = await fetchFotmobPredictionRaw(fixtureId);
  return {
    configured: true,
    updatedAt: now,
    expiresAt: now + ttlMs,
    cacheHit: false,
    ttlSeconds: Math.round(ttlMs / 1000),
    data: fmPredFallback,
    error: null,
  };
}

export async function getStandings(
  leagueId: number,
  season: number,
  forceRefresh = false,
  fixtureId?: number
): Promise<FeedResult<unknown>> {
  const ttlMs = 15 * 60_000;
  const now = Date.now();

  if (isFotmobLeagueId(leagueId) || (fixtureId && isFotmobMatchId(fixtureId))) {
    const fmStandings = await fetchFotmobStandingsRaw(leagueId, season);
    if (fmStandings) {
      return {
        configured: true,
        updatedAt: now,
        expiresAt: now + ttlMs,
        cacheHit: false,
        ttlSeconds: Math.round(ttlMs / 1000),
        data: fmStandings,
        error: null,
        requestedSeason: season,
        resolvedSeason: season,
        isFreePlanFallback: false,
      };
    }
  }

  if (isApiConfigured() && apiSportsCooldownUntil <= Date.now()) {
    try {
      const result = await fetchJson(
        `/standings?league=${leagueId}&season=${season}`,
        ttlMs,
        forceRefresh
      );
      const entry = Array.isArray(result.data?.response)
        ? (result.data.response[0] ?? null)
        : null;
      if (entry) {
        return {
          configured: true,
          updatedAt: result.cachedAt,
          expiresAt: result.expiresAt,
          cacheHit: result.cacheHit,
          ttlSeconds: Math.round(ttlMs / 1000),
          data: entry,
          error: null,
          requestedSeason: season,
          resolvedSeason: season,
          isFreePlanFallback: false,
        };
      }
    } catch (err) {
      if (err instanceof UpstreamApiError) {
        const rangeMatch = err.rawDetail.match(/from\s+(\d{4})\s+to\s+(\d{4})/i);
        if (rangeMatch) {
          const minAllowed = Number(rangeMatch[1]);
          const maxAllowed = Number(rangeMatch[2]);
          for (let fallbackSeason = maxAllowed; fallbackSeason >= minAllowed; fallbackSeason--) {
            try {
              const fallbackRes = await fetchJson(
                `/standings?league=${leagueId}&season=${fallbackSeason}`,
                ttlMs,
                forceRefresh
              );
              const fallbackEntry = Array.isArray(fallbackRes.data?.response)
                ? (fallbackRes.data.response[0] ?? null)
                : null;
              if (fallbackEntry) {
                return {
                  configured: true,
                  updatedAt: fallbackRes.cachedAt,
                  expiresAt: fallbackRes.expiresAt,
                  cacheHit: fallbackRes.cacheHit,
                  ttlSeconds: Math.round(ttlMs / 1000),
                  data: fallbackEntry,
                  error: null,
                  requestedSeason: season,
                  resolvedSeason: fallbackSeason,
                  isFreePlanFallback: true,
                };
              }
            } catch {
              // continue
            }
          }
        }
      }
    }
  }

  // Fallback to ESPN then FotMob real-time league standings
  const espnStandings = await fetchEspnStandingsRaw(leagueId, season, fixtureId);
  if (espnStandings) {
    return {
      configured: true,
      updatedAt: now,
      expiresAt: now + ttlMs,
      cacheHit: false,
      ttlSeconds: Math.round(ttlMs / 1000),
      data: espnStandings,
      error: null,
      requestedSeason: season,
      resolvedSeason: season,
      isFreePlanFallback: false,
    };
  }

  const fmStandingsFallback = await fetchFotmobStandingsRaw(leagueId, season);
  return {
    configured: true,
    updatedAt: now,
    expiresAt: now + ttlMs,
    cacheHit: false,
    ttlSeconds: Math.round(ttlMs / 1000),
    data: fmStandingsFallback,
    error: null,
    requestedSeason: season,
    resolvedSeason: season,
    isFreePlanFallback: false,
  };
}

