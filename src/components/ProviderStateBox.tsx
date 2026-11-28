import React from 'react';
import { AlertTriangle, KeyRound, RefreshCw, SearchX } from 'lucide-react';
import { ThemeTemplateConfig } from '../utils/themeTemplates';

interface ProviderStateBoxProps {
  type: 'loading' | 'missing_config' | 'error' | 'empty';
  title: string;
  description: string;
  theme: ThemeTemplateConfig;
  onRetry?: () => void;
  actionLabel?: string;
  onAction?: () => void;
}

export const ProviderStateBox: React.FC<ProviderStateBoxProps> = ({
  type,
  title,
  description,
  theme,
  onRetry,
  actionLabel,
  onAction,
}) => {
  if (type === 'loading') {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className={`${theme.cardRadiusClass} border ${theme.borderHairline} ${theme.surfaceBg} p-4 animate-pulse space-y-4`}
          >
            <div className="h-4 w-40 rounded bg-white/10" />
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-lg bg-white/10" />
                <div className="h-4 w-28 rounded bg-white/10" />
              </div>
              <div className="h-6 w-12 rounded bg-white/10" />
              <div className="flex items-center gap-3">
                <div className="h-4 w-28 rounded bg-white/10" />
                <div className="h-9 w-9 rounded-lg bg-white/10" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  const Icon =
    type === 'missing_config'
      ? KeyRound
      : type === 'error'
        ? AlertTriangle
        : SearchX;

  return (
    <div
      className={`${theme.cardRadiusClass} border ${theme.borderHairline} ${theme.surfaceBg} p-8 text-center space-y-4`}
    >
      <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-white/5 text-slate-200">
        <Icon className={`h-6 w-6 ${type === 'missing_config' ? theme.goldText : theme.accentText}`} />
      </div>

      <div className="mx-auto max-w-lg space-y-1.5">
        <h3 className="font-display text-lg font-bold text-white">{title}</h3>
        <p className="text-sm leading-6 text-slate-400">{description}</p>
      </div>

      {type === 'missing_config' && (
        <div className="mx-auto max-w-md rounded-lg border border-white/10 bg-black/30 px-4 py-3 text-xs text-slate-300 leading-6">
          أضف المتغير <code dir="ltr" className="font-mono text-amber-300">API_FOOTBALL_KEY</code> في لوحة الأسرار (Secrets) على الخادم ثم أعد المحاولة لجلب المباريات والنتائج الحية الفعلية من API-Sports.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className={`inline-flex min-h-[44px] items-center gap-2 ${theme.buttonRadiusClass} ${theme.accentBg} ${theme.accentBgHover} px-5 py-2 text-xs font-bold text-slate-950 transition-colors whitespace-nowrap`}
          >
            <RefreshCw className="h-4 w-4" />
            <span>إعادة المحاولة</span>
          </button>
        )}

        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className={`inline-flex min-h-[44px] items-center gap-2 ${theme.buttonRadiusClass} border border-white/15 bg-white/5 px-5 py-2 text-xs font-semibold text-white hover:bg-white/10 transition-colors whitespace-nowrap`}
          >
            <span>{actionLabel}</span>
          </button>
        )}
      </div>
    </div>
  );
};
