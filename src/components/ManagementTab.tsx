import React from 'react';
import { Check, KeyRound, Palette, RefreshCw, ShieldCheck, Volume2 } from 'lucide-react';
import {
  AppSettings,
  ClickSoundId,
  GoalSoundId,
  ThemeTemplateId,
} from '../types/football';
import {
  CLICK_SOUND_OPTIONS,
  GOAL_SOUND_OPTIONS,
  playClickSound,
  playGoalSound,
} from '../utils/soundEngine';
import { THEME_TEMPLATES, ThemeTemplateConfig } from '../utils/themeTemplates';

interface ProviderReport {
  configured: boolean;
  connected?: boolean;
  plan?: string | null;
  requestsCurrent?: number | null;
  requestsLimitDay?: number | null;
  errorMessage?: string | null;
}

interface ManagementTabProps {
  settings: AppSettings;
  theme: ThemeTemplateConfig;
  providerStatus: ProviderReport | null;
  checkingHealth: boolean;
  onCheckHealth: () => void;
  onChangeGoalSound: (id: GoalSoundId) => void;
  onChangeClickSound: (id: ClickSoundId) => void;
  onChangeThemeTemplate: (id: ThemeTemplateId) => void;
}

export const ManagementTab: React.FC<ManagementTabProps> = ({
  settings,
  theme,
  providerStatus,
  checkingHealth,
  onCheckHealth,
  onChangeGoalSound,
  onChangeClickSound,
  onChangeThemeTemplate,
}) => {
  const themeList = Object.values(THEME_TEMPLATES);
  const configured = providerStatus?.configured ?? null;
  const connected = providerStatus?.connected ?? null;

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h2 className="font-display text-xl font-bold text-white">
          الإدارة وتخصيص الصوت والمظهر
        </h2>
        <p className="text-sm text-slate-400">
          تُحفظ اختياراتك محليًا على الجهاز وتُطبق تلقائيًا عند فتح التطبيق في كل مرة.
        </p>
      </div>

      {/* Server Provider Connection Status (Never exposes key) */}
      <section className="space-y-3">
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-white">
            حالة اتصال مزود البيانات
          </h3>
          <p className="text-xs text-slate-400">
            يُحفظ مفتاح المزود داخل أسرار البيئة الآمنة على الخادم فقط ولا يُمرّر إلى المتصفح.
          </p>
        </div>

        <div
          className={`flex flex-wrap items-center justify-between gap-4 ${theme.cardRadiusClass} border ${theme.borderHairline} ${theme.surfaceBg} p-4`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 ${
                connected
                  ? `icon-3d-capsule-active ${theme.accentSoftBg}`
                  : 'icon-3d-capsule bg-amber-500/10'
              }`}
            >
              {connected ? (
                <ShieldCheck className={`h-5 w-5 icon-3d-svg ${theme.accentText}`} />
              ) : (
                <KeyRound className={`h-5 w-5 icon-3d-svg ${theme.goldText}`} />
              )}
            </div>

            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-white">
                <span>API-Sports Football v3</span>
                <span aria-hidden="true" className="text-slate-500">
                  ·
                </span>
                <span
                  className={
                    connected === true
                      ? theme.accentText
                      : configured === false || connected === false
                        ? theme.goldText
                        : 'text-slate-400'
                  }
                >
                  {connected === true
                    ? `متصل ومفعّل${providerStatus?.plan ? ` (${providerStatus.plan})` : ''}`
                    : configured === false
                      ? 'غير مهيأ (بانتظار API_FOOTBALL_KEY)'
                      : connected === false
                        ? 'مفتاح مضاف لكن المزود رفض الاتصال'
                        : 'جارٍ التحقق...'}
                </span>
              </div>
              <p className="text-xs text-slate-400 tabular-nums">
                {connected === true
                  ? `الاستهلاك اليومي: ${providerStatus?.requestsCurrent ?? 0} / ${providerStatus?.requestsLimitDay ?? '-'} طلب`
                  : providerStatus?.errorMessage
                    ? providerStatus.errorMessage
                    : 'أضف المتغير API_FOOTBALL_KEY من لوحة الأسرار (Secrets) ثم اضغط «فحص الاتصال».'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCheckHealth}
            disabled={checkingHealth}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 ${theme.buttonRadiusClass} border border-white/15 bg-white/5 px-4 text-xs font-semibold text-white transition-colors hover:bg-white/10 disabled:opacity-50 whitespace-nowrap`}
          >
            <RefreshCw className={`h-4 w-4 ${checkingHealth ? 'animate-spin' : ''}`} />
            <span>فحص الاتصال</span>
          </button>
        </div>
      </section>

      {/* Goal Sounds */}
      <section className="space-y-3">
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-white">
            أصوات الأهداف
          </h3>
          <p className="text-xs text-slate-400">
            يعمل الصوت المختار فقط عند تسجيل هدف لمباراة محفوظة في المفضلة وأثناء وجودك داخل تبويب المفضلة.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {GOAL_SOUND_OPTIONS.map((option) => {
            const active = settings.goalSound === option.id;
            return (
              <div
                key={option.id}
                className={`flex items-center justify-between gap-3 ${theme.cardRadiusClass} border p-4 transition-colors ${
                  active
                    ? `${theme.accentBorder} ${theme.accentSoftBg}`
                    : `${theme.borderHairline} ${theme.surfaceBg}`
                }`}
              >
                <button
                  type="button"
                  onClick={() => onChangeGoalSound(option.id)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-right"
                >
                  <div
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? `${theme.accentBorder} ${theme.accentBg} text-slate-950`
                        : 'border-white/25'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5" />}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-white">
                        {option.name}
                      </span>
                      <span aria-hidden="true" className="text-slate-500">
                        ·
                      </span>
                      <span className="font-mono text-xs text-slate-300 tabular-nums">
                        {option.durationLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{option.description}</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => playGoalSound(option.id)}
                  aria-label={`استماع لصوت ${option.name}`}
                  className={`inline-flex h-11 shrink-0 items-center gap-1.5 ${theme.buttonRadiusClass} border border-white/15 bg-white/5 px-3 text-xs font-medium text-white hover:bg-white/10`}
                >
                  <Volume2 className="h-4 w-4" />
                  <span>تجربة</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Click Sounds */}
      <section className="space-y-3">
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-white">
            أصوات النقر
          </h3>
          <p className="text-xs text-slate-400">
            يعمل الصوت المختار عند لمس الأيقونات والأزرار التفاعلية داخل التطبيق.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {CLICK_SOUND_OPTIONS.map((option) => {
            const active = settings.clickSound === option.id;
            return (
              <div
                key={option.id}
                className={`flex items-center justify-between gap-3 ${theme.cardRadiusClass} border p-4 transition-colors ${
                  active
                    ? `${theme.accentBorder} ${theme.accentSoftBg}`
                    : `${theme.borderHairline} ${theme.surfaceBg}`
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onChangeClickSound(option.id);
                    playClickSound(option.id);
                  }}
                  className="flex min-w-0 flex-1 items-start gap-3 text-right"
                >
                  <div
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? `${theme.accentBorder} ${theme.accentBg} text-slate-950`
                        : 'border-white/25'
                    }`}
                  >
                    {active && <Check className="h-3.5 w-3.5" />}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-white">
                        {option.name}
                      </span>
                      <span aria-hidden="true" className="text-slate-500">
                        ·
                      </span>
                      <span className="font-mono text-xs text-slate-300 tabular-nums">
                        {option.durationLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{option.description}</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => playClickSound(option.id)}
                  aria-label={`استماع لصوت ${option.name}`}
                  className={`inline-flex h-11 shrink-0 items-center gap-1.5 ${theme.buttonRadiusClass} border border-white/15 bg-white/5 px-3 text-xs font-medium text-white hover:bg-white/10`}
                >
                  <Volume2 className="h-4 w-4" />
                  <span>تجربة</span>
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Theme & Shape Templates */}
      <section className="space-y-3">
        <div className="flex items-center gap-2.5">
          <span
            className={`icon-3d-capsule inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 ${theme.accentText}`}
          >
            <Palette className="h-4 w-4 icon-3d-svg" />
          </span>
          <h3 className="font-display text-base font-bold text-white">
            قوالب الشكل واللون
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {themeList.map((tpl) => {
            const active = settings.themeTemplate === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  playClickSound(settings.clickSound);
                  onChangeThemeTemplate(tpl.id);
                }}
                className={`flex flex-col justify-between gap-4 ${tpl.cardRadiusClass} border p-4 text-right transition-colors ${
                  active
                    ? `${tpl.accentBorder} ${tpl.accentSoftBg}`
                    : `${theme.borderHairline} ${theme.surfaceBg} hover:bg-white/[0.03]`
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-white">
                      {tpl.name}
                    </span>
                    {active && <Check className={`h-4 w-4 ${tpl.accentText}`} />}
                  </div>
                  <p className="text-xs leading-5 text-slate-400">
                    {tpl.subtitle}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  {tpl.previewSwatches.map((hex, idx) => (
                    <span
                      key={idx}
                      className="h-5 w-5 rounded-md border border-white/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
