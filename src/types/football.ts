export type MatchPhase = 'live' | 'upcoming' | 'finished' | 'other';

export interface LeagueDirectoryItem {
  id: number;
  name: string;
  type: string;
  logo: string | null;
  country: string;
  countryCode: string | null;
  countryFlag: string | null;
  season: number | null;
}

export interface FixtureTeam {
  id: number;
  name: string;
  logo: string | null;
  winner: boolean | null;
}

export interface FixtureItem {
  id: number;
  date: string;
  timestamp: number;
  timezone: string;
  venueName: string | null;
  venueCity: string | null;
  statusShort: string;
  statusLong: string;
  elapsed: number | null;
  extra: number | null;
  phase: MatchPhase;
  league: {
    id: number;
    name: string;
    country: string;
    logo: string | null;
    flag: string | null;
    season: number | null;
    round: string | null;
  };
  teams: {
    home: FixtureTeam;
    away: FixtureTeam;
  };
  goals: {
    home: number | null;
    away: number | null;
  };
}

export interface PredictionData {
  fixtureId: number;
  winnerName: string | null;
  winnerComment: string | null;
  winOrDraw: boolean | null;
  underOver: string | null;
  advice: string | null;
  percent: {
    home: string | null;
    draw: string | null;
    away: string | null;
  };
  comparison: {
    form: { home: string | null; away: string | null };
    att: { home: string | null; away: string | null };
    def: { home: string | null; away: string | null };
    poisson: { home: string | null; away: string | null };
    h2h: { home: string | null; away: string | null };
    goals: { home: string | null; away: string | null };
    total: { home: string | null; away: string | null };
  } | null;
}

export interface StandingRow {
  rank: number;
  teamId: number;
  teamName: string;
  teamLogo: string | null;
  points: number;
  goalsDiff: number;
  group: string;
  form: string | null;
  played: number;
  win: number;
  draw: number;
  lose: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface StandingsResponse {
  leagueId: number;
  leagueName: string;
  season: number;
  requestedSeason?: number;
  isFreePlanFallback?: boolean;
  groups: Array<{
    name: string;
    rows: StandingRow[];
  }>;
}

export interface ApiMeta {
  cachedAt: number;
  expiresAt: number;
  cacheHit: boolean;
  ttlSeconds: number;
}

export interface ApiResult<T> {
  ok: boolean;
  data?: T;
  meta?: ApiMeta;
  code?: 'MISSING_CONFIG' | 'QUOTA_EXCEEDED' | 'UPSTREAM_ERROR' | 'VALIDATION_ERROR' | 'NOT_FOUND';
  message?: string;
}

export interface GoalAlertBanner {
  id: string;
  fixtureId: number;
  homeName: string;
  awayName: string;
  homeGoals: number;
  awayGoals: number;
  leagueName: string;
  scorerSide: 'home' | 'away' | 'both';
  createdAt: number;
}

export type GoalSoundId = 'stands_cheer' | 'whistle_cheer' | 'crowd_applause' | 'stadium_celebration';
export type ClickSoundId = 'soft_touch' | 'digital_pulse' | 'glass_chime' | 'mechanical_click';
export type ThemeTemplateId = 'mint_pulse' | 'blue_stadium' | 'goal_spark' | 'violet_neon';

export interface AppSettings {
  goalSound: GoalSoundId;
  clickSound: ClickSoundId;
  themeTemplate: ThemeTemplateId;
}
