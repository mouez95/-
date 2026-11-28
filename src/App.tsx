import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Calendar,
  Radio,
  Sliders,
  Star,
  Trophy,
} from 'lucide-react';
import { CountryLeagueExplorer } from './components/CountryLeagueExplorer';
import { GoalAlertToast } from './components/GoalAlertToast';
import { CacheCountdownText } from './components/LiveClockText';
import { ManagementTab } from './components/ManagementTab';
import { MatchDetailsModal } from './components/MatchDetailsModal';
import { ProviderStateBox } from './components/ProviderStateBox';
import {
  ApiMeta,
  AppSettings,
  ClickSoundId,
  FixtureItem,
  GoalAlertBanner,
  GoalSoundId,
  LeagueDirectoryItem,
  ThemeTemplateId,
} from './types/football';
import {
  fetchApiJson,
  getLocalDateString,
} from './utils/footballHelpers';
import { playClickSound, playGoalSound } from './utils/soundEngine';
import { THEME_TEMPLATES } from './utils/themeTemplates';

type TabId = 'matches' | 'live' | 'analytics' | 'favorites' | 'management';
type AnalyticsFilter = 'all' | 'live' | 'upcoming' | 'finished';

const FAVORITES_KEY = 'matchpulse_favorites_v1';
const FAV_COUNTRIES_KEY = 'matchpulse_fav_countries_v1';
const FAV_LEAGUES_KEY = 'matchpulse_fav_leagues_v1';
const OPEN_COUNTRIES_KEY = 'matchpulse_open_countries_v1';
const OPEN_LEAGUES_KEY = 'matchpulse_open_leagues_v1';
const SETTINGS_KEY = 'matchpulse_settings_v1';

const DEFAULT_SETTINGS: AppSettings = {
  goalSound: 'stands_cheer',
  clickSound: 'soft_touch',
  themeTemplate: 'mint_pulse',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('matches');

  // Persisted settings (Goal sound, Click sound, Theme template)
  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AppSettings>;
        return {
          goalSound: parsed.goalSound || DEFAULT_SETTINGS.goalSound,
          clickSound: parsed.clickSound || DEFAULT_SETTINGS.clickSound,
          themeTemplate: parsed.themeTemplate || DEFAULT_SETTINGS.themeTemplate,
        };
      }
    } catch {
      // fallback
    }
    return DEFAULT_SETTINGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  const theme = THEME_TEMPLATES[settings.themeTemplate] || THEME_TEMPLATES.mint_pulse;

  // Persisted favorites (stored locally on device)
  const [favorites, setFavorites] = useState<FixtureItem[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as FixtureItem[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // fallback
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  const favoriteIds = useMemo(
    () => new Set(favorites.map((f) => f.id)),
    [favorites]
  );

  // Persisted Country & League favorites
  const [favoriteCountryList, setFavoriteCountryList] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAV_COUNTRIES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x) => typeof x === 'string');
      }
    } catch {
      // fallback
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(FAV_COUNTRIES_KEY, JSON.stringify(favoriteCountryList));
    } catch {
      // ignore
    }
  }, [favoriteCountryList]);

  const favoriteCountries = useMemo(
    () => new Set(favoriteCountryList),
    [favoriteCountryList]
  );

  const [favoriteLeagueList, setFavoriteLeagueList] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(FAV_LEAGUES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x) => typeof x === 'number');
      }
    } catch {
      // fallback
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(FAV_LEAGUES_KEY, JSON.stringify(favoriteLeagueList));
    } catch {
      // ignore
    }
  }, [favoriteLeagueList]);

  const favoriteLeagues = useMemo(
    () => new Set(favoriteLeagueList),
    [favoriteLeagueList]
  );

  // Persisted manual open/close state for Countries & Leagues (kept open across tabs until manually closed)
  const [openCountryList, setOpenCountryList] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(OPEN_COUNTRIES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x) => typeof x === 'string');
      }
    } catch {
      // fallback
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(OPEN_COUNTRIES_KEY, JSON.stringify(openCountryList));
    } catch {
      // ignore
    }
  }, [openCountryList]);

  const openCountries = useMemo(
    () => new Set(openCountryList),
    [openCountryList]
  );

  const [openLeagueList, setOpenLeagueList] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem(OPEN_LEAGUES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x) => typeof x === 'number');
      }
    } catch {
      // fallback
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(OPEN_LEAGUES_KEY, JSON.stringify(openLeagueList));
    } catch {
      // ignore
    }
  }, [openLeagueList]);

  const openLeagues = useMemo(() => new Set(openLeagueList), [openLeagueList]);

  // Leagues Directory state
  const [leagues, setLeagues] = useState<LeagueDirectoryItem[]>([]);

  // Provider API Key health status (server-side only, key never exposed)
  const [providerStatus, setProviderStatus] = useState<{
    configured: boolean;
    connected?: boolean;
    plan?: string | null;
    requestsCurrent?: number | null;
    requestsLimitDay?: number | null;
    errorMessage?: string | null;
  } | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  // Today's fixtures state (Matches + Analytics)
  const [todayDate] = useState<string>(() => getLocalDateString());
  const [todayFixtures, setTodayFixtures] = useState<FixtureItem[]>([]);
  const [todayLoading, setTodayLoading] = useState(true);
  const [todayError, setTodayError] = useState<{
    code?: string;
    message: string;
  } | null>(null);

  // Live fixtures state (1s client polling + 60s server cache)
  const [liveFixtures, setLiveFixtures] = useState<FixtureItem[]>([]);
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveError, setLiveError] = useState<{
    code?: string;
    message: string;
  } | null>(null);
  const [liveMeta, setLiveMeta] = useState<ApiMeta | null>(null);
  const [lastLiveSyncAt, setLastLiveSyncAt] = useState<number>(Date.now());
  const liveInFlightRef = useRef(false);
  const lastLiveSnapshotKeyRef = useRef<string | null>(null);

  // Analytics sub-filter
  const [analyticsFilter, setAnalyticsFilter] = useState<AnalyticsFilter>('all');

  // Selected Match Details modal
  const [selectedFixture, setSelectedFixture] = useState<FixtureItem | null>(null);

  // Goal alert state (auto-dismisses after 6 seconds)
  const [goalAlert, setGoalAlert] = useState<GoalAlertBanner | null>(null);
  const goalTimerRef = useRef<number | null>(null);

  // Baseline map for favorite live scores (never alerts on initial load)
  const baselineReadyRef = useRef(false);
  const lastScoresRef = useRef<Map<number, { home: number; away: number }>>(
    new Map()
  );

  // Refs so polling loop reads fresh tab/favorites/settings without restarting interval
  const activeTabRef = useRef<TabId>(activeTab);
  activeTabRef.current = activeTab;
  const favoriteIdsRef = useRef<Set<number>>(favoriteIds);
  favoriteIdsRef.current = favoriteIds;
  const favoriteCountriesRef = useRef<Set<string>>(favoriteCountries);
  favoriteCountriesRef.current = favoriteCountries;
  const favoriteLeaguesRef = useRef<Set<number>>(favoriteLeagues);
  favoriteLeaguesRef.current = favoriteLeagues;
  const goalSoundRef = useRef<GoalSoundId>(settings.goalSound);
  goalSoundRef.current = settings.goalSound;

  const triggerClickAudio = useCallback(() => {
    playClickSound(settings.clickSound);
  }, [settings.clickSound]);

  const showGoalAlertBanner = useCallback((banner: GoalAlertBanner) => {
    setGoalAlert(banner);
    if (goalTimerRef.current) {
      window.clearTimeout(goalTimerRef.current);
    }
    goalTimerRef.current = window.setTimeout(() => {
      setGoalAlert(null);
      goalTimerRef.current = null;
    }, 6000);
  }, []);

  useEffect(() => {
    return () => {
      if (goalTimerRef.current) window.clearTimeout(goalTimerRef.current);
    };
  }, []);

  // Check server API-Sports configuration & live upstream connection safely
  const checkHealth = useCallback(async () => {
    setCheckingHealth(true);
    try {
      const res = await fetch('/api/health?verify=1', {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const json = (await res.json()) as {
          configured?: boolean;
          connected?: boolean;
          plan?: string | null;
          requestsCurrent?: number | null;
          requestsLimitDay?: number | null;
          errorMessage?: string | null;
        };
        setProviderStatus({
          configured: Boolean(json.configured),
          connected: json.connected,
          plan: json.plan ?? null,
          requestsCurrent: json.requestsCurrent ?? null,
          requestsLimitDay: json.requestsLimitDay ?? null,
          errorMessage: json.errorMessage ?? null,
        });
      }
    } catch {
      // keep previous status
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  // Fetch current-season leagues directory (cached 12h on server)
  const loadLeagues = useCallback(async () => {
    const res = await fetchApiJson<LeagueDirectoryItem[]>('/api/leagues');
    if (res.ok && Array.isArray(res.data)) {
      setLeagues(res.data);
    }
  }, []);

  // Fetch 7-day matches (live + upcoming for a full week + today's results)
  const loadTodayFixtures = useCallback(
    async (force = false) => {
      setTodayLoading(true);
      setTodayError(null);
      const res = await fetchApiJson<FixtureItem[]>(
        `/api/fixtures?date=${todayDate}&days=7${force ? '&force=1' : ''}`
      );
      setTodayLoading(false);
      if (!res.ok) {
        setTodayError({
          code: res.code,
          message: res.message || 'تعذر تحميل مباريات الأسبوع.',
        });
      } else {
        setTodayFixtures(res.data || []);
      }
    },
    [todayDate]
  );

  // Fetch live matches (client polls every 1s continuously; skips React re-renders if server snapshot unchanged)
  const loadLiveFixtures = useCallback(
    async (force = false, silent = false) => {
      if (!force && liveInFlightRef.current) return;
      liveInFlightRef.current = true;
      if (!silent) setLiveLoading(true);
      try {
        const res = await fetchApiJson<FixtureItem[]>(
          `/api/fixtures/live${force ? '?force=1' : ''}`
        );
        if (!silent) setLiveLoading(false);

        if (!res.ok) {
          // Keep existing live data visible while auto-retrying every 1 second
          setLiveFixtures((prev) => {
            if (prev.length === 0) {
              setLiveError({
                code: res.code,
                message: res.message || 'جارٍ إعادة الاتصال التلقائي بالمباشر...',
              });
            }
            return prev;
          });
          return;
        }

        const incoming = res.data || [];
        const snapshotKey = `${res.meta?.cachedAt ?? 0}:${incoming.length}`;

        // When polling every 1s against the server's 60s cache, skip React state updates if snapshot is identical
        if (
          !force &&
          res.meta?.cacheHit &&
          lastLiveSnapshotKeyRef.current === snapshotKey
        ) {
          setLiveError(null);
          return;
        }

        lastLiveSnapshotKeyRef.current = snapshotKey;
        setLiveError(null);
        if (res.meta) setLiveMeta(res.meta);
        setLiveFixtures(incoming);

        // Update local minute anchor when fresh data arrives or on initial load
        if (!res.meta?.cacheHit || force || !baselineReadyRef.current) {
          setLastLiveSyncAt(res.meta?.cachedAt || Date.now());
        }

        // Sync latest live snapshots into saved favorites
        setFavorites((prevFavs) => {
          if (prevFavs.length === 0) return prevFavs;
          const byId = new Map(incoming.map((f) => [f.id, f]));
          let changed = false;
          const updated = prevFavs.map((fav) => {
            const liveMatch = byId.get(fav.id);
            if (liveMatch) {
              changed = true;
              return liveMatch;
            }
            return fav;
          });
          return changed ? updated : prevFavs;
        });

      // Goal detection after initial baseline
      if (!baselineReadyRef.current) {
        const initMap = new Map<number, { home: number; away: number }>();
        for (const match of incoming) {
          initMap.set(match.id, {
            home: match.goals.home ?? 0,
            away: match.goals.away ?? 0,
          });
        }
        lastScoresRef.current = initMap;
        baselineReadyRef.current = true;
        return;
      }

      const prevMap = lastScoresRef.current;
      const nextMap = new Map<number, { home: number; away: number }>();

      for (const match of incoming) {
        const curHome = match.goals.home ?? 0;
        const curAway = match.goals.away ?? 0;
        nextMap.set(match.id, { home: curHome, away: curAway });

        const prev = prevMap.get(match.id);
        const isWatchedMatch =
          favoriteIdsRef.current.has(match.id) ||
          favoriteLeaguesRef.current.has(match.league.id) ||
          favoriteCountriesRef.current.has(match.league.country);
        if (
          prev &&
          isWatchedMatch &&
          (curHome > prev.home || curAway > prev.away)
        ) {
          const scorerSide =
            curHome > prev.home && curAway > prev.away
              ? 'both'
              : curHome > prev.home
                ? 'home'
                : 'away';

          showGoalAlertBanner({
            id: `${match.id}-${Date.now()}`,
            fixtureId: match.id,
            homeName: match.teams.home.name,
            awayName: match.teams.away.name,
            homeGoals: curHome,
            awayGoals: curAway,
            leagueName: match.league.name,
            scorerSide,
            createdAt: Date.now(),
          });

          // Play crowd audio ONLY when user is currently in the Favorites tab
          if (activeTabRef.current === 'favorites') {
            playGoalSound(goalSoundRef.current);
          }
        }
      }

        lastScoresRef.current = nextMap;
      } finally {
        liveInFlightRef.current = false;
      }
    },
    [showGoalAlertBanner]
  );

  // Initial load
  useEffect(() => {
    checkHealth();
    loadLeagues();
    loadTodayFixtures(false);
    loadLiveFixtures(false, false);
  }, [checkHealth, loadLeagues, loadTodayFixtures, loadLiveFixtures]);

  // Continuous 1-second live polling (never throttles UI)
  useEffect(() => {
    const interval = window.setInterval(() => {
      loadLiveFixtures(false, true);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [loadLiveFixtures]);

  // Merged Today + Live matches (used by Matches, Analytics, and Favorites)
  const mergedTodayAndLive = useMemo(() => {
    const byId = new Map<number, FixtureItem>();
    for (const f of todayFixtures) byId.set(f.id, f);
    for (const f of liveFixtures) byId.set(f.id, f);
    return Array.from(byId.values()).sort((a, b) => a.timestamp - b.timestamp);
  }, [todayFixtures, liveFixtures]);

  // Combined list for Tab 3 (Analytics)
  const analyticsMatches = useMemo(() => {
    if (analyticsFilter === 'all') return mergedTodayAndLive;
    return mergedTodayAndLive.filter((f) => f.phase === analyticsFilter);
  }, [mergedTodayAndLive, analyticsFilter]);

  // Combined fixtures for Tab 4 (Favorites: includes saved matches + today + live)
  const favoritesScopeFixtures = useMemo(() => {
    const byId = new Map<number, FixtureItem>();
    for (const fav of favorites) byId.set(fav.id, fav);
    for (const f of todayFixtures) byId.set(f.id, f);
    for (const f of liveFixtures) byId.set(f.id, f);
    return Array.from(byId.values()).sort((a, b) => a.timestamp - b.timestamp);
  }, [favorites, todayFixtures, liveFixtures]);

  const hasAnyFavorite =
    favorites.length > 0 ||
    favoriteCountryList.length > 0 ||
    favoriteLeagueList.length > 0;

  const activeSelectedFixture = useMemo(() => {
    if (!selectedFixture) return null;
    return (
      liveFixtures.find((f) => f.id === selectedFixture.id) ||
      todayFixtures.find((f) => f.id === selectedFixture.id) ||
      selectedFixture
    );
  }, [selectedFixture, liveFixtures, todayFixtures]);

  const selectedFixtureFallbackSeason = useMemo(() => {
    if (!activeSelectedFixture) return null;
    return (
      leagues.find((l) => l.id === activeSelectedFixture.league.id)?.season ??
      null
    );
  }, [activeSelectedFixture, leagues]);

  const toggleFavorite = useCallback(
    (fixture: FixtureItem) => {
      triggerClickAudio();
      setFavorites((prev) => {
        const exists = prev.some((f) => f.id === fixture.id);
        if (exists) {
          return prev.filter((f) => f.id !== fixture.id);
        }
        return [fixture, ...prev];
      });
    },
    [triggerClickAudio]
  );

  const toggleFavoriteCountry = useCallback(
    (country: string) => {
      triggerClickAudio();
      setFavoriteCountryList((prev) =>
        prev.includes(country)
          ? prev.filter((c) => c !== country)
          : [country, ...prev]
      );
    },
    [triggerClickAudio]
  );

  const toggleFavoriteLeague = useCallback(
    (leagueId: number) => {
      triggerClickAudio();
      setFavoriteLeagueList((prev) =>
        prev.includes(leagueId)
          ? prev.filter((id) => id !== leagueId)
          : [leagueId, ...prev]
      );
    },
    [triggerClickAudio]
  );

  const toggleCountryOpen = useCallback(
    (country: string) => {
      triggerClickAudio();
      setOpenCountryList((prev) =>
        prev.includes(country)
          ? prev.filter((c) => c !== country)
          : [...prev, country]
      );
    },
    [triggerClickAudio]
  );

  const toggleLeagueOpen = useCallback(
    (leagueId: number) => {
      triggerClickAudio();
      setOpenLeagueList((prev) =>
        prev.includes(leagueId)
          ? prev.filter((id) => id !== leagueId)
          : [...prev, leagueId]
      );
    },
    [triggerClickAudio]
  );

  const handleCollapseAll = useCallback(() => {
    triggerClickAudio();
    setOpenCountryList([]);
    setOpenLeagueList([]);
  }, [triggerClickAudio]);

  const handleSelectMatch = useCallback(
    (fixture: FixtureItem) => {
      triggerClickAudio();
      setSelectedFixture(fixture);
    },
    [triggerClickAudio]
  );

  const handleManualGlobalRefresh = () => {
    triggerClickAudio();
    checkHealth();
    loadTodayFixtures(true);
    loadLiveFixtures(true, false);
  };

  const navTabs: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    {
      id: 'matches',
      label: 'المباريات',
      icon: <Calendar className="h-4 w-4 icon-3d-svg" />,
    },
    {
      id: 'live',
      label: 'مباشر الآن',
      icon: <Radio className="h-4 w-4 icon-3d-svg" />,
    },
    {
      id: 'analytics',
      label: 'التحليلات',
      icon: <BarChart3 className="h-4 w-4 icon-3d-svg" />,
    },
    {
      id: 'favorites',
      label: 'المفضلة',
      icon: <Star className="h-4 w-4 icon-3d-svg" />,
    },
    {
      id: 'management',
      label: 'الإدارة',
      icon: <Sliders className="h-4 w-4 icon-3d-svg" />,
    },
  ];

  const showGoalBannerOnCurrentTab =
    goalAlert && (activeTab === 'matches' || activeTab === 'favorites');

  return (
    <div className={`min-h-screen w-full overflow-x-hidden ${theme.canvasBg} text-slate-100 pb-24 md:pb-10`}>
      {/* Top Bar — Clean 3-Zone Contract with 3D Icons */}
      <header
        className={`sticky top-0 z-30 border-b ${theme.borderHairline} bg-[#070b09]/95`}
      >
        <div className="flex w-full items-center justify-between gap-4 px-3 py-3 sm:px-6">
          {/* Zone 1: Brand Title */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              triggerClickAudio();
              setActiveTab('matches');
            }}
            className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <span
              className={`icon-3d-capsule-active inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/25 ${theme.accentText}`}
            >
              <Trophy className="h-4 w-4 icon-3d-svg" />
            </span>
            <span>ماتش بالس</span>
          </a>

          {/* Zone 2: Desktop Single-Line Nav Tabs */}
          <nav
            aria-label="التنقل الرئيسي"
            className="hidden md:flex items-center gap-5 text-sm font-medium"
          >
            {navTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    triggerClickAudio();
                    setActiveTab(tab.id);
                  }}
                  className={`inline-flex items-center gap-2 border-b-2 py-1.5 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? `${theme.accentBorder} text-white font-semibold`
                      : 'border-transparent text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <span
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 ${
                      active
                        ? `icon-3d-capsule-active ${theme.accentText}`
                        : 'icon-3d-capsule text-slate-300'
                    }`}
                  >
                    {tab.icon}
                  </span>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Automatic Live Sync Indicator (Always active, zero manual action needed) */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerClickAudio();
                setActiveTab('live');
              }}
              className={`icon-3d-capsule inline-flex h-10 items-center gap-2 ${theme.buttonRadiusClass} border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-300 transition-colors whitespace-nowrap shrink-0`}
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>مزامنة تلقائية</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content — Full Width edge-to-edge */}
      <main id="top" className="w-full max-w-full min-w-0 px-2 py-5 sm:px-5 space-y-6">
        {/* Goal Alert Banner (only on Home Matches & Favorites for 6 seconds) */}
        {showGoalBannerOnCurrentTab && (
          <GoalAlertToast
            alert={goalAlert}
            theme={theme}
            onDismiss={() => setGoalAlert(null)}
            onOpenMatch={(fixtureId) => {
              const found =
                liveFixtures.find((f) => f.id === fixtureId) ||
                favorites.find((f) => f.id === fixtureId) ||
                null;
              if (found) setSelectedFixture(found);
            }}
          />
        )}

        {/* TAB 1: المباريات (الدول فقط -> الدوريات فقط -> المباريات) */}
        {activeTab === 'matches' && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
                  الدول والدوريات والمباريات
                </h1>
                <p className="text-xs text-slate-400 tabular-nums">
                  نطاق أسبوع كامل من {todayDate} · {mergedTodayAndLive.length} مباراة مباشرة وقادمة ومكتملة · اضغط على الدولة لفتح دورياتها ثم الدوري لعرض مبارياته
                </p>
              </div>
            </div>

            {todayLoading && leagues.length === 0 ? (
              <ProviderStateBox
                type="loading"
                title="جارٍ تحميل الدول والدوريات"
                description=""
                theme={theme}
              />
            ) : todayError && leagues.length === 0 ? (
              <ProviderStateBox
                type={todayError.code === 'MISSING_CONFIG' ? 'missing_config' : 'error'}
                title={
                  todayError.code === 'MISSING_CONFIG'
                    ? 'مفتاح مزود البيانات غير مهيأ'
                    : 'تعذر جلب مباريات اليوم'
                }
                description={todayError.message}
                theme={theme}
                onRetry={() => loadTodayFixtures(true)}
              />
            ) : (
              <CountryLeagueExplorer
                mode="matches"
                fixtures={mergedTodayAndLive}
                directoryLeagues={leagues}
                openCountries={openCountries}
                openLeagues={openLeagues}
                favoriteCountries={favoriteCountries}
                favoriteLeagues={favoriteLeagues}
                favoriteMatchIds={favoriteIds}
                liveAnchorMs={lastLiveSyncAt}
                theme={theme}
                onToggleCountryOpen={toggleCountryOpen}
                onToggleLeagueOpen={toggleLeagueOpen}
                onCollapseAll={handleCollapseAll}
                onToggleFavoriteCountry={toggleFavoriteCountry}
                onToggleFavoriteLeague={toggleFavoriteLeague}
                onToggleFavoriteMatch={toggleFavorite}
                onSelectMatch={handleSelectMatch}
              />
            )}
          </section>
        )}

        {/* TAB 2: مباشر الآن (الدول المباشرة -> الدوريات المباشرة -> المباريات المباشرة) */}
        {activeTab === 'live' && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
                    مباشر الآن
                  </h1>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-400">
                    <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                    <span>LIVE</span>
                  </span>
                </div>
                <p className="text-xs text-slate-400 tabular-nums">
                  المباريات الجارية الآن: {liveFixtures.length} · تظهر جميع المباريات المباشرة مع الدولة والدوري في نفس العنوان وتحديث تلقائي كل ثانية
                </p>
              </div>

              {liveMeta && <CacheCountdownText expiresAt={liveMeta.expiresAt} />}
            </div>

            {liveLoading && liveFixtures.length === 0 ? (
              <ProviderStateBox
                type="loading"
                title="جارٍ تشغيل البث المباشر تلقائيًا"
                description=""
                theme={theme}
              />
            ) : liveError && liveFixtures.length === 0 ? (
              <ProviderStateBox
                type="loading"
                title="جارٍ مزامنة المباريات المباشرة تلقائيًا..."
                description="يتم التبديل التلقائي بين المصادر الآن دون الحاجة لأي تحديث يدوي."
                theme={theme}
              />
            ) : liveFixtures.length === 0 ? (
              <ProviderStateBox
                type="empty"
                title="لا توجد مباريات جارية حاليًا"
                description="لا توجد مباريات كرة قدم جارية حاليًا لدى المزود."
                theme={theme}
              />
            ) : (
              <CountryLeagueExplorer
                mode="live"
                fixtures={liveFixtures}
                directoryLeagues={leagues}
                openCountries={openCountries}
                openLeagues={openLeagues}
                favoriteCountries={favoriteCountries}
                favoriteLeagues={favoriteLeagues}
                favoriteMatchIds={favoriteIds}
                liveAnchorMs={lastLiveSyncAt}
                theme={theme}
                onToggleCountryOpen={toggleCountryOpen}
                onToggleLeagueOpen={toggleLeagueOpen}
                onCollapseAll={handleCollapseAll}
                onToggleFavoriteCountry={toggleFavoriteCountry}
                onToggleFavoriteLeague={toggleFavoriteLeague}
                onToggleFavoriteMatch={toggleFavorite}
                onSelectMatch={handleSelectMatch}
              />
            )}
          </section>
        )}

        {/* TAB 3: التحليلات (الدول -> الدوريات -> المباريات) */}
        {activeTab === 'analytics' && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
                  التحليلات والتوقعات
                </h1>
                <p className="text-xs text-slate-400">
                  اختر الدولة ثم الدوري ثم اضغط على أي مباراة (قادمة أو حية أو مكتملة) لفتح التوقعات وترتيب الدوري.
                </p>
              </div>

              {/* Phase Filter Tabs */}
              <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'upcoming', label: 'القادمة (أسبوع)' },
                    { id: 'live', label: 'الحية' },
                    { id: 'finished', label: 'المكتملة' },
                  ] as Array<{ id: AnalyticsFilter; label: string }>
                ).map((item) => {
                  const active = analyticsFilter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        triggerClickAudio();
                        setAnalyticsFilter(item.id);
                      }}
                      className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? `${theme.accentBg} text-slate-950 font-bold`
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {todayLoading && liveLoading ? (
              <ProviderStateBox
                type="loading"
                title="جارٍ تحميل المباريات للتحليل"
                description=""
                theme={theme}
              />
            ) : todayError && liveError ? (
              <ProviderStateBox
                type={todayError.code === 'MISSING_CONFIG' ? 'missing_config' : 'error'}
                title={
                  todayError.code === 'MISSING_CONFIG'
                    ? 'مفتاح مزود البيانات غير مهيأ'
                    : 'تعذر تحميل بيانات المباريات'
                }
                description={todayError.message}
                theme={theme}
                onRetry={handleManualGlobalRefresh}
              />
            ) : analyticsMatches.length === 0 ? (
              <ProviderStateBox
                type="empty"
                title="لا توجد مباريات متاحة في هذا التصنيف"
                description="جرّب التبديل إلى «الكل» أو تحديث البيانات."
                theme={theme}
                actionLabel="عرض كل المباريات"
                onAction={() => setAnalyticsFilter('all')}
              />
            ) : (
              <CountryLeagueExplorer
                mode="analytics"
                fixtures={analyticsMatches}
                directoryLeagues={leagues}
                openCountries={openCountries}
                openLeagues={openLeagues}
                favoriteCountries={favoriteCountries}
                favoriteLeagues={favoriteLeagues}
                favoriteMatchIds={favoriteIds}
                liveAnchorMs={lastLiveSyncAt}
                theme={theme}
                onToggleCountryOpen={toggleCountryOpen}
                onToggleLeagueOpen={toggleLeagueOpen}
                onCollapseAll={handleCollapseAll}
                onToggleFavoriteCountry={toggleFavoriteCountry}
                onToggleFavoriteLeague={toggleFavoriteLeague}
                onToggleFavoriteMatch={toggleFavorite}
                onSelectMatch={handleSelectMatch}
              />
            )}
          </section>
        )}

        {/* TAB 4: المفضلة (تشمل تفضيلات الدول والدوريات والمباريات) */}
        {activeTab === 'favorites' && (
          <section className="space-y-6">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
                المفضلة
              </h1>
              <p className="text-xs text-slate-400 tabular-nums">
                الدول المفضلة: {favoriteCountryList.length} · الدوريات المفضلة: {favoriteLeagueList.length} · المباريات المفضلة: {favorites.length} · يعمل مؤثر هتاف الملعب تلقائيًا عند تسجيل هدف لأي عنصر مفضل أثناء فتح هذه الصفحة.
              </p>
            </div>

            {!hasAnyFavorite ? (
              <ProviderStateBox
                type="empty"
                title="قائمة المفضلة فارغة"
                description="اضغط على أيقونة النجمة في أي دولة أو دوري أو مباراة لإضافتها هنا ومتابعتها بنفس التسلسل."
                theme={theme}
                actionLabel="تصفح الدول والمباريات"
                onAction={() => setActiveTab('matches')}
              />
            ) : (
              <CountryLeagueExplorer
                mode="favorites"
                fixtures={favoritesScopeFixtures}
                directoryLeagues={leagues}
                openCountries={openCountries}
                openLeagues={openLeagues}
                favoriteCountries={favoriteCountries}
                favoriteLeagues={favoriteLeagues}
                favoriteMatchIds={favoriteIds}
                liveAnchorMs={lastLiveSyncAt}
                theme={theme}
                onToggleCountryOpen={toggleCountryOpen}
                onToggleLeagueOpen={toggleLeagueOpen}
                onCollapseAll={handleCollapseAll}
                onToggleFavoriteCountry={toggleFavoriteCountry}
                onToggleFavoriteLeague={toggleFavoriteLeague}
                onToggleFavoriteMatch={toggleFavorite}
                onSelectMatch={handleSelectMatch}
              />
            )}
          </section>
        )}

        {/* TAB 5: الإدارة */}
        {activeTab === 'management' && (
          <ManagementTab
            settings={settings}
            theme={theme}
            providerStatus={providerStatus}
            checkingHealth={checkingHealth}
            onCheckHealth={() => {
              triggerClickAudio();
              checkHealth();
              loadLeagues();
              loadTodayFixtures(true);
              loadLiveFixtures(true, false);
            }}
            onChangeGoalSound={(goalSound) => {
              triggerClickAudio();
              setSettings((prev) => ({ ...prev, goalSound }));
            }}
            onChangeClickSound={(clickSound: ClickSoundId) => {
              setSettings((prev) => ({ ...prev, clickSound }));
            }}
            onChangeThemeTemplate={(themeTemplate: ThemeTemplateId) => {
              setSettings((prev) => ({ ...prev, themeTemplate }));
            }}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb-Zone Tab Bar with 3D Icon Capsules */}
      <nav
        aria-label="شريط التبويبات السفلي"
        className={`fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t ${theme.borderHairline} bg-[#070b09]/95 md:hidden`}
      >
        {navTabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                triggerClickAudio();
                setActiveTab(tab.id);
              }}
              className={`flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-1.5 transition-colors ${
                active ? theme.accentText : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span
                className={`inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 ${
                  active
                    ? `icon-3d-capsule-active ${theme.accentText}`
                    : 'icon-3d-capsule text-slate-300'
                }`}
              >
                {tab.icon}
              </span>
              <span className="truncate text-[10px] font-semibold">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Match Details Modal (Predictions + League Standings) */}
      <MatchDetailsModal
        fixture={activeSelectedFixture}
        fallbackSeason={selectedFixtureFallbackSeason}
        isFavorite={
          activeSelectedFixture
            ? favoriteIds.has(activeSelectedFixture.id)
            : false
        }
        liveAnchorMs={lastLiveSyncAt}
        theme={theme}
        onToggleFavorite={toggleFavorite}
        onClose={() => setSelectedFixture(null)}
      />
    </div>
  );
}
