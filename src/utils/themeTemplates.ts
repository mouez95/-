import { ThemeTemplateId } from '../types/football';

export interface ThemeTemplateConfig {
  id: ThemeTemplateId;
  name: string;
  subtitle: string;
  previewSwatches: [string, string, string];
  canvasBg: string;
  surfaceBg: string;
  surfaceElevated: string;
  borderHairline: string;
  accentBg: string;
  accentBgHover: string;
  accentText: string;
  accentBorder: string;
  accentSoftBg: string;
  goldText: string;
  cardRadiusClass: string;
  buttonRadiusClass: string;
}

export const THEME_TEMPLATES: Record<ThemeTemplateId, ThemeTemplateConfig> = {
  mint_pulse: {
    id: 'mint_pulse',
    name: 'نبض النعناع',
    subtitle: 'فحمي أخضر داكن مع نعناعي مضيء ولمسة ذهبية',
    previewSwatches: ['#070b09', '#10b981', '#eab308'],
    canvasBg: 'bg-[#070b09]',
    surfaceBg: 'bg-[#0d1411]',
    surfaceElevated: 'bg-[#121c18]',
    borderHairline: 'border-emerald-500/15',
    accentBg: 'bg-emerald-500',
    accentBgHover: 'hover:bg-emerald-400',
    accentText: 'text-emerald-400',
    accentBorder: 'border-emerald-400/50',
    accentSoftBg: 'bg-emerald-500/10',
    goldText: 'text-amber-300',
    cardRadiusClass: 'rounded-xl',
    buttonRadiusClass: 'rounded-lg',
  },
  blue_stadium: {
    id: 'blue_stadium',
    name: 'المدرج الأزرق',
    subtitle: 'كحلي ليلي مع أزرق سماوي متوهج وحواف مستديرة',
    previewSwatches: ['#070b12', '#38bdf8', '#fbbf24'],
    canvasBg: 'bg-[#070b12]',
    surfaceBg: 'bg-[#0d1420]',
    surfaceElevated: 'bg-[#131d2d]',
    borderHairline: 'border-sky-400/15',
    accentBg: 'bg-sky-500',
    accentBgHover: 'hover:bg-sky-400',
    accentText: 'text-sky-400',
    accentBorder: 'border-sky-400/50',
    accentSoftBg: 'bg-sky-500/10',
    goldText: 'text-amber-300',
    cardRadiusClass: 'rounded-2xl',
    buttonRadiusClass: 'rounded-xl',
  },
  goal_spark: {
    id: 'goal_spark',
    name: 'شرارة الهدف',
    subtitle: 'أسود معدني مع كهرماني حاد وزوايا رياضية دقيقة',
    previewSwatches: ['#0b0907', '#f59e0b', '#fb7185'],
    canvasBg: 'bg-[#0b0907]',
    surfaceBg: 'bg-[#15110d]',
    surfaceElevated: 'bg-[#1d1712]',
    borderHairline: 'border-amber-500/15',
    accentBg: 'bg-amber-500',
    accentBgHover: 'hover:bg-amber-400',
    accentText: 'text-amber-400',
    accentBorder: 'border-amber-400/50',
    accentSoftBg: 'bg-amber-500/10',
    goldText: 'text-amber-200',
    cardRadiusClass: 'rounded-lg',
    buttonRadiusClass: 'rounded-md',
  },
  violet_neon: {
    id: 'violet_neon',
    name: 'نيون بنفسجي',
    subtitle: 'داكن عميق مع بنفسجي مضيء وانحناءات مريحة',
    previewSwatches: ['#090812', '#a78bfa', '#34d399'],
    canvasBg: 'bg-[#090812]',
    surfaceBg: 'bg-[#110f20]',
    surfaceElevated: 'bg-[#18152c]',
    borderHairline: 'border-violet-400/15',
    accentBg: 'bg-violet-500',
    accentBgHover: 'hover:bg-violet-400',
    accentText: 'text-violet-300',
    accentBorder: 'border-violet-400/50',
    accentSoftBg: 'bg-violet-500/10',
    goldText: 'text-amber-300',
    cardRadiusClass: 'rounded-3xl',
    buttonRadiusClass: 'rounded-2xl',
  },
};
