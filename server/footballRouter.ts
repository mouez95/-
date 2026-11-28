import { Request, Response, Router } from 'express';
import { z } from 'zod';
import {
  FootballMatch,
  getCompetitions,
  getFixtureById,
  getLiveMatches,
  getMatchesForDate,
  getMatchesForWeek,
  getPrediction,
  getStandings,
  isApiConfigured,
  verifyProviderStatus,
} from './footballFeed.js';

function toClientFixture(m: FootballMatch) {
  return {
    id: m.id,
    date: m.date,
    timestamp: m.timestamp,
    timezone: m.timezone,
    venueName: m.venueName,
    venueCity: m.venueCity,
    statusShort: m.status,
    statusLong: m.statusLong,
    elapsed: m.elapsed,
    extra: m.extra,
    phase: m.phase,
    league: {
      id: m.leagueId ?? 0,
      name: m.league,
      country: m.country,
      logo: m.leagueLogo,
      flag: m.countryFlag,
      season: m.season,
      round: m.round,
    },
    teams: {
      home: {
        id: m.homeId,
        name: m.home,
        logo: m.homeLogo,
        winner: m.homeWinner,
      },
      away: {
        id: m.awayId,
        name: m.away,
        logo: m.awayLogo,
        winner: m.awayWinner,
      },
    },
    goals: {
      home: m.homeScore,
      away: m.awayScore,
    },
  };
}

function mapErrorCode(err: 'not_configured' | 'quota_exceeded' | 'provider_error' | null) {
  if (err === 'not_configured') return { status: 503, code: 'MISSING_CONFIG' as const };
  if (err === 'quota_exceeded') return { status: 429, code: 'QUOTA_EXCEEDED' as const };
  return { status: 502, code: 'UPSTREAM_ERROR' as const };
}

const dateQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'صيغة التاريخ غير صالحة'),
  days: z.coerce.number().int().min(1).max(14).optional(),
});

const weekQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'صيغة التاريخ غير صالحة').optional(),
  days: z.coerce.number().int().min(1).max(14).optional(),
});

const liveQuerySchema = z.object({
  force: z.enum(['0', '1']).optional(),
});

const predictionQuerySchema = z
  .object({
    fixture: z.coerce.number().int().positive().optional(),
    fixtureId: z.coerce.number().int().positive().optional(),
  })
  .transform((val) => val.fixture ?? val.fixtureId)
  .refine((id): id is number => typeof id === 'number' && id > 0, {
    message: 'معرف المباراة مطلوب كرقم صحيح موجب.',
  });

const standingsQuerySchema = z.object({
  league: z.coerce.number().int().positive(),
  season: z.coerce.number().int().min(1990).max(2100).optional(),
  fixture: z.coerce.number().int().positive().optional(),
});

const fixtureIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

async function handleLive(req: Request, res: Response) {
  const parsed = liveQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'معاملات طلب البث المباشر غير صالحة.',
    });
    return;
  }

  const force = parsed.data.force === '1';
  const feed = await getLiveMatches(force);
  if (feed.error) {
    const mapped = mapErrorCode(feed.error);
    res.status(mapped.status).json({
      ok: false,
      code: mapped.code,
      message: feed.message,
    });
    return;
  }

  res.json({
    ok: true,
    data: feed.data.map(toClientFixture),
    meta: {
      cachedAt: feed.updatedAt ?? Date.now(),
      expiresAt: feed.expiresAt ?? Date.now(),
      cacheHit: feed.cacheHit,
      ttlSeconds: feed.ttlSeconds,
    },
  });
}

async function handleCompetitions(req: Request, res: Response) {
  const force = req.query.force === '1';
  const feed = await getCompetitions(force);

  if (feed.error) {
    const mapped = mapErrorCode(feed.error);
    res.status(mapped.status).json({
      ok: false,
      code: mapped.code,
      message: feed.message,
    });
    return;
  }

  res.json({
    ok: true,
    data: feed.data.map((c) => ({
      id: c.leagueId,
      name: c.league,
      type: c.type,
      logo: c.leagueLogo,
      country: c.country,
      countryCode: null,
      countryFlag: c.countryFlag,
      season: c.season,
    })),
    meta: {
      cachedAt: feed.updatedAt ?? Date.now(),
      expiresAt: feed.expiresAt ?? Date.now(),
      cacheHit: feed.cacheHit,
      ttlSeconds: feed.ttlSeconds,
    },
  });
}

async function handleMatchesByDate(req: Request, res: Response) {
  const parsed = dateQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'تاريخ المباريات غير صالح. الصيغة المطلوبة YYYY-MM-DD.',
    });
    return;
  }

  const force = req.query.force === '1';
  const days = parsed.data.days ?? 1;
  const feed =
    days > 1
      ? await getMatchesForWeek(parsed.data.date, days, force)
      : await getMatchesForDate(parsed.data.date, force);

  if (feed.error) {
    const mapped = mapErrorCode(feed.error);
    res.status(mapped.status).json({
      ok: false,
      code: mapped.code,
      message: feed.message,
    });
    return;
  }

  res.json({
    ok: true,
    data: feed.data.map(toClientFixture),
    meta: {
      cachedAt: feed.updatedAt ?? Date.now(),
      expiresAt: feed.expiresAt ?? Date.now(),
      cacheHit: feed.cacheHit,
      ttlSeconds: feed.ttlSeconds,
    },
  });
}

async function handleMatchesWeek(req: Request, res: Response) {
  const parsed = weekQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'معاملات طلب مباريات الأسبوع غير صالحة.',
    });
    return;
  }

  const force = req.query.force === '1';
  const startDate = parsed.data.date || new Date().toISOString().slice(0, 10);
  const days = parsed.data.days ?? 7;
  const feed = await getMatchesForWeek(startDate, days, force);

  if (feed.error) {
    const mapped = mapErrorCode(feed.error);
    res.status(mapped.status).json({
      ok: false,
      code: mapped.code,
      message: feed.message,
    });
    return;
  }

  res.json({
    ok: true,
    data: feed.data.map(toClientFixture),
    meta: {
      cachedAt: feed.updatedAt ?? Date.now(),
      expiresAt: feed.expiresAt ?? Date.now(),
      cacheHit: feed.cacheHit,
      ttlSeconds: feed.ttlSeconds,
    },
  });
}

async function handleFixtureById(req: Request, res: Response) {
  const parsed = fixtureIdParamSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'معرف المباراة غير صالح.',
    });
    return;
  }

  const feed = await getFixtureById(parsed.data.id);
  if (feed.error) {
    const mapped = mapErrorCode(feed.error);
    res.status(mapped.status).json({
      ok: false,
      code: mapped.code,
      message: feed.message,
    });
    return;
  }

  if (!feed.data) {
    res.status(404).json({
      ok: false,
      code: 'NOT_FOUND',
      message: 'لم يتم العثور على تفاصيل هذه المباراة لدى المزود.',
    });
    return;
  }

  res.json({
    ok: true,
    data: toClientFixture(feed.data),
    meta: {
      cachedAt: feed.updatedAt ?? Date.now(),
      expiresAt: feed.expiresAt ?? Date.now(),
      cacheHit: feed.cacheHit,
      ttlSeconds: feed.ttlSeconds,
    },
  });
}

async function handlePrediction(req: Request, res: Response) {
  const parsed = predictionQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'معرف المباراة مطلوب كرقم صحيح موجب.',
    });
    return;
  }

  const fixtureId = parsed.data;
  const force = req.query.force === '1';
  const feed = await getPrediction(fixtureId, force);

  if (feed.error) {
    const mapped = mapErrorCode(feed.error);
    res.status(mapped.status).json({
      ok: false,
      code: mapped.code,
      message: feed.message,
    });
    return;
  }

  const first = feed.data as {
    predictions?: {
      winner?: { name?: string | null; comment?: string | null };
      win_or_draw?: boolean | null;
      under_over?: string | null;
      advice?: string | null;
      percent?: { home?: string | null; draw?: string | null; away?: string | null };
    };
    comparison?: {
      form?: { home?: string | null; away?: string | null };
      att?: { home?: string | null; away?: string | null };
      def?: { home?: string | null; away?: string | null };
      poisson_distribution?: { home?: string | null; away?: string | null };
      h2h?: { home?: string | null; away?: string | null };
      goals?: { home?: string | null; away?: string | null };
      total?: { home?: string | null; away?: string | null };
    };
  } | null;

  if (!first?.predictions) {
    res.json({
      ok: true,
      data: null,
      meta: {
        cachedAt: feed.updatedAt ?? Date.now(),
        expiresAt: feed.expiresAt ?? Date.now(),
        cacheHit: false,
        ttlSeconds: 0,
      },
    });
    return;
  }

  res.json({
    ok: true,
    data: {
      fixtureId,
      winnerName: first.predictions.winner?.name ?? null,
      winnerComment: first.predictions.winner?.comment ?? null,
      winOrDraw: first.predictions.win_or_draw ?? null,
      underOver: first.predictions.under_over ?? null,
      advice: first.predictions.advice ?? null,
      percent: {
        home: first.predictions.percent?.home ?? null,
        draw: first.predictions.percent?.draw ?? null,
        away: first.predictions.percent?.away ?? null,
      },
      comparison: first.comparison
        ? {
            form: {
              home: first.comparison.form?.home ?? null,
              away: first.comparison.form?.away ?? null,
            },
            att: {
              home: first.comparison.att?.home ?? null,
              away: first.comparison.att?.away ?? null,
            },
            def: {
              home: first.comparison.def?.home ?? null,
              away: first.comparison.def?.away ?? null,
            },
            poisson: {
              home: first.comparison.poisson_distribution?.home ?? null,
              away: first.comparison.poisson_distribution?.away ?? null,
            },
            h2h: {
              home: first.comparison.h2h?.home ?? null,
              away: first.comparison.h2h?.away ?? null,
            },
            goals: {
              home: first.comparison.goals?.home ?? null,
              away: first.comparison.goals?.away ?? null,
            },
            total: {
              home: first.comparison.total?.home ?? null,
              away: first.comparison.total?.away ?? null,
            },
          }
        : null,
    },
    meta: {
      cachedAt: feed.updatedAt ?? Date.now(),
      expiresAt: feed.expiresAt ?? Date.now(),
      cacheHit: false,
      ttlSeconds: 0,
    },
  });
}

async function handleStandings(req: Request, res: Response) {
  const parsed = standingsQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'معرف الدوري مطلوب كرقم صحيح موجب.',
    });
    return;
  }

  const { league, fixture } = parsed.data;
  let season = parsed.data.season;

  // Resolve season automatically if missing on the match object
  if (!season) {
    const comps = await getCompetitions(false);
    if (!comps.error) {
      const matched = comps.data.find((c) => c.leagueId === league);
      if (matched?.season) {
        season = matched.season;
      }
    }
  }

  if (!season && fixture) {
    const fix = await getFixtureById(fixture);
    if (!fix.error && fix.data?.season) {
      season = fix.data.season;
    }
  }

  const effectiveSeason = season || new Date().getFullYear();
  const force = req.query.force === '1';
  const feed = await getStandings(league, effectiveSeason, force, fixture);

  if (feed.error) {
    const mapped = mapErrorCode(feed.error);
    res.status(mapped.status).json({
      ok: false,
      code: mapped.code,
      message: feed.message,
    });
    return;
  }

  interface RawStandingRow {
    rank: number;
    team?: { id?: number; name?: string; logo?: string | null };
    points?: number;
    goalsDiff?: number;
    group?: string;
    form?: string | null;
    all?: {
      played?: number;
      win?: number;
      draw?: number;
      lose?: number;
      goals?: { for?: number; against?: number };
    };
  }

  const raw = feed.data as {
    league?: {
      id?: number;
      name?: string;
      season?: number;
      standings?: RawStandingRow[][];
    };
  } | null;

  const entry = raw?.league;
  if (!entry || !Array.isArray(entry.standings) || entry.standings.length === 0) {
    res.json({
      ok: true,
      data: null,
      meta: {
        cachedAt: feed.updatedAt ?? Date.now(),
        expiresAt: feed.expiresAt ?? Date.now(),
        cacheHit: feed.cacheHit,
        ttlSeconds: feed.ttlSeconds,
      },
    });
    return;
  }

  res.json({
    ok: true,
    data: {
      leagueId: entry.id ?? league,
      leagueName: entry.name ?? '',
      season: entry.season ?? feed.resolvedSeason ?? season,
      requestedSeason: feed.requestedSeason ?? season,
      isFreePlanFallback: Boolean(feed.isFreePlanFallback),
      groups: entry.standings.map((groupRows, idx) => ({
        name: groupRows[0]?.group || `المجموعة ${idx + 1}`,
        rows: groupRows.map((row) => ({
          rank: row.rank ?? 0,
          teamId: row.team?.id ?? 0,
          teamName: row.team?.name ?? 'فريق',
          teamLogo: row.team?.logo || null,
          points: row.points ?? 0,
          goalsDiff: row.goalsDiff ?? 0,
          group: row.group || '',
          form: row.form || null,
          played: row.all?.played ?? 0,
          win: row.all?.win ?? 0,
          draw: row.all?.draw ?? 0,
          lose: row.all?.lose ?? 0,
          goalsFor: row.all?.goals?.for ?? 0,
          goalsAgainst: row.all?.goals?.against ?? 0,
        })),
      })),
    },
    meta: {
      cachedAt: feed.updatedAt ?? Date.now(),
      expiresAt: feed.expiresAt ?? Date.now(),
      cacheHit: feed.cacheHit,
      ttlSeconds: feed.ttlSeconds,
    },
  });
}

export function createApiRouter(): Router {
  const api = Router();

  // System router
  api.get('/health', async (req: Request, res: Response) => {
    if (req.query.verify === '1') {
      const report = await verifyProviderStatus();
      res.json({
        ok: true,
        ...report,
      });
      return;
    }

    res.json({
      ok: true,
      configured: isApiConfigured(),
    });
  });

  // Football router endpoints (REST paths + organized /football/* aliases)
  api.get('/leagues', handleCompetitions);
  api.get('/fixtures', handleMatchesByDate);
  api.get('/fixtures/week', handleMatchesWeek);
  api.get('/fixtures/live', handleLive);
  api.get('/fixtures/:id', handleFixtureById);
  api.get('/predictions', handlePrediction);
  api.get('/standings', handleStandings);

  const football = Router();
  football.get('/live', handleLive);
  football.get('/competitions', handleCompetitions);
  football.get('/matches', handleMatchesByDate);
  football.get('/week', handleMatchesWeek);
  football.get('/prediction', handlePrediction);
  football.get('/standings', handleStandings);
  api.use('/football', football);

  return api;
}
