import React from 'react';
import { BellRing, X } from 'lucide-react';
import { GoalAlertBanner } from '../types/football';
import { ThemeTemplateConfig } from '../utils/themeTemplates';

interface GoalAlertToastProps {
  alert: GoalAlertBanner;
  theme: ThemeTemplateConfig;
  onDismiss: () => void;
  onOpenMatch: (fixtureId: number) => void;
}

export const GoalAlertToast: React.FC<GoalAlertToastProps> = ({
  alert,
  theme,
  onDismiss,
  onOpenMatch,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`${theme.cardRadiusClass} border ${theme.accentBorder} ${theme.surfaceElevated} p-4 shadow-lg shadow-black/40`}
    >
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onOpenMatch(alert.fixtureId)}
          className="flex min-w-0 flex-1 items-start gap-3 text-right"
        >
          <div
            className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${theme.accentSoftBg} ${theme.accentText}`}
          >
            <BellRing className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`font-bold ${theme.accentText}`}>
                هدف جديد في المفضلة!
              </span>
              <span aria-hidden="true" className="text-slate-500">
                ·
              </span>
              <span className="truncate text-slate-400">{alert.leagueName}</span>
            </div>
            <p className="font-display text-base font-bold text-white tabular-nums">
              {alert.homeName} {alert.homeGoals} - {alert.awayGoals} {alert.awayName}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="إغلاق إشعار الهدف"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
