import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, RefreshCw, Star, Trophy, TrendingUp, X } from 'lucide-react';
import {
  FixtureItem,
  PredictionData,
  StandingsResponse,
} from '../types/football';
import {
  fetchApiJson,
  formatArabicStatus,
  formatMatchTime,
} from '../utils/footballHelpers';
import { ThemeTemplateConfig } from '../utils/themeTemplates';
import { LiveMinuteText } from './LiveClockText';
import { TeamBadge } from './TeamBadge';

interface MatchDetailsModalProps {
  fixture: FixtureItem | null;
  fallbackSeason?: number | null;
  isFavorite: boolean;
  liveAnchorMs: number;
  theme: ThemeTemplateConfig;
  onToggleFavorite: (fixture: FixtureItem) => void;
  onClose: () => void;
}

export const MatchDetailsModal: React.FC<MatchDetailsModalProps> = ({
  fixture,
  fallbackSeason = null,
  isFavorite,
  liveAnchorMs,
  theme,
  onToggleFavorite,
  onClose,
}) => {
  const [predLoading, setPredLoading] = useState(false);
  const [predError, setPredError] = useState<string | null>(null);
  const [prediction, setPrediction] = useState<PredictionData | null>(null);

  const [standingsLoading, setStandingsLoading] = useState(false);
  const [standingsError, setStandingsError] = useState<string | null>(null);
  const [standings, setStandings] = useState<StandingsResponse | null>(null);
  const [selectedGroupIdx, setSelectedGroupIdx] = useState(0);
  const [reloadTick, setReloadTick] = useState(0);

  const fixtureId = fixture?.id ?? null;
  const leagueId = fixture?.league.id ?? 0;
  const effectiveSeason = fixture?.league.season ?? fallbackSeason ?? null;
  const homeTeamId = fixture?.teams.home.id ?? 0;
  const awayTeamId = fixture?.teams.away.id ?? 0;

  useEffect(() => {
    if (!fixtureId) return;
    let active = true;

    // Fetch provider predictions
    setPredLoading(true);
    setPredError(null);
    setPrediction(null);
    fetchApiJson<PredictionData | null>(`/api/predictions?fixture=${fixtureId}`).then(
      (res) => {
        if (!active) return;
        setPredLoading(false);
        if (!res.ok) {
          setPredError(res.message || 'تعذر جلب توقعات المزود.');
        } else {
          setPrediction(res.data ?? null);
        }
      }
    );

    // Fetch league standings (resolving season on server automatically if missing)
    if (leagueId > 0) {
      setStandingsLoading(true);
      setStandingsError(null);
      setStandings(null);
      setSelectedGroupIdx(0);

      const params = new URLSearchParams({
        league: String(leagueId),
        fixture: String(fixtureId),
      });
      if (effectiveSeason) {
        params.set('season', String(effectiveSeason));
      }

      fetchApiJson<StandingsResponse | null>(
        `/api/standings?${params.toString()}`
      ).then((res) => {
        if (!active) return;
        setStandingsLoading(false);
        if (!res.ok) {
          setStandingsError(res.message || 'تعذر جلب ترتيب الدوري.');
        } else {
          const data = res.data ?? null;
          setStandings(data);
          if (data && data.groups.length > 1) {
            const matchingIdx = data.groups.findIndex((g) =>
              g.rows.some((r) => r.teamId === homeTeamId || r.teamId === awayTeamId)
            );
            if (matchingIdx >= 0) {
              setSelectedGroupIdx(matchingIdx);
            }
          }
        }
      });
    } else {
      setStandingsLoading(false);
      setStandings(null);
      setStandingsError('معرّف الدوري غير متوفر لهذه المواجهة.');
    }

    return () => {
      active = false;
    };
  }, [fixtureId, leagueId, effectiveSeason, homeTeamId, awayTeamId, reloadTick]);

  const teamRanks = useMemo(() => {
    if (!standings || !fixture) return null;
    let homeRow = null;
    let awayRow = null;
    for (const group of standings.groups) {
      for (const row of group.rows) {
        if (row.teamId === fixture.teams.home.id) homeRow = row;
        if (row.teamId === fixture.teams.away.id) awayRow = row;
      }
    }
    if (!homeRow && !awayRow) return null;
    return { homeRow, awayRow };
  }, [standings, fixture]);

  if (!fixture) return null;

  const isLive = fixture.phase === 'live';
  const hasScore =
    fixture.goals.home !== null && fixture.goals.away !== null;

  const parsePercentNum = (val: string | null): number => {
    if (!val) return 0;
    const n = parseInt(val.replace('%', ''), 10);
    return Number.isNaN(n) ? 0 : Math.min(100, Math.max(0, n));
  };

  const displaySeason = standings?.season ?? effectiveSeason;
  const activeGroup =
    standings && standings.groups.length > 0
      ? standings.groups[selectedGroupIdx] || standings.groups[0]
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="تفاصيل المواجهة"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[90vh] w-full max-w-3xl flex-col border ${theme.borderHairline} ${theme.surfaceBg} rounded-t-3xl sm:${theme.cardRadiusClass} overflow-hidden shadow-2xl`}
      >
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <TeamBadge
              src={fixture.league.logo}
              name={fixture.league.name}
              size="sm"
            />
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-bold text-white">
                {fixture.league.name}
              </h2>
              <p className="truncate text-xs text-slate-400">
                {fixture.league.country}
                {displaySeason ? ` · موسم ${displaySeason}` : ''}
                {fixture.venueName ? ` · ${fixture.venueName}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              aria-label="تحديث الترتيب والتوقعات"
              title="تحديث الترتيب والتوقعات"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 text-slate-300 hover:bg-white/10"
            >
              <RefreshCw
                className={`h-4 w-4 ${predLoading || standingsLoading ? 'animate-spin' : ''}`}
              />
            </button>
            <button
              type="button"
              onClick={() => onToggleFavorite(fixture)}
              aria-label={
                isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'
              }
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 text-slate-300 hover:bg-white/10"
            >
              <Star
                className={`h-5 w-5 ${
                  isFavorite ? 'fill-amber-400 text-amber-400' : 'text-slate-400'
                }`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق التفاصيل"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 text-slate-300 hover:bg-white/10"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Scoreboard Header */}
          <section
            className={`${theme.cardRadiusClass} border ${theme.borderHairline} ${theme.surfaceElevated} p-5`}
          >
            <div className="grid grid-cols-3 items-center gap-4">
              <div className="flex flex-col items-center gap-2 text-center">
                <TeamBadge
                  src={fixture.teams.home.logo}
                  name={fixture.teams.home.name}
                  size="lg"
                />
                <span className="font-display text-sm font-bold text-white">
                  {fixture.teams.home.name}
                </span>
                <span className="text-[11px] text-slate-400">
                  المضيف
                  {teamRanks?.homeRow ? ` · المركز #${teamRanks.homeRow.rank}` : ''}
                </span>
              </div>

              <div className="text-center space-y-1.5">
                {hasScore ? (
                  <div
                    dir="ltr"
                    className={`font-mono text-3xl font-bold tabular-nums ${
                      isLive ? theme.accentText : 'text-white'
                    }`}
                  >
                    {fixture.goals.home} - {fixture.goals.away}
                  </div>
                ) : (
                  <div className="font-mono text-2xl font-bold text-slate-200 tabular-nums">
                    {formatMatchTime(fixture.date)}
                  </div>
                )}
                <div className="text-xs font-semibold text-slate-300 tabular-nums">
                  {isLive ? (
                    <LiveMinuteText fixture={fixture} anchorMs={liveAnchorMs} />
                  ) : (
                    formatArabicStatus(fixture)
                  )}
                </div>
              </div>

              <div className="flex flex-col items-center gap-2 text-center">
                <TeamBadge
                  src={fixture.teams.away.logo}
                  name={fixture.teams.away.name}
                  size="lg"
                />
                <span className="font-display text-sm font-bold text-white">
                  {fixture.teams.away.name}
                </span>
                <span className="text-[11px] text-slate-400">
                  الضيف
                  {teamRanks?.awayRow ? ` · المركز #${teamRanks.awayRow.rank}` : ''}
                </span>
              </div>
            </div>
          </section>

          {/* Provider Predictions Section */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <TrendingUp className={`h-5 w-5 ${theme.accentText}`} />
              <h3 className="font-display text-base font-bold text-white">
                توقعات وتحليلات المزود
              </h3>
            </div>

            {predLoading ? (
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5 text-sm text-slate-400 animate-pulse">
                جارٍ جلب توقعات المزود للمواجهة...
              </div>
            ) : predError ? (
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-sm text-slate-300">
                {predError}
              </div>
            ) : !prediction ? (
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-sm text-slate-400">
                لا تتوفر توقعات أو تحليلات من المزود لهذه المباراة حاليًا.
              </div>
            ) : (
              <div
                className={`${theme.cardRadiusClass} border ${theme.borderHairline} bg-white/[0.02] p-5 space-y-5`}
              >
                {/* Probabilities */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {[
                    {
                      label: `فوز ${fixture.teams.home.name}`,
                      pct: prediction.percent.home,
                      barClass: theme.accentBg,
                    },
                    {
                      label: 'التعادل',
                      pct: prediction.percent.draw,
                      barClass: 'bg-amber-400',
                    },
                    {
                      label: `فوز ${fixture.teams.away.name}`,
                      pct: prediction.percent.away,
                      barClass: 'bg-sky-400',
                    },
                  ].map((item, idx) => {
                    const num = parsePercentNum(item.pct);
                    return (
                      <div key={idx} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="truncate text-slate-300">
                            {item.label}
                          </span>
                          <span className="font-mono font-bold text-white tabular-nums">
                            {item.pct || 'غير متاح'}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                          <div
                            className={`h-full ${item.barClass}`}
                            style={{ width: `${num}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {(prediction.advice || prediction.winnerName) && (
                  <div className="space-y-1 border-t border-white/10 pt-3 text-sm">
                    {prediction.winnerName && (
                      <p className="text-slate-200">
                        <span className="text-slate-400">الترجيح المبدئي: </span>
                        <span className="font-semibold text-white">
                          {prediction.winnerName}
                        </span>
                        {prediction.winnerComment
                          ? ` — ${prediction.winnerComment}`
                          : ''}
                      </p>
                    )}
                    {prediction.advice && (
                      <p className="text-slate-300">
                        <span className="text-slate-400">إرشاد المزود: </span>
                        <span dir="ltr" className="inline-block font-mono text-xs text-slate-200">
                          {prediction.advice}
                        </span>
                      </p>
                    )}
                  </div>
                )}

                {prediction.comparison && (
                  <div className="space-y-2.5 border-t border-white/10 pt-3">
                    <p className="text-xs font-semibold text-slate-400">
                      مقارنة المؤشرات حسب المزود
                    </p>
                    <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-3">
                      {[
                        { label: 'الفورمة', pair: prediction.comparison.form },
                        { label: 'الهجوم', pair: prediction.comparison.att },
                        { label: 'الدفاع', pair: prediction.comparison.def },
                        { label: 'المواجهات', pair: prediction.comparison.h2h },
                        { label: 'الأهداف', pair: prediction.comparison.goals },
                        { label: 'الإجمالي', pair: prediction.comparison.total },
                      ].map((row, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between border-b border-white/5 pb-1 tabular-nums"
                        >
                          <span className="text-slate-400">{row.label}</span>
                          <span dir="ltr" className="font-mono text-slate-200">
                            {row.pair.home ?? '-'} / {row.pair.away ?? '-'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>
                    تنبيه: التوقعات المعروضة احتمالية مستندة إلى بيانات المزود وليست ضمانًا للنتيجة النهائية.
                  </span>
                </div>
              </div>
            )}
          </section>

          {/* League Standings Section */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className={`h-5 w-5 ${theme.goldText}`} />
                <h3 className="font-display text-base font-bold text-white">
                  ترتيب الدوري
                  {displaySeason ? ` (موسم ${displaySeason})` : ''}
                </h3>
              </div>

              {standings && standings.groups.length > 1 && (
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-black/30 p-1">
                  {standings.groups.map((grp, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedGroupIdx(idx)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        selectedGroupIdx === idx
                          ? `${theme.accentBg} text-slate-950 font-bold`
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {grp.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {standingsLoading ? (
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-5 text-sm text-slate-400 animate-pulse">
                جارٍ تحميل ترتيب البطولة من الخادم...
              </div>
            ) : standingsError ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-sm text-slate-300">
                <span>{standingsError}</span>
                <button
                  type="button"
                  onClick={() => setReloadTick((t) => t + 1)}
                  className={`inline-flex h-10 items-center gap-1.5 ${theme.buttonRadiusClass} border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10`}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>إعادة المحاولة</span>
                </button>
              </div>
            ) : !activeGroup ? (
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-sm text-slate-400">
                لا يتوفر جدول ترتيب لهذه البطولة أو الموسم لدى المزود حاليًا.
              </div>
            ) : (
              <div className="space-y-3">
                {standings?.isFreePlanFallback && (
                  <div className="flex items-start gap-2 rounded-lg border border-sky-400/20 bg-sky-500/5 p-3 text-xs text-sky-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                    <span>
                      ملاحظة: الخطة المجانية في API-Sports تتيح مواسم 2022–2024 فقط، لذا يتم عرض أحدث ترتيب متاح من المزود (موسم {standings.season}) بدلًا من موسم {standings.requestedSeason}.
                    </span>
                  </div>
                )}

                <div
                  className={`${theme.cardRadiusClass} border ${theme.borderHairline} overflow-hidden bg-white/[0.02]`}
                >
                {standings && standings.groups.length > 1 && (
                  <div className="border-b border-white/10 px-4 py-2 text-xs font-semibold text-slate-300">
                    {activeGroup.name}
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="px-3 py-2.5 font-medium">#</th>
                        <th className="px-3 py-2.5 font-medium">الفريق</th>
                        <th className="px-2 py-2.5 text-center font-medium">ل</th>
                        <th className="px-2 py-2.5 text-center font-medium">ف</th>
                        <th className="px-2 py-2.5 text-center font-medium">ت</th>
                        <th className="px-2 py-2.5 text-center font-medium">خ</th>
                        <th className="px-2 py-2.5 text-center font-medium">+/-</th>
                        <th className="px-3 py-2.5 text-center font-medium">نقاط</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05] tabular-nums">
                      {activeGroup.rows.map((row) => {
                        const isMatchTeam =
                          row.teamId === fixture.teams.home.id ||
                          row.teamId === fixture.teams.away.id;
                        return (
                          <tr
                            key={`${row.rank}-${row.teamId}`}
                            className={
                              isMatchTeam ? theme.accentSoftBg : 'hover:bg-white/[0.02]'
                            }
                          >
                            <td className="px-3 py-2.5 font-mono text-slate-400">
                              {row.rank}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <TeamBadge
                                  src={row.teamLogo}
                                  name={row.teamName}
                                  size="sm"
                                />
                                <span
                                  className={`truncate font-medium ${
                                    isMatchTeam ? 'text-white font-bold' : 'text-slate-200'
                                  }`}
                                >
                                  {row.teamName}
                                </span>
                              </div>
                            </td>
                            <td className="px-2 py-2.5 text-center font-mono text-slate-300">
                              {row.played}
                            </td>
                            <td className="px-2 py-2.5 text-center font-mono text-slate-300">
                              {row.win}
                            </td>
                            <td className="px-2 py-2.5 text-center font-mono text-slate-300">
                              {row.draw}
                            </td>
                            <td className="px-2 py-2.5 text-center font-mono text-slate-300">
                              {row.lose}
                            </td>
                            <td
                              dir="ltr"
                              className="px-2 py-2.5 text-center font-mono text-slate-300"
                            >
                              {row.goalsDiff > 0 ? `+${row.goalsDiff}` : row.goalsDiff}
                            </td>
                            <td className="px-3 py-2.5 text-center font-mono font-bold text-white">
                              {row.points}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
