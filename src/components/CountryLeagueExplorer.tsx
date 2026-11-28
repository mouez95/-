import React, { useDeferredValue, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FolderMinus,
  Globe,
  Search,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import { FixtureItem, LeagueDirectoryItem } from '../types/football';
import { ThemeTemplateConfig } from '../utils/themeTemplates';
import { MatchCard } from './MatchCard';
import { TeamBadge } from './TeamBadge';

export type ExplorerMode = 'matches' | 'live' | 'analytics' | 'favorites';
type CountryQuickScope = 'all' | 'with_matches' | 'favorites';

interface ExplorerLeagueNode {
  id: number;
  name: string;
  country: string;
  logo: string | null;
  season: number | null;
  matches: FixtureItem[];
  liveCount: number;
}

interface ExplorerCountryNode {
  country: string;
  flag: string | null;
  leagues: ExplorerLeagueNode[];
  totalMatches: number;
  liveCount: number;
}

interface CountryLeagueExplorerProps {
  mode: ExplorerMode;
  fixtures: FixtureItem[];
  directoryLeagues: LeagueDirectoryItem[];
  openCountries: Set<string>;
  openLeagues: Set<number>;
  favoriteCountries: Set<string>;
  favoriteLeagues: Set<number>;
  favoriteMatchIds: Set<number>;
  liveAnchorMs: number;
  theme: ThemeTemplateConfig;
  onToggleCountryOpen: (country: string) => void;
  onToggleLeagueOpen: (leagueId: number) => void;
  onCollapseAll: () => void;
  onToggleFavoriteCountry: (country: string) => void;
  onToggleFavoriteLeague: (leagueId: number) => void;
  onToggleFavoriteMatch: (fixture: FixtureItem) => void;
  onSelectMatch: (fixture: FixtureItem) => void;
}

const INITIAL_COUNTRY_LIMIT = 120;
const COUNTRY_STEP = 100;

export const CountryLeagueExplorer: React.FC<CountryLeagueExplorerProps> = React.memo(
  ({
    mode,
    fixtures,
    directoryLeagues,
    openCountries,
    openLeagues,
    favoriteCountries,
    favoriteLeagues,
    favoriteMatchIds,
    liveAnchorMs,
    theme,
    onToggleCountryOpen,
    onToggleLeagueOpen,
    onCollapseAll,
    onToggleFavoriteCountry,
    onToggleFavoriteLeague,
    onToggleFavoriteMatch,
    onSelectMatch,
  }) => {
    const [searchQuery, setSearchQuery] = useState('');
    const deferredQuery = useDeferredValue(searchQuery);
    const [quickScope, setQuickScope] = useState<CountryQuickScope>('all');
    const [visibleLimit, setVisibleLimit] = useState(INITIAL_COUNTRY_LIMIT);

    // Direct Country+League groups for Live mode (always expanded, Country + League in one header)
    const liveLeagueGroups = useMemo(() => {
      if (mode !== 'live') return [];
      const q = deferredQuery.trim().toLowerCase();

      const groupMap = new Map<
        string,
        {
          key: string;
          leagueId: number;
          leagueName: string;
          country: string;
          flag: string | null;
          leagueLogo: string | null;
          matches: FixtureItem[];
        }
      >();

      for (const f of fixtures) {
        const country = f.league.country || 'World';
        const key = `${country}|${f.league.id}`;
        let grp = groupMap.get(key);
        if (!grp) {
          grp = {
            key,
            leagueId: f.league.id,
            leagueName: f.league.name,
            country,
            flag: f.league.flag,
            leagueLogo: f.league.logo,
            matches: [],
          };
          groupMap.set(key, grp);
        } else {
          if (!grp.flag && f.league.flag) grp.flag = f.league.flag;
          if (!grp.leagueLogo && f.league.logo) grp.leagueLogo = f.league.logo;
        }
        grp.matches.push(f);
      }

      const list = Array.from(groupMap.values())
        .map((grp) => {
          if (!q) return grp;
          const headerMatch =
            grp.country.toLowerCase().includes(q) ||
            grp.leagueName.toLowerCase().includes(q);
          if (headerMatch) return grp;
          const matchingFixtures = grp.matches.filter(
            (m) =>
              m.teams.home.name.toLowerCase().includes(q) ||
              m.teams.away.name.toLowerCase().includes(q)
          );
          return { ...grp, matches: matchingFixtures };
        })
        .filter((grp) => grp.matches.length > 0);

      return list.sort((a, b) => {
        const aFav =
          favoriteCountries.has(a.country) || favoriteLeagues.has(a.leagueId)
            ? 1
            : 0;
        const bFav =
          favoriteCountries.has(b.country) || favoriteLeagues.has(b.leagueId)
            ? 1
            : 0;
        if (aFav !== bFav) return bFav - aFav;
        if (a.matches.length !== b.matches.length) {
          return b.matches.length - a.matches.length;
        }
        return a.country.localeCompare(b.country, 'ar');
      });
    }, [mode, fixtures, deferredQuery, favoriteCountries, favoriteLeagues]);

    // Build Country -> League -> Matches hierarchy for Matches / Analytics
    const countryNodes = useMemo<ExplorerCountryNode[]>(() => {
      if (mode === 'favorites' || mode === 'live') return [];

      const countryMap = new Map<
        string,
        {
          country: string;
          flag: string | null;
          leagueMap: Map<number, ExplorerLeagueNode>;
        }
      >();

      const ensureCountry = (country: string, flag: string | null) => {
        const key = country || 'World';
        let entry = countryMap.get(key);
        if (!entry) {
          entry = {
            country: key,
            flag,
            leagueMap: new Map<number, ExplorerLeagueNode>(),
          };
          countryMap.set(key, entry);
        } else if (!entry.flag && flag) {
          entry.flag = flag;
        }
        return entry;
      };

      const ensureLeague = (
        countryEntry: {
          country: string;
          flag: string | null;
          leagueMap: Map<number, ExplorerLeagueNode>;
        },
        leagueId: number,
        name: string,
        logo: string | null,
        season: number | null
      ) => {
        let leagueNode = countryEntry.leagueMap.get(leagueId);
        if (!leagueNode) {
          leagueNode = {
            id: leagueId,
            name,
            country: countryEntry.country,
            logo,
            season,
            matches: [],
            liveCount: 0,
          };
          countryEntry.leagueMap.set(leagueId, leagueNode);
        }
        return leagueNode;
      };

      if (mode === 'matches') {
        for (const l of directoryLeagues) {
          const cEntry = ensureCountry(l.country, l.countryFlag);
          ensureLeague(cEntry, l.id, l.name, l.logo, l.season);
        }
      }

      for (const f of fixtures) {
        const cEntry = ensureCountry(f.league.country, f.league.flag);
        if (!cEntry.leagueMap.has(f.league.id)) {
          const targetName = f.league.name.trim().toLowerCase();
          for (const [existingId, existingNode] of cEntry.leagueMap.entries()) {
            if (
              existingNode.matches.length === 0 &&
              existingNode.name.trim().toLowerCase() === targetName
            ) {
              cEntry.leagueMap.delete(existingId);
              existingNode.id = f.league.id;
              if (!existingNode.logo && f.league.logo) existingNode.logo = f.league.logo;
              cEntry.leagueMap.set(f.league.id, existingNode);
              break;
            }
          }
        }
        const lNode = ensureLeague(
          cEntry,
          f.league.id,
          f.league.name,
          f.league.logo,
          f.league.season
        );
        lNode.matches.push(f);
        if (f.phase === 'live') {
          lNode.liveCount += 1;
        }
      }

      const result: ExplorerCountryNode[] = [];
      for (const cEntry of countryMap.values()) {
        const leagues = Array.from(cEntry.leagueMap.values()).sort((a, b) => {
          const aFav = favoriteLeagues.has(a.id) ? 1 : 0;
          const bFav = favoriteLeagues.has(b.id) ? 1 : 0;
          if (aFav !== bFav) return bFav - aFav;
          if (a.liveCount !== b.liveCount) return b.liveCount - a.liveCount;
          if (a.matches.length !== b.matches.length) {
            return b.matches.length - a.matches.length;
          }
          return a.name.localeCompare(b.name, 'ar');
        });

        let totalMatches = 0;
        let liveCount = 0;
        for (const l of leagues) {
          totalMatches += l.matches.length;
          liveCount += l.liveCount;
        }

        result.push({
          country: cEntry.country,
          flag: cEntry.flag,
          leagues,
          totalMatches,
          liveCount,
        });
      }

      return result.sort((a, b) => {
        const aFav = favoriteCountries.has(a.country) ? 1 : 0;
        const bFav = favoriteCountries.has(b.country) ? 1 : 0;
        if (aFav !== bFav) return bFav - aFav;
        if (a.liveCount !== b.liveCount) return b.liveCount - a.liveCount;
        if ((a.totalMatches > 0 ? 1 : 0) !== (b.totalMatches > 0 ? 1 : 0)) {
          return b.totalMatches - a.totalMatches;
        }
        return a.country.localeCompare(b.country, 'ar');
      });
    }, [
      mode,
      fixtures,
      directoryLeagues,
      favoriteCountries,
      favoriteLeagues,
    ]);

    // Dedicated Favorites structure obeying exact separation rules:
    // 1. Favorited Countries -> Show Country bar + ALL matches of that country (under centered league headers)
    // 2. Favorited Leagues (whose Country is NOT favorited) -> Show Centered League header + its matches (NO Country bar)
    // 3. Favorited Matches (whose Country & League are NOT favorited) -> Show ONLY Match bars (NO Country, NO League)
    const favoritesSections = useMemo(() => {
      if (mode !== 'favorites') {
        return {
          favCountryNodes: [] as ExplorerCountryNode[],
          standaloneFavLeagues: [] as ExplorerLeagueNode[],
          standaloneFavMatches: [] as FixtureItem[],
        };
      }

      const q = deferredQuery.trim().toLowerCase();

      // 1. Favorited Countries -> show ALL matches of that country
      const countryNodesMap = new Map<
        string,
        {
          country: string;
          flag: string | null;
          leagueMap: Map<number, ExplorerLeagueNode>;
        }
      >();

      for (const cName of favoriteCountries) {
        countryNodesMap.set(cName, {
          country: cName,
          flag: null,
          leagueMap: new Map<number, ExplorerLeagueNode>(),
        });
      }

      for (const l of directoryLeagues) {
        if (favoriteCountries.has(l.country)) {
          const entry = countryNodesMap.get(l.country)!;
          if (!entry.flag && l.countryFlag) entry.flag = l.countryFlag;
          if (!entry.leagueMap.has(l.id)) {
            entry.leagueMap.set(l.id, {
              id: l.id,
              name: l.name,
              country: l.country,
              logo: l.logo,
              season: l.season,
              matches: [],
              liveCount: 0,
            });
          }
        }
      }

      // 2. Standalone Favorited Leagues (country not in favoriteCountries)
      const standaloneLeagueMap = new Map<number, ExplorerLeagueNode>();
      for (const lId of favoriteLeagues) {
        const dir = directoryLeagues.find((d) => d.id === lId);
        if (dir && !favoriteCountries.has(dir.country)) {
          standaloneLeagueMap.set(lId, {
            id: dir.id,
            name: dir.name,
            country: dir.country,
            logo: dir.logo,
            season: dir.season,
            matches: [],
            liveCount: 0,
          });
        }
      }

      // 3. Standalone Favorited Matches
      const standaloneMatches: FixtureItem[] = [];

      for (const f of fixtures) {
        const cName = f.league.country || 'World';
        if (favoriteCountries.has(cName)) {
          const cEntry = countryNodesMap.get(cName)!;
          if (!cEntry.flag && f.league.flag) cEntry.flag = f.league.flag;
          let lNode = cEntry.leagueMap.get(f.league.id);
          if (!lNode) {
            lNode = {
              id: f.league.id,
              name: f.league.name,
              country: cName,
              logo: f.league.logo,
              season: f.league.season,
              matches: [],
              liveCount: 0,
            };
            cEntry.leagueMap.set(f.league.id, lNode);
          }
          lNode.matches.push(f);
          if (f.phase === 'live') lNode.liveCount += 1;
        } else if (favoriteLeagues.has(f.league.id)) {
          let lNode = standaloneLeagueMap.get(f.league.id);
          if (!lNode) {
            lNode = {
              id: f.league.id,
              name: f.league.name,
              country: cName,
              logo: f.league.logo,
              season: f.league.season,
              matches: [],
              liveCount: 0,
            };
            standaloneLeagueMap.set(f.league.id, lNode);
          }
          lNode.matches.push(f);
          if (f.phase === 'live') lNode.liveCount += 1;
        } else if (favoriteMatchIds.has(f.id)) {
          standaloneMatches.push(f);
        }
      }

      // Ensure any favorited league without directory entry or fixture still renders if needed
      const favCountryNodes: ExplorerCountryNode[] = [];
      for (const cEntry of countryNodesMap.values()) {
        // Keep leagues with matches first (or all if matches exist)
        const allLeagues = Array.from(cEntry.leagueMap.values())
          .filter((l) => l.matches.length > 0 || favoriteLeagues.has(l.id))
          .sort((a, b) => {
            if (a.liveCount !== b.liveCount) return b.liveCount - a.liveCount;
            if (a.matches.length !== b.matches.length) {
              return b.matches.length - a.matches.length;
            }
            return a.name.localeCompare(b.name, 'ar');
          });
        const leaguesToShow =
          allLeagues.length > 0
            ? allLeagues
            : Array.from(cEntry.leagueMap.values()).slice(0, 10);

        let totalMatches = 0;
        let liveCount = 0;
        for (const l of leaguesToShow) {
          totalMatches += l.matches.length;
          liveCount += l.liveCount;
        }

        if (
          q &&
          !cEntry.country.toLowerCase().includes(q) &&
          !leaguesToShow.some(
            (l) =>
              l.name.toLowerCase().includes(q) ||
              l.matches.some(
                (m) =>
                  m.teams.home.name.toLowerCase().includes(q) ||
                  m.teams.away.name.toLowerCase().includes(q)
              )
          )
        ) {
          continue;
        }

        favCountryNodes.push({
          country: cEntry.country,
          flag: cEntry.flag,
          leagues: leaguesToShow,
          totalMatches,
          liveCount,
        });
      }

      const standaloneFavLeagues = Array.from(standaloneLeagueMap.values()).filter(
        (l) => {
          if (!q) return true;
          return (
            l.name.toLowerCase().includes(q) ||
            l.country.toLowerCase().includes(q) ||
            l.matches.some(
              (m) =>
                m.teams.home.name.toLowerCase().includes(q) ||
                m.teams.away.name.toLowerCase().includes(q)
            )
          );
        }
      );

      const standaloneFavMatches = standaloneMatches.filter((m) => {
        if (!q) return true;
        return (
          m.teams.home.name.toLowerCase().includes(q) ||
          m.teams.away.name.toLowerCase().includes(q) ||
          m.league.name.toLowerCase().includes(q)
        );
      });

      return {
        favCountryNodes,
        standaloneFavLeagues,
        standaloneFavMatches,
      };
    }, [
      mode,
      fixtures,
      directoryLeagues,
      favoriteCountries,
      favoriteLeagues,
      favoriteMatchIds,
      deferredQuery,
    ]);

    // Filter countries for non-favorites modes
    const filteredCountries = useMemo(() => {
      if (mode === 'favorites') return [];
      const q = deferredQuery.trim().toLowerCase();
      return countryNodes.filter((node) => {
        if (mode === 'matches') {
          if (quickScope === 'with_matches' && node.totalMatches === 0) {
            return false;
          }
          if (
            quickScope === 'favorites' &&
            !favoriteCountries.has(node.country) &&
            !node.leagues.some(
              (l) =>
                favoriteLeagues.has(l.id) ||
                l.matches.some((m) => favoriteMatchIds.has(m.id))
            )
          ) {
            return false;
          }
        }
        if (!q) return true;
        if (node.country.toLowerCase().includes(q)) return true;
        return node.leagues.some((l) => l.name.toLowerCase().includes(q));
      });
    }, [
      mode,
      countryNodes,
      deferredQuery,
      quickScope,
      favoriteCountries,
      favoriteLeagues,
      favoriteMatchIds,
    ]);

    const visibleCountries = useMemo(() => {
      const slice = filteredCountries.slice(0, visibleLimit);
      const sliceSet = new Set(slice.map((c) => c.country));
      const extras = filteredCountries
        .slice(visibleLimit)
        .filter((c) => openCountries.has(c.country) && !sliceSet.has(c.country));
      return extras.length > 0 ? [...slice, ...extras] : slice;
    }, [filteredCountries, visibleLimit, openCountries]);

    const hasMore = visibleCountries.length < filteredCountries.length;
    const anyOpenInView =
      mode !== 'favorites' &&
      mode !== 'live' &&
      filteredCountries.some((c) => openCountries.has(c.country));

    /* ==================== LIVE MODE RENDER (Country + League together, ALL matches ALWAYS shown) ==================== */
    if (mode === 'live') {
      return (
        <div className="w-full min-w-0 space-y-5">
          {/* Live Search Bar */}
          <div
            className={`${theme.cardRadiusClass} border ${theme.borderHairline} ${theme.surfaceBg} p-3 sm:p-4`}
          >
            <div className="relative w-full">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن دولة أو دوري أو فريق في المباشر..."
                className="h-11 w-full rounded-xl border border-white/15 bg-black/35 pr-10 pl-9 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {liveLeagueGroups.length === 0 ? (
            <div
              className={`${theme.cardRadiusClass} border ${theme.borderHairline} ${theme.surfaceBg} p-8 text-center text-sm text-slate-400`}
            >
              {searchQuery
                ? `لا توجد مباريات مباشرة مطابقة للبحث «${searchQuery}».`
                : 'لا توجد مباريات مباشرة متاحة حاليًا.'}
            </div>
          ) : (
            <div className="flex w-full min-w-0 flex-col gap-5">
              {liveLeagueGroups.map((group) => {
                const isLeagueFav = favoriteLeagues.has(group.leagueId);
                const isCountryFav = favoriteCountries.has(group.country);

                return (
                  <section
                    key={group.key}
                    className={`w-full min-w-0 overflow-hidden rounded-2xl border bg-gradient-to-b from-slate-900/95 to-[#060a14] shadow-2xl ${
                      isLeagueFav || isCountryFav
                        ? theme.accentBorder
                        : 'border-sky-400/30'
                    }`}
                  >
                    {/* Combined Country + League Icon & Title Bar */}
                    <div className="flex w-full min-w-0 items-center justify-between gap-2.5 border-b border-white/10 bg-gradient-to-l from-slate-800/80 via-slate-900/90 to-slate-950/95 px-3 sm:px-5 py-2.5">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3">
                        {/* Unified Country Flag + League Emblem Capsule */}
                        <span className="icon-3d-capsule-active relative flex h-10 sm:h-11 shrink-0 items-center gap-1.5 rounded-xl border border-white/25 px-2">
                          {group.flag ? (
                            <TeamBadge
                              src={group.flag}
                              name={group.country}
                              size="sm"
                              variant="medallion"
                            />
                          ) : (
                            <Globe className="h-4 w-4 text-sky-300 icon-3d-svg" />
                          )}
                          {group.leagueLogo && (
                            <TeamBadge
                              src={group.leagueLogo}
                              name={group.leagueName}
                              size="sm"
                              variant="medallion"
                            />
                          )}
                        </span>

                        {/* Country : League Name */}
                        <div className="min-w-0 flex-1 truncate text-right">
                          <span className="font-display text-sm sm:text-base font-black text-white">
                            {group.country}
                          </span>
                          <span
                            aria-hidden="true"
                            className="mx-1.5 font-black text-sky-400"
                          >
                            :
                          </span>
                          <span className="font-display text-xs sm:text-base font-bold text-sky-200">
                            {group.leagueName}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-300 tabular-nums">
                          <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                          <span>{group.matches.length} مباشر</span>
                        </span>

                        <button
                          type="button"
                          onClick={() => onToggleFavoriteLeague(group.leagueId)}
                          aria-label={
                            isLeagueFav
                              ? `إزالة ${group.leagueName} من المفضلة`
                              : `إضافة ${group.leagueName} إلى المفضلة`
                          }
                          className="icon-3d-capsule inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 transition-transform hover:scale-105"
                        >
                          <Star
                            className={`h-4 w-4 icon-3d-svg ${
                              isLeagueFav
                                ? 'fill-amber-400 text-amber-300'
                                : 'text-slate-400 hover:text-amber-300'
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* ALL Live Matches ALWAYS Visible Underneath */}
                    <div className="w-full min-w-0 space-y-4 px-2 sm:px-4 py-3.5">
                      {group.matches.map((fixture) => (
                        <MatchCard
                          key={fixture.id}
                          fixture={fixture}
                          isFavorite={favoriteMatchIds.has(fixture.id)}
                          liveAnchorMs={liveAnchorMs}
                          theme={theme}
                          onToggleFavorite={onToggleFavoriteMatch}
                          onSelectMatch={onSelectMatch}
                        />
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    /* ==================== FAVORITES MODE RENDER ==================== */
    if (mode === 'favorites') {
      const {
        favCountryNodes,
        standaloneFavLeagues,
        standaloneFavMatches,
      } = favoritesSections;

      const totalFavItems =
        favCountryNodes.length +
        standaloneFavLeagues.length +
        standaloneFavMatches.length;

      return (
        <div className="w-full space-y-6">
          {/* Search input for favorites */}
          <div
            className={`${theme.cardRadiusClass} border ${theme.borderHairline} ${theme.surfaceBg} p-3 sm:p-4`}
          >
            <div className="relative w-full">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث داخل المفضلة..."
                className="h-11 w-full rounded-xl border border-white/15 bg-black/35 pr-10 pl-9 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          {totalFavItems === 0 ? (
            <div
              className={`${theme.cardRadiusClass} border ${theme.borderHairline} ${theme.surfaceBg} p-8 text-center text-sm text-slate-400`}
            >
              لا توجد عناصر مطابقة في المفضلة.
            </div>
          ) : (
            <div className="w-full space-y-6">
              {/* 1) Standalone Favorited Matches: NO Country icon, NO League header */}
              {standaloneFavMatches.length > 0 && (
                <div className="w-full space-y-4">
                  {standaloneFavMatches.map((fixture) => (
                    <MatchCard
                      key={fixture.id}
                      fixture={fixture}
                      isFavorite={true}
                      liveAnchorMs={liveAnchorMs}
                      theme={theme}
                      onToggleFavorite={onToggleFavoriteMatch}
                      onSelectMatch={onSelectMatch}
                    />
                  ))}
                </div>
              )}

              {/* 2) Standalone Favorited Leagues: NO Country icon, Centered League Header + Full-width Matches */}
              {standaloneFavLeagues.map((league) => (
                <section key={league.id} className="w-full min-w-0 space-y-4">
                  <div className="flex w-full min-w-0 items-center justify-center gap-2">
                    <div className="league-banner-3d inline-flex min-w-0 max-w-full items-center justify-center gap-3 rounded-2xl border border-sky-400/30 px-4 sm:px-6 py-2.5 text-center">
                      <span className="icon-3d-capsule flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 p-1">
                        {league.logo ? (
                          <TeamBadge
                            src={league.logo}
                            name={league.name}
                            size="sm"
                            variant="medallion"
                          />
                        ) : (
                          <Trophy className="h-4 w-4 text-amber-300 icon-3d-svg" />
                        )}
                      </span>
                      <div className="min-w-0 text-center">
                        <h2 className="truncate font-display text-sm sm:text-base font-black text-white">
                          {league.name}
                        </h2>
                        <p className="text-[11px] font-semibold text-sky-200/90 tabular-nums">
                          {league.matches.length}{' '}
                          {league.matches.length === 1 ? 'مباراة' : 'مباريات'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleFavoriteLeague(league.id)}
                      aria-label={`إزالة ${league.name} من المفضلة`}
                      className="icon-3d-capsule inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15"
                    >
                      <Star className="h-4 w-4 fill-amber-400 text-amber-300 icon-3d-svg" />
                    </button>
                  </div>

                  {league.matches.length === 0 ? (
                    <div className="w-full rounded-2xl border border-white/10 bg-white/[0.02] p-4 text-center text-xs text-slate-400">
                      لا توجد مباريات مجدولة خلال هذا الأسبوع في هذا الدوري المفضل.
                    </div>
                  ) : (
                    <div className="w-full min-w-0 space-y-4">
                      {league.matches.map((fixture) => (
                        <MatchCard
                          key={fixture.id}
                          fixture={fixture}
                          isFavorite={favoriteMatchIds.has(fixture.id)}
                          liveAnchorMs={liveAnchorMs}
                          theme={theme}
                          onToggleFavorite={onToggleFavoriteMatch}
                          onSelectMatch={onSelectMatch}
                        />
                      ))}
                    </div>
                  )}
                </section>
              ))}

              {/* 3) Favorited Countries: Full-width Country Bar + ALL matches of that Country */}
              {favCountryNodes.map((countryNode) => (
                <section
                  key={countryNode.country}
                  className="w-full min-w-0 overflow-hidden rounded-2xl border border-sky-400/35 bg-gradient-to-b from-slate-900/90 to-[#060a14] px-2.5 py-4 sm:p-5 space-y-5 shadow-2xl"
                >
                  {/* Full-width Country Rectangular Header */}
                  <div className="flex w-full items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="icon-3d-capsule-active flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/25 p-1.5">
                        {countryNode.flag ? (
                          <TeamBadge
                            src={countryNode.flag}
                            name={countryNode.country}
                            size="md"
                            variant="medallion"
                          />
                        ) : (
                          <Globe className="h-5 w-5 text-sky-300 icon-3d-svg" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <h2 className="truncate font-display text-base sm:text-lg font-black text-white">
                          {countryNode.country}
                        </h2>
                        <p className="text-[11px] text-sky-200/80 tabular-nums">
                          كل مباريات الدولة خلال الأسبوع: {countryNode.totalMatches}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleFavoriteCountry(countryNode.country)}
                      aria-label={`إزالة ${countryNode.country} من المفضلة`}
                      className="icon-3d-capsule inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15"
                    >
                      <Star className="h-5 w-5 fill-amber-400 text-amber-300 icon-3d-svg" />
                    </button>
                  </div>

                  {/* All matches of the favorited country grouped under centered league names */}
                  {countryNode.totalMatches === 0 ? (
                    <div className="w-full rounded-xl border border-white/10 bg-white/[0.02] p-4 text-center text-xs text-slate-400">
                      لا توجد مباريات مجدولة خلال هذا الأسبوع في {countryNode.country}.
                    </div>
                  ) : (
                    <div className="w-full min-w-0 space-y-6">
                      {countryNode.leagues
                        .filter((l) => l.matches.length > 0)
                        .map((league) => (
                          <div key={league.id} className="w-full min-w-0 space-y-4">
                            <div className="flex w-full min-w-0 justify-center">
                              <div className="league-banner-3d inline-flex min-w-0 max-w-full items-center justify-center gap-3 rounded-2xl border border-sky-400/25 px-4 sm:px-6 py-2 text-center">
                                <span className="icon-3d-capsule flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/20 p-1">
                                  {league.logo ? (
                                    <TeamBadge
                                      src={league.logo}
                                      name={league.name}
                                      size="sm"
                                      variant="medallion"
                                    />
                                  ) : (
                                    <Trophy className="h-4 w-4 text-amber-300 icon-3d-svg" />
                                  )}
                                </span>
                                <span className="truncate font-display text-sm font-black text-white">
                                  {league.name}
                                </span>
                              </div>
                            </div>

                            <div className="w-full min-w-0 space-y-4">
                              {league.matches.map((fixture) => (
                                <MatchCard
                                  key={fixture.id}
                                  fixture={fixture}
                                  isFavorite={favoriteMatchIds.has(fixture.id)}
                                  liveAnchorMs={liveAnchorMs}
                                  theme={theme}
                                  onToggleFavorite={onToggleFavoriteMatch}
                                  onSelectMatch={onSelectMatch}
                                />
                              ))}
                            </div>
                          </div>
                        ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
          )}
        </div>
      );
    }

    /* ==================== MATCHES / LIVE / ANALYTICS MODE RENDER ==================== */
    return (
      <div className="w-full space-y-5">
        {/* Search & Manual Collapse Toolbar */}
        <div
          className={`${theme.cardRadiusClass} border ${theme.borderHairline} ${theme.surfaceBg} p-3 sm:p-4`}
        >
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleLimit(INITIAL_COUNTRY_LIMIT);
                }}
                placeholder="ابحث عن دولة أو دوري..."
                className="h-11 w-full rounded-xl border border-white/15 bg-black/35 pr-10 pl-9 text-sm text-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {mode === 'matches' && (
                <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
                  {(
                    [
                      { id: 'all', label: 'كل الدول' },
                      { id: 'with_matches', label: 'لها مباريات هذا الأسبوع' },
                      { id: 'favorites', label: 'المفضلة' },
                    ] as Array<{ id: CountryQuickScope; label: string }>
                  ).map((opt) => {
                    const active = quickScope === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setQuickScope(opt.id);
                          setVisibleLimit(INITIAL_COUNTRY_LIMIT);
                        }}
                        className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? `${theme.accentBg} text-slate-950`
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {anyOpenInView && (
                <button
                  type="button"
                  onClick={onCollapseAll}
                  className="icon-3d-capsule inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 px-3.5 text-xs font-semibold text-slate-200 hover:text-white whitespace-nowrap"
                >
                  <FolderMinus className="h-4 w-4 icon-3d-svg" />
                  <span>إغلاق المفتوح يدويًا</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Empty filtered search state */}
        {filteredCountries.length === 0 ? (
          <div
            className={`${theme.cardRadiusClass} border ${theme.borderHairline} ${theme.surfaceBg} p-8 text-center text-sm text-slate-400`}
          >
            {searchQuery
              ? `لا توجد دول أو دوريات مطابقة للبحث «${searchQuery}».`
              : 'لا توجد دول متاحة ضمن هذا التصنيف حاليًا.'}
          </div>
        ) : (
          /* Vertical Stack of Full-Width Rectangular Country Bars with vertical gap */
          <div className="flex w-full flex-col gap-4">
            {visibleCountries.map((countryNode) => {
              const isCountryOpen = openCountries.has(countryNode.country);
              const isCountryFav = favoriteCountries.has(countryNode.country);

              return (
                <section
                  key={countryNode.country}
                  className={`league-section-opt w-full overflow-hidden rounded-2xl border transition-all ${
                    isCountryOpen
                      ? 'border-sky-400/45 bg-gradient-to-b from-slate-900/95 to-[#060a14] shadow-2xl'
                      : isCountryFav
                        ? `${theme.accentBorder} bg-gradient-to-l from-slate-800/85 via-slate-900/90 to-slate-950/95 shadow-lg`
                        : 'border-white/15 bg-gradient-to-l from-slate-800/65 via-slate-900/85 to-slate-950/95 hover:border-sky-400/40'
                  }`}
                >
                  {/* Full-Width Rectangular Country Bar (edge-to-edge) */}
                  <div className="flex w-full items-center justify-between gap-3 px-3 sm:px-5 py-3">
                    <button
                      type="button"
                      onClick={() => onToggleCountryOpen(countryNode.country)}
                      className="flex min-w-0 flex-1 items-center gap-3.5 text-right focus-visible:outline-none"
                    >
                      <span className="icon-3d-capsule-active flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/20 p-1.5">
                        {countryNode.flag ? (
                          <TeamBadge
                            src={countryNode.flag}
                            name={countryNode.country}
                            size="md"
                            variant="medallion"
                          />
                        ) : (
                          <Globe className="h-6 w-6 text-sky-300 icon-3d-svg" />
                        )}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-display text-base sm:text-lg font-black text-white">
                            {countryNode.country}
                          </span>
                          {countryNode.liveCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-400">
                              <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                              <span>{countryNode.liveCount} مباشر</span>
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 tabular-nums">
                          {countryNode.leagues.length} دوري
                          {countryNode.totalMatches > 0
                            ? ` · ${countryNode.totalMatches} مباراة`
                            : ''}
                        </p>
                      </div>

                      <span className="icon-3d-capsule inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 text-sky-300">
                        {isCountryOpen ? (
                          <ChevronUp className="h-5 w-5" />
                        ) : (
                          <ChevronDown className="h-5 w-5" />
                        )}
                      </span>
                    </button>

                    {/* 3D Favorite Star Toggle on Country */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavoriteCountry(countryNode.country);
                      }}
                      aria-label={
                        isCountryFav
                          ? `إزالة ${countryNode.country} من المفضلة`
                          : `إضافة ${countryNode.country} إلى المفضلة`
                      }
                      className="icon-3d-capsule inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 transition-transform hover:scale-105"
                    >
                      <Star
                        className={`h-5 w-5 icon-3d-svg ${
                          isCountryFav
                            ? 'fill-amber-400 text-amber-300'
                            : 'text-slate-400 hover:text-amber-300'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Expanded Country Content: Centered Leagues ONLY underneath */}
                  {isCountryOpen && (
                    <div className="w-full min-w-0 border-t border-white/10 bg-black/25 px-2 sm:px-4 py-4 space-y-4">
                      {countryNode.leagues.map((league) => {
                        const isLeagueOpen = openLeagues.has(league.id);
                        const isLeagueFav = favoriteLeagues.has(league.id);

                        return (
                          <div key={league.id} className="w-full min-w-0 space-y-3">
                            {/* Centered League Name Header Row */}
                            <div className="flex w-full min-w-0 items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => onToggleLeagueOpen(league.id)}
                                className={`league-banner-3d flex min-w-0 max-w-full flex-1 sm:flex-initial sm:min-w-[300px] items-center justify-center gap-3 rounded-2xl border px-3.5 sm:px-5 py-2.5 text-center transition-all focus-visible:outline-none ${
                                  isLeagueOpen
                                    ? 'border-sky-300/60 shadow-lg'
                                    : 'border-sky-400/25 hover:border-sky-300/45'
                                }`}
                              >
                                <span className="icon-3d-capsule flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 p-1">
                                  {league.logo ? (
                                    <TeamBadge
                                      src={league.logo}
                                      name={league.name}
                                      size="sm"
                                      variant="medallion"
                                    />
                                  ) : (
                                    <Trophy className="h-4 w-4 text-amber-300 icon-3d-svg" />
                                  )}
                                </span>

                                <div className="min-w-0 text-center">
                                  <div className="truncate font-display text-sm sm:text-base font-black text-white">
                                    {league.name}
                                  </div>
                                  <div className="flex items-center justify-center gap-2 text-[11px] font-semibold text-sky-200/90 tabular-nums">
                                    <span>
                                      {league.matches.length}{' '}
                                      {league.matches.length === 1
                                        ? 'مباراة'
                                        : 'مباريات'}
                                    </span>
                                    {league.liveCount > 0 && (
                                      <span className="inline-flex items-center gap-1 font-bold text-rose-400">
                                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
                                        <span>{league.liveCount} مباشر</span>
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {isLeagueOpen ? (
                                  <ChevronUp className="h-4 w-4 shrink-0 text-sky-200" />
                                ) : (
                                  <ChevronDown className="h-4 w-4 shrink-0 text-sky-200" />
                                )}
                              </button>

                              {/* 3D Favorite Star on League */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onToggleFavoriteLeague(league.id);
                                }}
                                aria-label={
                                  isLeagueFav
                                    ? `إزالة ${league.name} من المفضلة`
                                    : `إضافة ${league.name} إلى المفضلة`
                                }
                                className="icon-3d-capsule inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 transition-transform hover:scale-105"
                              >
                                <Star
                                  className={`h-4 w-4 icon-3d-svg ${
                                    isLeagueFav
                                      ? 'fill-amber-400 text-amber-300'
                                      : 'text-slate-400 hover:text-amber-300'
                                  }`}
                                />
                              </button>
                            </div>

                            {/* Expanded League Matches: Full-width from far right to far left */}
                            {isLeagueOpen && (
                              <div className="w-full space-y-4 pt-1">
                                {league.matches.length === 0 ? (
                                  <div className="w-full rounded-xl border border-white/10 bg-white/[0.02] p-4 text-center text-xs text-slate-400">
                                    لا توجد مباريات مجدولة خلال هذا الأسبوع ضمن هذا الدوري حاليًا.
                                  </div>
                                ) : (
                                  league.matches.map((fixture) => (
                                    <MatchCard
                                      key={fixture.id}
                                      fixture={fixture}
                                      isFavorite={favoriteMatchIds.has(fixture.id)}
                                      liveAnchorMs={liveAnchorMs}
                                      theme={theme}
                                      onToggleFavorite={onToggleFavoriteMatch}
                                      onSelectMatch={onSelectMatch}
                                    />
                                  ))
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}

        {hasMore && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              onClick={() =>
                setVisibleLimit((prev) =>
                  Math.min(filteredCountries.length, prev + COUNTRY_STEP)
                )
              }
              className="icon-3d-capsule inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/15 px-6 text-xs font-bold text-white hover:bg-white/10"
            >
              عرض المزيد من الدول ({filteredCountries.length - visibleCountries.length} متبقية)
            </button>
          </div>
        )}
      </div>
    );
  }
);
