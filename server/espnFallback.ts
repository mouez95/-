import type { FootballCompetition, FootballMatch, MatchPhase } from './footballFeed.js';

const ESPN_SCOREPANEL = 'https://site.api.espn.com/apis/site/v2/sports/soccer/scorepanel';
const ESPN_ALL_SCOREBOARD = 'https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard';
const ESPN_SUMMARY = 'https://site.api.espn.com/apis/site/v2/sports/soccer/all/summary';
const ESPN_STANDINGS_BASE = 'https://site.api.espn.com/apis/v2/sports/soccer';

const leagueIdToSlug = new Map<number, string>();
const fixtureIdToSlug = new Map<number, string>();
const leagueIdToCountry = new Map<number, { country: string; flag: string | null }>();

type EspnCacheItem = { cachedAt: number; expiresAt: number; value: unknown };
const espnCache = new Map<string, EspnCacheItem>();
const espnInflight = new Map<string, Promise<unknown>>();

const SLUG_COUNTRY_MAP: Record<string, { country: string; flag: string | null }> = {
  eng: { country: 'England', flag: 'https://flagcdn.com/w80/gb-eng.png' },
  esp: { country: 'Spain', flag: 'https://flagcdn.com/w80/es.png' },
  ger: { country: 'Germany', flag: 'https://flagcdn.com/w80/de.png' },
  ita: { country: 'Italy', flag: 'https://flagcdn.com/w80/it.png' },
  fra: { country: 'France', flag: 'https://flagcdn.com/w80/fr.png' },
  ned: { country: 'Netherlands', flag: 'https://flagcdn.com/w80/nl.png' },
  por: { country: 'Portugal', flag: 'https://flagcdn.com/w80/pt.png' },
  sco: { country: 'Scotland', flag: 'https://flagcdn.com/w80/gb-sct.png' },
  bel: { country: 'Belgium', flag: 'https://flagcdn.com/w80/be.png' },
  tur: { country: 'Turkey', flag: 'https://flagcdn.com/w80/tr.png' },
  usa: { country: 'USA', flag: 'https://flagcdn.com/w80/us.png' },
  mex: { country: 'Mexico', flag: 'https://flagcdn.com/w80/mx.png' },
  bra: { country: 'Brazil', flag: 'https://flagcdn.com/w80/br.png' },
  arg: { country: 'Argentina', flag: 'https://flagcdn.com/w80/ar.png' },
  ksa: { country: 'Saudi Arabia', flag: 'https://flagcdn.com/w80/sa.png' },
  sau: { country: 'Saudi Arabia', flag: 'https://flagcdn.com/w80/sa.png' },
  egy: { country: 'Egypt', flag: 'https://flagcdn.com/w80/eg.png' },
  mar: { country: 'Morocco', flag: 'https://flagcdn.com/w80/ma.png' },
  alg: { country: 'Algeria', flag: 'https://flagcdn.com/w80/dz.png' },
  tun: { country: 'Tunisia', flag: 'https://flagcdn.com/w80/tn.png' },
  uae: { country: 'UAE', flag: 'https://flagcdn.com/w80/ae.png' },
  qat: { country: 'Qatar', flag: 'https://flagcdn.com/w80/qa.png' },
  jpn: { country: 'Japan', flag: 'https://flagcdn.com/w80/jp.png' },
  kor: { country: 'South Korea', flag: 'https://flagcdn.com/w80/kr.png' },
  aus: { country: 'Australia', flag: 'https://flagcdn.com/w80/au.png' },
  rus: { country: 'Russia', flag: 'https://flagcdn.com/w80/ru.png' },
  sui: { country: 'Switzerland', flag: 'https://flagcdn.com/w80/ch.png' },
  aut: { country: 'Austria', flag: 'https://flagcdn.com/w80/at.png' },
  gre: { country: 'Greece', flag: 'https://flagcdn.com/w80/gr.png' },
  den: { country: 'Denmark', flag: 'https://flagcdn.com/w80/dk.png' },
  nor: { country: 'Norway', flag: 'https://flagcdn.com/w80/no.png' },
  swe: { country: 'Sweden', flag: 'https://flagcdn.com/w80/se.png' },
  col: { country: 'Colombia', flag: 'https://flagcdn.com/w80/co.png' },
  chi: { country: 'Chile', flag: 'https://flagcdn.com/w80/cl.png' },
  per: { country: 'Peru', flag: 'https://flagcdn.com/w80/pe.png' },
  uru: { country: 'Uruguay', flag: 'https://flagcdn.com/w80/uy.png' },
  chn: { country: 'China', flag: 'https://flagcdn.com/w80/cn.png' },
  ind: { country: 'India', flag: 'https://flagcdn.com/w80/in.png' },
  uefa: { country: 'Europe (UEFA)', flag: null },
  eur: { country: 'Europe', flag: null },
  conmebol: { country: 'South America', flag: null },
  concacaf: { country: 'North & Central America', flag: null },
  caf: { country: 'Africa (CAF)', flag: null },
  afc: { country: 'Asia (AFC)', flag: null },
  fifa: { country: 'World (FIFA)', flag: null },
  global: { country: 'World', flag: null },
  club: { country: 'World', flag: null },
};

function resolveCountryFromSlug(slug?: string | null, leagueName?: string): {
  country: string;
  flag: string | null;
} {
  const cleanSlug = (slug || '').toLowerCase();
  const prefix = cleanSlug.split('.')[0];
  if (prefix && SLUG_COUNTRY_MAP[prefix]) {
    return SLUG_COUNTRY_MAP[prefix];
  }
  const lowerName = (leagueName || '').toLowerCase();
  if (lowerName.includes('english') || lowerName.includes('premier league')) {
    return SLUG_COUNTRY_MAP.eng;
  }
  if (lowerName.includes('spanish') || lowerName.includes('laliga')) {
    return SLUG_COUNTRY_MAP.esp;
  }
  if (lowerName.includes('german') || lowerName.includes('bundesliga')) {
    return SLUG_COUNTRY_MAP.ger;
  }
  if (lowerName.includes('italian') || lowerName.includes('serie a')) {
    return SLUG_COUNTRY_MAP.ita;
  }
  if (lowerName.includes('french') || lowerName.includes('ligue 1')) {
    return SLUG_COUNTRY_MAP.fra;
  }
  if (lowerName.includes('saudi')) return SLUG_COUNTRY_MAP.ksa;
  if (lowerName.includes('egypt')) return SLUG_COUNTRY_MAP.egy;
  if (lowerName.includes('morocc')) return SLUG_COUNTRY_MAP.mar;
  if (lowerName.includes('uefa') || lowerName.includes('champions league') || lowerName.includes('europa')) {
    return SLUG_COUNTRY_MAP.uefa;
  }
  if (lowerName.includes('mls') || lowerName.includes('nwsl') || lowerName.includes('usl')) {
    return SLUG_COUNTRY_MAP.usa;
  }
  return { country: 'World', flag: null };
}

function espnLogoForLeague(leagueObj?: { id?: string | number; logos?: Array<{ href?: string }> }): string | null {
  const fromArr = leagueObj?.logos?.[0]?.href;
  if (fromArr) return fromArr;
  return null;
}

async function fetchEspnJson<T>(url: string, ttlMs: number, forceRefresh = false): Promise<T> {
  const now = Date.now();
  const cached = espnCache.get(url);
  if (!forceRefresh && ttlMs > 0 && cached && cached.expiresAt > now) {
    return cached.value as T;
  }

  const existing = espnInflight.get(url);
  if (existing && !forceRefresh) {
    return (await existing) as T;
  }

  const promise = (async () => {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw new Error(`ESPN HTTP ${res.status}`);
    }
    const json = (await res.json()) as T;
    const fetchedAt = Date.now();
    if (ttlMs > 0) {
      espnCache.set(url, { cachedAt: fetchedAt, expiresAt: fetchedAt + ttlMs, value: json });
    }
    return json;
  })();

  espnInflight.set(url, promise);
  try {
    return (await promise) as T;
  } finally {
    espnInflight.delete(url);
  }
}

interface EspnCompetitor {
  homeAway?: string;
  id?: string;
  score?: string;
  winner?: boolean;
  team?: {
    id?: string;
    displayName?: string;
    name?: string;
    shortDisplayName?: string;
    logo?: string;
    logos?: Array<{ href?: string }>;
  };
}

interface EspnEvent {
  id?: string;
  date?: string;
  season?: { year?: number; slug?: string };
  status?: {
    clock?: number;
    displayClock?: string;
    period?: number;
    type?: {
      id?: string;
      name?: string;
      state?: string;
      completed?: boolean;
      description?: string;
      detail?: string;
      shortDetail?: string;
    };
  };
  competitions?: Array<{
    venue?: { fullName?: string; address?: { city?: string } };
    competitors?: EspnCompetitor[];
  }>;
}

interface EspnLeagueMeta {
  id?: string;
  name?: string;
  abbreviation?: string;
  slug?: string;
  logos?: Array<{ href?: string }>;
}

function mapEspnStatus(ev: EspnEvent): {
  status: string;
  statusLong: string;
  elapsed: number | null;
  extra: number | null;
  phase: MatchPhase;
} {
  const st = ev.status?.type;
  const state = st?.state || 'pre';
  const typeName = (st?.name || '').toUpperCase();
  const displayClock = ev.status?.displayClock || st?.shortDetail || '';

  let elapsed: number | null = null;
  let extra: number | null = null;
  const plusMatch = displayClock.match(/(\d+)\+(\d+)/);
  if (plusMatch) {
    elapsed = Number(plusMatch[1]);
    extra = Number(plusMatch[2]);
  } else {
    const minMatch = displayClock.match(/(\d+)/);
    if (minMatch && state === 'in') {
      elapsed = Number(minMatch[1]);
    } else if (typeof ev.status?.clock === 'number' && state === 'in' && ev.status.clock > 0) {
      elapsed = Math.max(1, Math.round(ev.status.clock / 60));
    }
  }

  if (state === 'in') {
    if (typeName.includes('HALFTIME') || typeName === 'STATUS_HT') {
      return { status: 'HT', statusLong: 'Half Time', elapsed: 45, extra: null, phase: 'live' };
    }
    if (typeName.includes('SHOOTOUT') || typeName.includes('PEN')) {
      return { status: 'P', statusLong: 'Penalty Shootout', elapsed, extra, phase: 'live' };
    }
    if (typeName.includes('OVERTIME') || typeName.includes('EXTRA')) {
      return { status: 'ET', statusLong: 'Extra Time', elapsed, extra, phase: 'live' };
    }
    const period = ev.status?.period ?? 1;
    return {
      status: period >= 2 ? '2H' : '1H',
      statusLong: st?.description || 'In Progress',
      elapsed,
      extra,
      phase: 'live',
    };
  }

  if (state === 'post') {
    if (typeName.includes('PEN')) {
      return { status: 'PEN', statusLong: 'Full Time (Penalties)', elapsed: null, extra: null, phase: 'finished' };
    }
    if (typeName.includes('AET') || typeName.includes('EXTRA')) {
      return { status: 'AET', statusLong: 'After Extra Time', elapsed: null, extra: null, phase: 'finished' };
    }
    if (typeName.includes('POSTPONED')) {
      return { status: 'PST', statusLong: 'Postponed', elapsed: null, extra: null, phase: 'other' };
    }
    if (typeName.includes('CANCELED') || typeName.includes('CANCELLED')) {
      return { status: 'CANC', statusLong: 'Cancelled', elapsed: null, extra: null, phase: 'other' };
    }
    return { status: 'FT', statusLong: 'Full Time', elapsed: null, extra: null, phase: 'finished' };
  }

  if (typeName.includes('POSTPONED')) {
    return { status: 'PST', statusLong: 'Postponed', elapsed: null, extra: null, phase: 'other' };
  }
  if (typeName.includes('CANCELED')) {
    return { status: 'CANC', statusLong: 'Cancelled', elapsed: null, extra: null, phase: 'other' };
  }
  return { status: 'NS', statusLong: 'Not Started', elapsed: null, extra: null, phase: 'upcoming' };
}

function normalizeEspnEvent(
  ev: EspnEvent,
  leagueMeta?: EspnLeagueMeta
): FootballMatch | null {
  const id = Number(ev.id);
  if (!Number.isFinite(id) || id <= 0) return null;

  const comp = ev.competitions?.[0];
  const competitors = comp?.competitors || [];
  const homeComp = competitors.find((c) => c.homeAway === 'home') || competitors[0];
  const awayComp = competitors.find((c) => c.homeAway === 'away') || competitors[1];
  if (!homeComp || !awayComp) return null;

  const leagueId = leagueMeta?.id ? Number(leagueMeta.id) : 999999;
  const leagueName = leagueMeta?.name || leagueMeta?.abbreviation || 'مسابقة دولية';
  const slug = leagueMeta?.slug || '';
  if (slug && Number.isFinite(leagueId) && leagueId > 0) {
    leagueIdToSlug.set(leagueId, slug);
    fixtureIdToSlug.set(id, slug);
  }

  const countryInfo = resolveCountryFromSlug(slug, leagueName);
  if (Number.isFinite(leagueId) && leagueId > 0) {
    leagueIdToCountry.set(leagueId, countryInfo);
  }

  const statusInfo = mapEspnStatus(ev);
  const ts = ev.date ? Math.floor(new Date(ev.date).getTime() / 1000) : 0;

  const parseScore = (val?: string): number | null => {
    if (statusInfo.phase === 'upcoming') return null;
    if (val === undefined || val === null || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  };

  return {
    id,
    leagueId: Number.isFinite(leagueId) ? leagueId : null,
    date: ev.date || '',
    timestamp: Number.isFinite(ts) ? ts : 0,
    timezone: 'UTC',
    venueName: comp?.venue?.fullName ?? null,
    venueCity: comp?.venue?.address?.city ?? null,
    status: statusInfo.status,
    statusLong: statusInfo.statusLong,
    elapsed: statusInfo.elapsed,
    extra: statusInfo.extra,
    phase: statusInfo.phase,
    league: leagueName,
    country: countryInfo.country,
    leagueLogo: espnLogoForLeague(leagueMeta),
    countryFlag: countryInfo.flag,
    season: ev.season?.year ?? new Date().getFullYear(),
    round: ev.season?.slug ?? null,
    homeId: Number(homeComp.team?.id || homeComp.id || 0),
    awayId: Number(awayComp.team?.id || awayComp.id || 0),
    home: homeComp.team?.displayName || homeComp.team?.name || 'المضيف',
    away: awayComp.team?.displayName || awayComp.team?.name || 'الضيف',
    homeLogo: homeComp.team?.logo || homeComp.team?.logos?.[0]?.href || null,
    awayLogo: awayComp.team?.logo || awayComp.team?.logos?.[0]?.href || null,
    homeWinner: typeof homeComp.winner === 'boolean' ? homeComp.winner : null,
    awayWinner: typeof awayComp.winner === 'boolean' ? awayComp.winner : null,
    homeScore: parseScore(homeComp.score),
    awayScore: parseScore(awayComp.score),
  };
}

export async function fetchEspnScorepanelData(forceRefresh = false): Promise<{
  matches: FootballMatch[];
  competitions: FootballCompetition[];
}> {
  const payload = await fetchEspnJson<{
    scores?: Array<{ leagues?: EspnLeagueMeta[]; events?: EspnEvent[] }>;
  }>(ESPN_SCOREPANEL, 15_000, forceRefresh);

  const matches: FootballMatch[] = [];
  const compMap = new Map<number, FootballCompetition>();

  for (const bucket of payload.scores || []) {
    const lg = bucket.leagues?.[0];
    const leagueId = lg?.id ? Number(lg.id) : 0;
    const leagueName = lg?.name || lg?.abbreviation || '';
    const countryInfo = resolveCountryFromSlug(lg?.slug, leagueName);

    if (leagueId > 0 && leagueName) {
      if (lg?.slug) leagueIdToSlug.set(leagueId, lg.slug);
      leagueIdToCountry.set(leagueId, countryInfo);
      if (!compMap.has(leagueId)) {
        compMap.set(leagueId, {
          leagueId,
          league: leagueName,
          country: countryInfo.country,
          leagueLogo: espnLogoForLeague(lg),
          countryFlag: countryInfo.flag,
          type: 'League',
          season: new Date().getFullYear(),
        });
      }
    }

    for (const ev of bucket.events || []) {
      const normalized = normalizeEspnEvent(ev, lg);
      if (normalized) matches.push(normalized);
    }
  }

  return {
    matches,
    competitions: Array.from(compMap.values()),
  };
}

export async function fetchEspnLiveMatches(forceRefresh = false): Promise<FootballMatch[]> {
  const { matches } = await fetchEspnScorepanelData(forceRefresh);
  return matches.filter((m) => m.phase === 'live');
}

export async function fetchEspnMatchesForDate(
  date: string,
  forceRefresh = false
): Promise<FootballMatch[]> {
  const compactDate = date.replace(/-/g, '');
  const [panelRes, dateRes] = await Promise.allSettled([
    fetchEspnScorepanelData(forceRefresh),
    fetchEspnJson<{ events?: Array<EspnEvent & { league?: EspnLeagueMeta }> }>(
      `${ESPN_ALL_SCOREBOARD}?dates=${compactDate}`,
      30_000,
      forceRefresh
    ),
  ]);

  const byId = new Map<number, FootballMatch>();
  if (panelRes.status === 'fulfilled') {
    for (const m of panelRes.value.matches) {
      // Include matches on the target local/UTC date or live matches
      if (m.phase === 'live' || m.date.startsWith(date)) {
        byId.set(m.id, m);
      }
    }
  }

  if (dateRes.status === 'fulfilled') {
    for (const ev of dateRes.value.events || []) {
      // Only add if not already richly populated with league metadata from scorepanel
      if (!byId.has(Number(ev.id))) {
        const normalized = normalizeEspnEvent(ev, ev.league);
        if (normalized) byId.set(normalized.id, normalized);
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.timestamp - b.timestamp);
}

export async function fetchEspnWeekMatches(
  startDate: string,
  days = 7,
  forceRefresh = false
): Promise<FootballMatch[]> {
  const base = new Date(`${startDate}T00:00:00Z`);
  const dates: string[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(base.getTime() + i * 86_400_000);
    dates.push(d.toISOString().slice(0, 10));
  }

  const [panelRes, ...dayResults] = await Promise.allSettled([
    fetchEspnScorepanelData(forceRefresh),
    ...dates.map((d, idx) =>
      fetchEspnJson<{ events?: Array<EspnEvent & { league?: EspnLeagueMeta }> }>(
        `${ESPN_ALL_SCOREBOARD}?dates=${d.replace(/-/g, '')}`,
        idx === 0 ? 30_000 : 5 * 60_000,
        forceRefresh
      )
    ),
  ]);

  const byId = new Map<number, FootballMatch>();
  if (panelRes.status === 'fulfilled') {
    for (const m of panelRes.value.matches) {
      byId.set(m.id, m);
    }
  }

  for (const res of dayResults) {
    if (res.status === 'fulfilled') {
      for (const ev of res.value.events || []) {
        if (!byId.has(Number(ev.id))) {
          const normalized = normalizeEspnEvent(ev, ev.league);
          if (normalized) byId.set(normalized.id, normalized);
        }
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) => a.timestamp - b.timestamp);
}

export async function fetchEspnStandingsRaw(
  leagueId: number,
  season: number,
  fixtureId?: number
): Promise<unknown | null> {
  let slug =
    leagueIdToSlug.get(leagueId) ||
    (fixtureId ? fixtureIdToSlug.get(fixtureId) : undefined);

  interface EspnStat {
    name?: string;
    value?: number;
  }
  interface EspnStandingEntry {
    team?:
      | string
      | {
          id?: string;
          displayName?: string;
          name?: string;
          logos?: Array<{ href?: string }>;
        };
    stats?: EspnStat[];
  }
  interface EspnSummaryPayload {
    header?: { league?: EspnLeagueMeta };
    standings?: {
      groups?: Array<{
        header?: string;
        standings?: { entries?: EspnStandingEntry[] };
      }>;
    };
  }

  let summaryData: EspnSummaryPayload | null = null;
  if (!slug && fixtureId) {
    try {
      summaryData = await fetchEspnJson<EspnSummaryPayload>(
        `${ESPN_SUMMARY}?event=${fixtureId}`,
        120_000
      );
      if (summaryData.header?.league?.slug) {
        slug = summaryData.header.league.slug;
        leagueIdToSlug.set(leagueId, slug);
        fixtureIdToSlug.set(fixtureId, slug);
      }
    } catch {
      // ignore
    }
  }

  const statVal = (stats: EspnStat[] | undefined, name: string): number => {
    const found = stats?.find((s) => s.name === name);
    return typeof found?.value === 'number' ? found.value : 0;
  };

  if (slug) {
    try {
      const v2 = await fetchEspnJson<{
        name?: string;
        children?: Array<{
          name?: string;
          standings?: { entries?: EspnStandingEntry[] };
        }>;
      }>(`${ESPN_STANDINGS_BASE}/${encodeURIComponent(slug)}/standings`, 15 * 60_000);

      if (Array.isArray(v2.children) && v2.children.length > 0) {
        const groups = v2.children
          .map((child) => {
            const entries = child.standings?.entries || [];
            return entries.map((entry, idx) => {
              const teamObj =
                typeof entry.team === 'object' && entry.team ? entry.team : null;
              const teamName =
                typeof entry.team === 'string'
                  ? entry.team
                  : teamObj?.displayName || teamObj?.name || 'فريق';
              return {
                rank: statVal(entry.stats, 'rank') || idx + 1,
                team: {
                  id: Number(teamObj?.id || 0),
                  name: teamName,
                  logo: teamObj?.logos?.[0]?.href || null,
                },
                points: statVal(entry.stats, 'points'),
                goalsDiff: statVal(entry.stats, 'pointDifferential'),
                group: child.name || v2.name || 'الترتيب',
                form: null,
                all: {
                  played: statVal(entry.stats, 'gamesPlayed'),
                  win: statVal(entry.stats, 'wins'),
                  draw: statVal(entry.stats, 'ties'),
                  lose: statVal(entry.stats, 'losses'),
                  goals: {
                    for: statVal(entry.stats, 'pointsFor'),
                    against: statVal(entry.stats, 'pointsAgainst'),
                  },
                },
              };
            });
          })
          .filter((rows) => rows.length > 0);

        if (groups.length > 0) {
          return {
            league: {
              id: leagueId,
              name: v2.name || '',
              season,
              standings: groups,
            },
          };
        }
      }
    } catch {
      // fall through to summaryData if available
    }
  }

  if (!summaryData && fixtureId) {
    try {
      summaryData = await fetchEspnJson<EspnSummaryPayload>(
        `${ESPN_SUMMARY}?event=${fixtureId}`,
        120_000
      );
    } catch {
      summaryData = null;
    }
  }

  if (summaryData?.standings?.groups?.length) {
    const groups = summaryData.standings.groups
      .map((grp) =>
        (grp.standings?.entries || []).map((entry, idx) => {
          const teamObj =
            typeof entry.team === 'object' && entry.team ? entry.team : null;
          const teamName =
            typeof entry.team === 'string'
              ? entry.team
              : teamObj?.displayName || teamObj?.name || 'فريق';
          return {
            rank: statVal(entry.stats, 'rank') || idx + 1,
            team: {
              id: Number(teamObj?.id || 0),
              name: teamName,
              logo: teamObj?.logos?.[0]?.href || null,
            },
            points: statVal(entry.stats, 'points'),
            goalsDiff: statVal(entry.stats, 'pointDifferential'),
            group: grp.header || summaryData?.header?.league?.name || 'الترتيب',
            form: null,
            all: {
              played: statVal(entry.stats, 'gamesPlayed'),
              win: statVal(entry.stats, 'wins'),
              draw: statVal(entry.stats, 'ties'),
              lose: statVal(entry.stats, 'losses'),
              goals: {
                for: statVal(entry.stats, 'pointsFor'),
                against: statVal(entry.stats, 'pointsAgainst'),
              },
            },
          };
        })
      )
      .filter((rows) => rows.length > 0);

    if (groups.length > 0) {
      return {
        league: {
          id: leagueId,
          name: summaryData.header?.league?.name || '',
          season,
          standings: groups,
        },
      };
    }
  }

  return null;
}

function americanOddsToImpliedProb(ml?: number): number {
  if (typeof ml !== 'number' || !Number.isFinite(ml) || ml === 0) return 0;
  if (ml > 0) return 100 / (ml + 100);
  return Math.abs(ml) / (Math.abs(ml) + 100);
}

export async function fetchEspnPredictionRaw(fixtureId: number): Promise<unknown | null> {
  try {
    const sum = await fetchEspnJson<{
      header?: {
        competitions?: Array<{
          competitors?: Array<{
            homeAway?: string;
            team?: { displayName?: string };
          }>;
        }>;
      };
      odds?: Array<{
        overUnder?: number;
        details?: string;
        homeTeamOdds?: { moneyLine?: number; favorite?: boolean };
        awayTeamOdds?: { moneyLine?: number; favorite?: boolean };
        drawOdds?: { moneyLine?: number };
      }>;
      lastFiveGames?: Array<{
        team?: { displayName?: string };
        events?: Array<{ gameResult?: string }>;
      }>;
    }>(`${ESPN_SUMMARY}?event=${fixtureId}`, 5 * 60_000);

    const comp = sum.header?.competitions?.[0];
    const homeTeam =
      comp?.competitors?.find((c) => c.homeAway === 'home')?.team?.displayName || 'المضيف';
    const awayTeam =
      comp?.competitors?.find((c) => c.homeAway === 'away')?.team?.displayName || 'الضيف';

    const odd = sum.odds?.[0];
    if (!odd) return null;

    const pHomeRaw = americanOddsToImpliedProb(odd.homeTeamOdds?.moneyLine);
    const pDrawRaw = americanOddsToImpliedProb(odd.drawOdds?.moneyLine);
    const pAwayRaw = americanOddsToImpliedProb(odd.awayTeamOdds?.moneyLine);
    const totalP = pHomeRaw + pDrawRaw + pAwayRaw;
    if (totalP <= 0) return null;

    const homePct = Math.round((pHomeRaw / totalP) * 100);
    const drawPct = Math.round((pDrawRaw / totalP) * 100);
    const awayPct = Math.max(0, 100 - homePct - drawPct);

    const winnerName =
      homePct >= awayPct && homePct >= drawPct
        ? homeTeam
        : awayPct >= homePct && awayPct >= drawPct
          ? awayTeam
          : 'التعادل';

    const formScore = (events?: Array<{ gameResult?: string }>): string | null => {
      if (!events || events.length === 0) return null;
      let pts = 0;
      for (const e of events) {
        if (e.gameResult === 'W') pts += 3;
        else if (e.gameResult === 'D') pts += 1;
      }
      return `${Math.round((pts / (events.length * 3)) * 100)}%`;
    };

    const homeForm = formScore(sum.lastFiveGames?.[1]?.events || sum.lastFiveGames?.[0]?.events);
    const awayForm = formScore(sum.lastFiveGames?.[0]?.events || sum.lastFiveGames?.[1]?.events);

    return {
      predictions: {
        winner: {
          name: winnerName,
          comment: 'احتمالات السوق الفورية',
        },
        win_or_draw: homePct + drawPct > 55 || awayPct + drawPct > 55,
        under_over: odd.overUnder ? `${odd.overUnder}` : null,
        advice: odd.overUnder ? `Over/Under ${odd.overUnder}` : odd.details || null,
        percent: {
          home: `${homePct}%`,
          draw: `${drawPct}%`,
          away: `${awayPct}%`,
        },
      },
      comparison:
        homeForm && awayForm
          ? {
              form: { home: homeForm, away: awayForm },
              att: { home: `${homePct}%`, away: `${awayPct}%` },
              def: { home: `${100 - awayPct}%`, away: `${100 - homePct}%` },
              poisson_distribution: { home: `${homePct}%`, away: `${awayPct}%` },
              h2h: { home: `${homePct}%`, away: `${awayPct}%` },
              goals: { home: `${homePct}%`, away: `${awayPct}%` },
              total: { home: `${homePct}%`, away: `${awayPct}%` },
            }
          : null,
    };
  } catch {
    return null;
  }
}

export async function fetchEspnFixtureById(fixtureId: number): Promise<FootballMatch | null> {
  try {
    const sum = await fetchEspnJson<{
      header?: {
        id?: string;
        season?: { year?: number };
        league?: EspnLeagueMeta;
        competitions?: Array<{
          date?: string;
          status?: EspnEvent['status'];
          competitors?: EspnCompetitor[];
        }>;
      };
      gameInfo?: { venue?: { fullName?: string; address?: { city?: string } } };
    }>(`${ESPN_SUMMARY}?event=${fixtureId}`, 60_000);

    const comp = sum.header?.competitions?.[0];
    if (!comp) return null;

    const syntheticEvent: EspnEvent = {
      id: sum.header?.id || String(fixtureId),
      date: comp.date,
      season: sum.header?.season,
      status: comp.status,
      competitions: [
        {
          venue: sum.gameInfo?.venue,
          competitors: comp.competitors,
        },
      ],
    };
    return normalizeEspnEvent(syntheticEvent, sum.header?.league);
  } catch {
    return null;
  }
}
