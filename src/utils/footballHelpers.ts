import { ApiResult, FixtureItem } from '../types/football';

export function getLocalDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatMatchTime(isoDate: string): string {
  try {
    const dt = new Date(isoDate);
    return new Intl.DateTimeFormat('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(dt);
  } catch {
    return '--:--';
  }
}

export function formatMatchDateTime(isoDate: string): string {
  try {
    const dt = new Date(isoDate);
    if (Number.isNaN(dt.getTime())) return '--:--';
    const timeStr = new Intl.DateTimeFormat('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(dt);

    const now = new Date();
    const todayStr = getLocalDateString(now);
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const tomorrowStr = getLocalDateString(tomorrow);
    const matchStr = getLocalDateString(dt);

    if (matchStr === todayStr) return timeStr;
    if (matchStr === tomorrowStr) return `غدًا · ${timeStr}`;

    const dayPart = new Intl.DateTimeFormat('ar-EG', {
      weekday: 'short',
      day: 'numeric',
      month: 'numeric',
    }).format(dt);
    return `${dayPart} · ${timeStr}`;
  } catch {
    return '--:--';
  }
}

export function formatArabicStatus(fixture: FixtureItem): string {
  const s = fixture.statusShort;
  if (s === 'NS' || s === 'TBD') return 'لم تبدأ';
  if (s === '1H') return 'الشوط الأول';
  if (s === 'HT') return 'استراحة';
  if (s === '2H') return 'الشوط الثاني';
  if (s === 'ET') return 'وقت إضافي';
  if (s === 'BT') return 'استراحة الإضافي';
  if (s === 'P') return 'ركلات ترجيح';
  if (s === 'LIVE') return 'جارية الآن';
  if (s === 'FT') return 'انتهت';
  if (s === 'AET') return 'انتهت بعد التمديد';
  if (s === 'PEN') return 'انتهت بالترجيح';
  if (s === 'PST') return 'مؤجلة';
  if (s === 'CANC') return 'ملغاة';
  if (s === 'SUSP') return 'متوقفة';
  if (s === 'INT') return 'متوقفة مؤقتًا';
  return fixture.statusLong || s;
}

export function formatLiveMinute(
  fixture: FixtureItem,
  localExtraSeconds = 0
): string {
  if (fixture.phase !== 'live') {
    return formatArabicStatus(fixture);
  }
  if (fixture.statusShort === 'HT') return 'استراحة';
  if (fixture.statusShort === 'P') return 'ركلات ترجيح';
  if (fixture.elapsed === null) return 'مباشر';

  // Advance minute smoothly locally based on elapsed seconds since last server sync
  const extraMinutes = Math.floor(localExtraSeconds / 60);
  const displayMinute = fixture.elapsed + extraMinutes;
  const secondsPart = localExtraSeconds % 60;

  if (fixture.extra !== null && fixture.extra > 0) {
    return `${fixture.elapsed}+${fixture.extra}'`;
  }
  return `${displayMinute}'${secondsPart > 0 ? `:${String(secondsPart).padStart(2, '0')}` : ''}`;
}

export async function fetchApiJson<T>(url: string): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    const json = (await res.json()) as ApiResult<T>;
    return json;
  } catch {
    return {
      ok: false,
      code: 'UPSTREAM_ERROR',
      message: 'تعذر الاتصال بالخادم المحلي. تحقق من تشغيل الخادم واتصال الشبكة.',
    };
  }
}
