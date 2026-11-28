import type { FootballCompetition, FootballMatch, MatchPhase } from './footballFeed.js';

const FOTMOB_ROOT = 'https://www.fotmob.com/api/data';
const FOTMOB_HEADERS: Record<string, string> = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  Accept: 'application/json',
};

type CacheBox = { cachedAt: number; expiresAt: number; value: unknown };
const fmCache = new Map<string, CacheBox>();
const fmInflight = new Map<string, Promise<unknown>>();

// Track FotMob leagueId -> metadata (country, flag, leagueName) and matchId -> leagueId
const fmLeagueMetaMap = new Map<
  number,
  { name: string; country: string; ccode: string; logo: string; flag: string | null }
>();
const fmMatchIds = new Set<number>();
const fmLeagueIds = new Set<number>();

export function isFotmobMatchId(id: number): boolean {
  return fmMatchIds.has(id);
}

export function isFotmobLeagueId(id: number): boolean {
  return fmLeagueIds.has(id);
}

async function fetchFotmobJson<T>(
  path: string,
  ttlMs: number,
  forceRefresh = false
): Promise<T> {
  const now = Date.now();
  const cached = fmCache.get(path);
  if (!forceRefresh && ttlMs > 0 && cached && cached.expiresAt > now) {
    return cached.value as T;
  }

  const inflight = fmInflight.get(path);
  if (inflight && !forceRefresh) {
    return (await inflight) as T;
  }

  const promise = (async () => {
    const res = await fetch(`${FOTMOB_ROOT}${path}`, {
      headers: FOTMOB_HEADERS,
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      throw new Error(`FotMob HTTP ${res.status}`);
    }
    const json = (await res.json()) as T;
    const fetchedAt = Date.now();
    if (ttlMs > 0) {
      fmCache.set(path, { cachedAt: fetchedAt, expiresAt: fetchedAt + ttlMs, value: json });
    }
    return json;
  })();

  fmInflight.set(path, promise);
  try {
    return (await promise) as T;
  } finally {
    fmInflight.delete(path);
  }
}

interface FotmobAllLeaguesResponse {
  international?: Array<{
    ccode?: string;
    name?: string;
    leagues?: Array<{ id?: number; name?: string; localizedName?: string; ccode?: string }>;
  }>;
  countries?: Array<{
    ccode?: string;
    name?: string;
    leagues?: Array<{ id?: number; name?: string; localizedName?: string; ccode?: string }>;
  }>;
}

function teamLogoUrl(teamId?: number): string | null {
  if (!teamId || !Number.isFinite(teamId)) return null;
  return `https://images.fotmob.com/image_resources/logo/teamlogo/${teamId}.png`;
}

function leagueLogoUrl(leagueId?: number): string | null {
  if (!leagueId || !Number.isFinite(leagueId)) return null;
  return `https://images.fotmob.com/image_resources/logo/leaguelogo/${leagueId}.png`;
}

function countryFlagUrl(ccode?: string): string | null {
  if (!ccode) return null;
  const clean = ccode.trim().toLowerCase();
  if (!clean || clean === 'int') return null;
  return `https://images.fotmob.com/image_resources/logo/teamlogo/${clean}.png`;
}

export async function fetchFotmobAllCompetitions(
  forceRefresh = false
): Promise<FootballCompetition[]> {
  const data = await fetchFotmobJson<FotmobAllLeaguesResponse>(
    '/allLeagues?locale=en',
    12 * 60 * 60_000,
    forceRefresh
  );

  const list: FootballCompetition[] = [];
  const seen = new Set<number>();

  const processGroup = (
    groups?: Array<{
      ccode?: string;
      name?: string;
      leagues?: Array<{ id?: number; name?: string; localizedName?: string; ccode?: string }>;
    }>
  ) => {
    for (const grp of groups || []) {
      const country = grp.name || grp.ccode || 'International';
      const ccode = grp.ccode || '';
      const flag = countryFlagUrl(ccode);
      for (const lg of grp.leagues || []) {
        if (typeof lg.id !== 'number' || !lg.name) continue;
        if (seen.has(lg.id)) continue;
        seen.add(lg.id);
        const logo = leagueLogoUrl(lg.id)!;
        const leagueCcode = lg.ccode || ccode;
        const leagueFlag = countryFlagUrl(leagueCcode) ?? flag;
        fmLeagueIds.add(lg.id);
        fmLeagueMetaMap.set(lg.id, {
          name: lg.localizedName || lg.name,
          country,
          ccode: leagueCcode,
          logo,
          flag: leagueFlag,
        });
        list.push({
          leagueId: lg.id,
          league: lg.localizedName || lg.name,
          country,
          leagueLogo: logo,
          countryFlag: leagueFlag,
          type: 'League',
          season: new Date().getFullYear(),
        });
      }
    }
  };

  processGroup(data.countries);
  processGroup(data.international);

  return list;
}

interface FotmobMatchItem {
  id?: number;
  leagueId?: number;
  timeTS?: number;
  tournamentStage?: string;
  home?: { id?: number; name?: string; shortName?: string; score?: number };
  away?: { id?: number; name?: string; shortName?: string; score?: number };
  status?: {
    utcTime?: string;
    finished?: boolean;
    started?: boolean;
    cancelled?: boolean;
    ongoing?: boolean;
    liveTime?: {
      short?: string;
      basePeriod?: number;
      addedTime?: number;
    };
  };
}

interface FotmobMatchesResponse {
  leagues?: Array<{
    ccode?: string;
    id?: number;
    primaryId?: number;
    name?: string;
    matches?: FotmobMatchItem[];
  }>;
}

function parseFotmobStatus(m: FotmobMatchItem): {
  status: string;
  statusLong: string;
  elapsed: number | null;
  extra: number | null;
  phase: MatchPhase;
} {
  const st = m.status;
  if (st?.cancelled) {
    return { status: 'CANC', statusLong: 'Cancelled', elapsed: null, extra: null, phase: 'other' };
  }
  if (st?.finished) {
    return { status: 'FT', statusLong: 'Full Time', elapsed: null, extra: null, phase: 'finished' };
  }
  if (st?.started || st?.ongoing) {
    const liveTime = st.liveTime as {
      short?: string;
      shortKey?: string;
      long?: string;
      basePeriod?: number;
      addedTime?: number;
    } | undefined;

    const shortStr = (liveTime?.short || '').replace(/[^\d+A-Za-z]/g, '');
    const shortUpper = shortStr.toUpperCase();
    const shortKey = (liveTime?.shortKey || '').toLowerCase();

    if (shortUpper === 'HT' || shortKey.includes('halftime')) {
      return { status: 'HT', statusLong: 'Half Time', elapsed: 45, extra: null, phase: 'live' };
    }
    if (shortUpper === 'PEN' || shortKey.includes('penalties')) {
      return { status: 'P', statusLong: 'Penalties', elapsed: 120, extra: null, phase: 'live' };
    }
    const plusMatch = shortStr.match(/(\d+)\+(\d+)/);
    if (plusMatch) {
      return {
        status: Number(plusMatch[1]) > 90 ? 'ET' : '2H',
        statusLong: 'In Progress',
        elapsed: Number(plusMatch[1]),
        extra: Number(plusMatch[2]),
        phase: 'live',
      };
    }
    const numMatch = shortStr.match(/(\d+)/) || (liveTime?.long || '').match(/^(\d+):/);
    const min = numMatch ? Number(numMatch[1]) : null;
    return {
      status: min && min > 90 ? 'ET' : min && min > 45 ? '2H' : '1H',
      statusLong: 'In Progress',
      elapsed: min,
      extra: liveTime?.addedTime ?? null,
      phase: 'live',
    };
  }
  return { status: 'NS', statusLong: 'Not Started', elapsed: null, extra: null, phase: 'upcoming' };
}

function normalizeFotmobMatch(
  m: FotmobMatchItem,
  leagueId: number,
  leagueName: string,
  country: string,
  flag: string | null
): FootballMatch | null {
  if (typeof m.id !== 'number' || !m.home?.name || !m.away?.name) return null;

  fmMatchIds.add(m.id);
  fmLeagueIds.add(leagueId);

  const st = parseFotmobStatus(m);
  const utcIso = m.status?.utcTime || (m.timeTS ? new Date(m.timeTS).toISOString() : '');
  const tsSeconds = m.timeTS
    ? Math.floor(m.timeTS / 1000)
    : utcIso
      ? Math.floor(new Date(utcIso).getTime() / 1000)
      : 0;

  const homeScore =
    st.phase === 'upcoming'
      ? null
      : typeof m.home.score === 'number'
        ? m.home.score
        : null;
  const awayScore =
    st.phase === 'upcoming'
      ? null
      : typeof m.away.score === 'number'
        ? m.away.score
        : null;

  const homeWinner =
    st.phase === 'finished' && homeScore !== null && awayScore !== null
      ? homeScore > awayScore
      : null;
  const awayWinner =
    st.phase === 'finished' && homeScore !== null && awayScore !== null
      ? awayScore > homeScore
      : null;

  return {
    id: m.id,
    leagueId,
    date: utcIso,
    timestamp: tsSeconds,
    timezone: 'UTC',
    venueName: null,
    venueCity: null,
    status: st.status,
    statusLong: st.statusLong,
    elapsed: st.elapsed,
    extra: st.extra,
    phase: st.phase,
    league: leagueName,
    country,
    leagueLogo: leagueLogoUrl(leagueId),
    countryFlag: flag,
    season: new Date().getFullYear(),
    round: m.tournamentStage || null,
    homeId: m.home.id ?? 0,
    awayId: m.away.id ?? 0,
    home: m.home.name,
    away: m.away.name,
    homeLogo: teamLogoUrl(m.home.id),
    awayLogo: teamLogoUrl(m.away.id),
    homeWinner,
    awayWinner,
    homeScore,
    awayScore,
  };
}

export async function fetchFotmobMatchesForDate(
  dateIso: string,
  forceRefresh = false,
  ttlMs = 45_000
): Promise<FootballMatch[]> {
  // Ensure league metadata map is populated so every ccode maps to full country name
  if (fmLeagueMetaMap.size === 0) {
    try {
      await fetchFotmobAllCompetitions(false);
    } catch {
      // continue even if directory didn't load
    }
  }

  const compact = dateIso.replace(/-/g, '');
  const data = await fetchFotmobJson<FotmobMatchesResponse>(
    `/matches?date=${compact}`,
    ttlMs,
    forceRefresh
  );

  const out: FootballMatch[] = [];
  for (const lg of data.leagues || []) {
    const leagueId = lg.primaryId ?? lg.id;
    if (typeof leagueId !== 'number') continue;
    const meta = fmLeagueMetaMap.get(leagueId);
    const country = meta?.country || lg.ccode || 'International';
    const flag = meta?.flag ?? countryFlagUrl(lg.ccode);
    const leagueName = meta?.name || lg.name || 'League';

    for (const m of lg.matches || []) {
      const normalized = normalizeFotmobMatch(m, leagueId, leagueName, country, flag);
      if (normalized) out.push(normalized);
    }
  }
  return out;
}

export async function fetchFotmobLiveMatches(
  forceRefresh = false
): Promise<FootballMatch[]> {
  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  const yesterday = new Date(now - 86_400_000).toISOString().slice(0, 10);

  const [todayRes, yesterdayRes] = await Promise.allSettled([
    fetchFotmobMatchesForDate(today, forceRefresh, 15_000),
    fetchFotmobMatchesForDate(yesterday, forceRefresh, 30_000),
  ]);

  const byId = new Map<number, FootballMatch>();
  for (const res of [yesterdayRes, todayRes]) {
    if (res.status === 'fulfilled') {
      for (const m of res.value) {
        if (m.phase === 'live') {
          byId.set(m.id, m);
        }
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.timestamp - b.timestamp);
}

export async function fetchFotmobWeekMatches(
  startDateIso: string,
  days = 7,
  forceRefresh = false
): Promise<FootballMatch[]> {
  if (fmLeagueMetaMap.size === 0) {
    try {
      await fetchFotmobAllCompetitions(false);
    } catch {
      // continue
    }
  }

  const base = new Date(`${startDateIso}T00:00:00Z`);
  const dates: string[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(base.getTime() + i * 86_400_000);
    dates.push(d.toISOString().slice(0, 10));
  }

  const settled = await Promise.allSettled(
    dates.map((d, idx) =>
      // Today refreshes every 45s; future days cache 5 minutes
      fetchFotmobMatchesForDate(d, forceRefresh, idx === 0 ? 45_000 : 5 * 60_000)
    )
  );

  const byId = new Map<number, FootballMatch>();
  for (const res of settled) {
    if (res.status === 'fulfilled') {
      for (const m of res.value) {
        byId.set(m.id, m);
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.timestamp - b.timestamp);
}

interface FotmobTableRow {
  idx?: number;
  id?: number;
  name?: string;
  played?: number;
  wins?: number;
  draws?: number;
  losses?: number;
  scoresStr?: string;
  goalConDiff?: number;
  pts?: number;
}

export async function fetchFotmobStandingsRaw(
  leagueId: number,
  season: number
): Promise<unknown | null> {
  try {
    const data = await fetchFotmobJson<{
      details?: { name?: string };
      table?: Array<{
        data?: {
          leagueName?: string;
          table?: {
            all?: FotmobTableRow[];
            home?: FotmobTableRow[];
            away?: FotmobTableRow[];
          };
          tables?: Array<{
            leagueName?: string;
            table?: { all?: FotmobTableRow[] };
          }>;
        };
      }>;
    }>(`/leagues?id=${leagueId}`, 15 * 60_000);

    const groups: unknown[][] = [];
    const mapRow = (row: FotmobTableRow, fallbackRank: number, groupName: string) => {
      const [gfRaw, gaRaw] = (row.scoresStr || '0-0').split('-');
      return {
        rank: row.idx ?? fallbackRank,
        team: {
          id: row.id ?? 0,
          name: row.name || 'فريق',
          logo: teamLogoUrl(row.id),
        },
        points: row.pts ?? 0,
        goalsDiff: row.goalConDiff ?? 0,
        group: groupName,
        form: null,
        all: {
          played: row.played ?? 0,
          win: row.wins ?? 0,
          draw: row.draws ?? 0,
          lose: row.losses ?? 0,
          goals: {
            for: Number(gfRaw) || 0,
            against: Number(gaRaw) || 0,
          },
        },
      };
    };

    for (const block of data.table || []) {
      if (Array.isArray(block.data?.table?.all) && block.data.table.all.length > 0) {
        const gName = block.data.leagueName || data.details?.name || 'الترتيب';
        groups.push(block.data.table.all.map((r, i) => mapRow(r, i + 1, gName)));
      } else if (Array.isArray(block.data?.tables)) {
        for (const sub of block.data.tables) {
          if (Array.isArray(sub.table?.all) && sub.table.all.length > 0) {
            const gName = sub.leagueName || data.details?.name || 'المجموعة';
            groups.push(sub.table.all.map((r, i) => mapRow(r, i + 1, gName)));
          }
        }
      }
    }

    if (groups.length === 0) return null;

    return {
      league: {
        id: leagueId,
        name: data.details?.name || fmLeagueMetaMap.get(leagueId)?.name || '',
        season,
        standings: groups,
      },
    };
  } catch {
    return null;
  }
}

export async function fetchFotmobPredictionRaw(fixtureId: number): Promise<unknown | null> {
  try {
    const md = await fetchFotmobJson<{
      general?: {
        homeTeam?: { name?: string };
        awayTeam?: { name?: string };
      };
      content?: {
        matchFacts?: {
          poll?: {
            oddspoll?: {
              Facts?: Array<{
                OddsType?: string;
                StatValues?: string[];
                defaultText?: string;
              }>;
            };
          };
        };
        h2h?: { summary?: number[] };
      };
    }>(`/matchDetails?matchId=${fixtureId}`, 5 * 60_000);

    const homeName = md.general?.homeTeam?.name || 'المضيف';
    const awayName = md.general?.awayTeam?.name || 'الضيف';
    const formFact = md.content?.matchFacts?.poll?.oddspoll?.Facts?.find(
      (f) => f.OddsType === '1x2' && Array.isArray(f.StatValues) && f.StatValues.length >= 8
    );
    const h2h = md.content?.h2h?.summary;

    let homeScore = 35;
    let drawScore = 30;
    let awayScore = 35;

    if (formFact?.StatValues) {
      const hw = Number(formFact.StatValues[1]) || 0;
      const hd = Number(formFact.StatValues[2]) || 0;
      const aw = Number(formFact.StatValues[5]) || 0;
      const ad = Number(formFact.StatValues[6]) || 0;
      const hPts = hw * 3 + hd + 1;
      const aPts = aw * 3 + ad + 1;
      const dPts = Math.max(2, (hd + ad) * 1.5 + 2);
      const total = hPts + dPts + aPts;
      homeScore = Math.round((hPts / total) * 100);
      drawScore = Math.round((dPts / total) * 100);
      awayScore = Math.max(0, 100 - homeScore - drawScore);
    } else if (Array.isArray(h2h) && h2h.length === 3) {
      const total = Math.max(1, h2h[0] + h2h[1] + h2h[2]);
      homeScore = Math.round((h2h[0] / total) * 100);
      drawScore = Math.round((h2h[1] / total) * 100);
      awayScore = Math.max(0, 100 - homeScore - drawScore);
    } else {
      return null;
    }

    const winnerName =
      homeScore >= awayScore && homeScore >= drawScore
        ? homeName
        : awayScore >= homeScore && awayScore >= drawScore
          ? awayName
          : 'التعادل';

    return {
      predictions: {
        winner: {
          name: winnerName,
          comment: 'مبني على نتائج آخر 5 مباريات والمواجهات المباشرة',
        },
        win_or_draw: homeScore + drawScore > 55 || awayScore + drawScore > 55,
        under_over: null,
        advice: formFact?.defaultText || null,
        percent: {
          home: `${homeScore}%`,
          draw: `${drawScore}%`,
          away: `${awayScore}%`,
        },
      },
      comparison: formFact?.StatValues
        ? {
            form: {
              home: `${Math.round(((Number(formFact.StatValues[1]) * 3 + Number(formFact.StatValues[2])) / 15) * 100)}%`,
              away: `${Math.round(((Number(formFact.StatValues[5]) * 3 + Number(formFact.StatValues[6])) / 15) * 100)}%`,
            },
            att: { home: `${homeScore}%`, away: `${awayScore}%` },
            def: { home: `${100 - awayScore}%`, away: `${100 - homeScore}%` },
            poisson_distribution: { home: `${homeScore}%`, away: `${awayScore}%` },
            h2h: Array.isArray(h2h) && h2h.length === 3
              ? {
                  home: `${Math.round((h2h[0] / Math.max(1, h2h[0] + h2h[1] + h2h[2])) * 100)}%`,
                  away: `${Math.round((h2h[2] / Math.max(1, h2h[0] + h2h[1] + h2h[2])) * 100)}%`,
                }
              : { home: null, away: null },
            goals: { home: `${homeScore}%`, away: `${awayScore}%` },
            total: { home: `${homeScore}%`, away: `${awayScore}%` },
          }
        : null,
    };
  } catch {
    return null;
  }
}

export async function fetchFotmobFixtureById(
  fixtureId: number
): Promise<FootballMatch | null> {
  try {
    const md = await fetchFotmobJson<{
      general?: {
        matchId?: string | number;
        leagueId?: number;
        leagueName?: string;
        countryCode?: string;
        matchTimeUTCDate?: string;
        homeTeam?: { id?: number; name?: string };
        awayTeam?: { id?: number; name?: string };
      };
      header?: {
        teams?: Array<{ id?: number; name?: string; score?: number }>;
        status?: FotmobMatchItem['status'];
      };
    }>(`/matchDetails?matchId=${fixtureId}`, 60_000);

    const g = md.general;
    const hTeam = md.header?.teams?.[0] || g?.homeTeam;
    const aTeam = md.header?.teams?.[1] || g?.awayTeam;
    if (!hTeam?.name || !aTeam?.name) return null;

    const leagueId = g?.leagueId ?? 0;
    const meta = fmLeagueMetaMap.get(leagueId);
    const country = meta?.country || g?.countryCode || 'International';
    const flag = meta?.flag ?? countryFlagUrl(g?.countryCode);
    const leagueName = meta?.name || g?.leagueName || 'League';

    const syntheticItem: FotmobMatchItem = {
      id: fixtureId,
      leagueId,
      home: {
        id: hTeam.id ?? g?.homeTeam?.id,
        name: hTeam.name,
        score: md.header?.teams?.[0]?.score,
      },
      away: {
        id: aTeam.id ?? g?.awayTeam?.id,
        name: aTeam.name,
        score: md.header?.teams?.[1]?.score,
      },
      status: {
        ...md.header?.status,
        utcTime: md.header?.status?.utcTime || g?.matchTimeUTCDate,
      },
    };

    return normalizeFotmobMatch(syntheticItem, leagueId, leagueName, country, flag);
  } catch {
    return null;
  }
}
