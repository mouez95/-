import React from 'react';
import { Star } from 'lucide-react';
import { FixtureItem } from '../types/football';
import {
  formatArabicStatus,
  formatMatchDateTime,
} from '../utils/footballHelpers';
import { ThemeTemplateConfig } from '../utils/themeTemplates';
import { LiveMinuteText } from './LiveClockText';
import { TeamBadge } from './TeamBadge';

interface MatchCardProps {
  fixture: FixtureItem;
  isFavorite: boolean;
  liveAnchorMs: number;
  theme: ThemeTemplateConfig;
  onToggleFavorite: (fixture: FixtureItem) => void;
  onSelectMatch: (fixture: FixtureItem) => void;
}

export const MatchCard: React.FC<MatchCardProps> = React.memo(
  ({
    fixture,
    isFavorite,
    liveAnchorMs,
    onToggleFavorite,
    onSelectMatch,
  }) => {
    const isLive = fixture.phase === 'live';
    const hasScore =
      fixture.goals.home !== null && fixture.goals.away !== null;

    const tileClass = isLive ? 'score-tile-3d-live' : 'score-tile-3d';
    const homeScoreLabel = hasScore ? String(fixture.goals.home) : '—';
    const awayScoreLabel = hasScore ? String(fixture.goals.away) : '—';

    return (
      <article
        onClick={() => onSelectMatch(fixture)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectMatch(fixture);
          }
        }}
        role="button"
        tabIndex={0}
        aria-label={`عرض تفاصيل ${fixture.teams.home.name} ضد ${fixture.teams.away.name}`}
        className="match-card-opt group relative mx-auto w-full max-w-full min-w-0 cursor-pointer select-none px-0.5 py-1 transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-2xl"
      >
        {/* Main 3D Metallic Broadcast Bar (Centered, edge-to-edge within viewport) */}
        <div className="relative mx-auto flex w-full max-w-full min-w-0 items-center justify-center">
          {/* Home Team 3D Crest (Right side in RTL) */}
          <div className="relative z-20 -ml-1.5 sm:-ml-2.5 shrink-0 transition-transform duration-150 group-hover:scale-105">
            <TeamBadge
              src={fixture.teams.home.logo}
              name={fixture.teams.home.name}
              size="xl"
              variant="medallion"
            />
          </div>

          {/* Horizontal 3D Silver-Platinum Ribbon with Symmetric Centered Score Grid */}
          <div className="broadcast-ribbon-3d relative z-10 grid min-h-[48px] sm:min-h-[60px] w-full min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-3 overflow-hidden rounded-xl border border-white/75 px-2.5 sm:px-5 py-1.5">
            {/* Home Team Name */}
            <div className="min-w-0 text-right pr-0.5 sm:pr-2">
              <span
                className={`block truncate font-display text-[11px] sm:text-sm md:text-base tracking-tight ${
                  fixture.teams.home.winner
                    ? 'font-black text-slate-950'
                    : 'font-extrabold text-slate-900'
                }`}
              >
                {fixture.teams.home.name}
              </span>
            </div>

            {/* Center 3D Score Tiles + VS Emblem (Always mathematically centered) */}
            <div className="flex shrink-0 items-center justify-center gap-1 sm:gap-2.5 px-0.5">
              {/* Home Score Tile */}
              <div
                className={`${tileClass} flex h-9 w-8 sm:h-12 sm:w-11 items-center justify-center rounded-lg border border-sky-300/45 font-mono text-lg sm:text-2xl font-black text-white tabular-nums`}
              >
                {homeScoreLabel}
              </div>

              {/* 3D VS */}
              <span
                aria-hidden="true"
                className="vs-badge-3d font-display text-sm sm:text-xl font-black italic tracking-tighter px-0.5"
              >
                VS
              </span>

              {/* Away Score Tile */}
              <div
                className={`${tileClass} flex h-9 w-8 sm:h-12 sm:w-11 items-center justify-center rounded-lg border border-sky-300/45 font-mono text-lg sm:text-2xl font-black text-white tabular-nums`}
              >
                {awayScoreLabel}
              </div>
            </div>

            {/* Away Team Name */}
            <div className="min-w-0 text-left pl-0.5 sm:pl-2">
              <span
                className={`block truncate font-display text-[11px] sm:text-sm md:text-base tracking-tight ${
                  fixture.teams.away.winner
                    ? 'font-black text-slate-950'
                    : 'font-extrabold text-slate-900'
                }`}
              >
                {fixture.teams.away.name}
              </span>
            </div>
          </div>

          {/* Away Team 3D Crest (Left side in RTL) */}
          <div className="relative z-20 -mr-1.5 sm:-mr-2.5 shrink-0 transition-transform duration-150 group-hover:scale-105">
            <TeamBadge
              src={fixture.teams.away.logo}
              name={fixture.teams.away.name}
              size="xl"
              variant="medallion"
            />
          </div>
        </div>

        {/* Centered Dark 3D Sub-Tray Underneath */}
        <div className="relative z-10 -mt-1 flex w-full max-w-full justify-center px-3 sm:px-6">
          <div className="subtray-3d inline-flex max-w-full min-w-0 items-center justify-center gap-2 sm:gap-3.5 rounded-b-xl border border-t-0 border-sky-400/35 px-3 sm:px-5 py-1 text-[11px] sm:text-xs text-slate-200">
            {/* Live badge or Status */}
            {isLive ? (
              <span className="inline-flex min-w-0 items-center gap-1.5 font-bold text-emerald-300">
                <span className="h-2 w-2 shrink-0 rounded-full bg-rose-500 animate-pulse" />
                <span className="shrink-0">مباشر</span>
                <span aria-hidden="true" className="text-slate-500">
                  |
                </span>
                <LiveMinuteText
                  fixture={fixture}
                  anchorMs={liveAnchorMs}
                  className="font-mono font-bold text-emerald-300 tabular-nums shrink-0"
                />
              </span>
            ) : (
              <span className="inline-flex min-w-0 items-center gap-1.5 sm:gap-2 truncate font-semibold text-slate-200">
                <span className="truncate">{formatArabicStatus(fixture)}</span>
                <span aria-hidden="true" className="text-slate-500 shrink-0">
                  |
                </span>
                <span className="font-mono font-bold text-sky-300 tabular-nums shrink-0">
                  {formatMatchDateTime(fixture.date)}
                </span>
              </span>
            )}

            <span aria-hidden="true" className="text-slate-600 shrink-0">
              |
            </span>

            {/* 3D Favorite Star Button */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(fixture);
              }}
              onKeyDown={(e) => e.stopPropagation()}
              aria-label={
                isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'
              }
              className="inline-flex h-10 w-10 -my-2 -ml-2 shrink-0 items-center justify-center rounded-lg transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
            >
              <Star
                className={`h-4 w-4 icon-3d-svg ${
                  isFavorite
                    ? 'fill-amber-400 text-amber-300'
                    : 'text-slate-400 hover:text-amber-300'
                }`}
              />
            </button>
          </div>
        </div>
      </article>
    );
  }
);
