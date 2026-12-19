export type MapsNavigationMode = 'auto_buttons' | 'with_voice_tool';

export interface MapsAndPhotosPrefs {
  mode: MapsNavigationMode;
  enableWikimediaRef: boolean;
}

export interface WikimediaPhotoResult {
  pageId: number;
  title: string;
  thumbUrl: string;
  pageUrl: string;
  artist: string;
  license: string;
}

export interface MapActionTarget {
  query: string;
  label?: string;
  action?: 'search' | 'directions';
}

const MAPS_PREFS_STORAGE_KEY = 'xiaojiaren_maps_prefs_v1';

export const DEFAULT_MAPS_PREFS: MapsAndPhotosPrefs = {
  mode: 'auto_buttons',
  enableWikimediaRef: false,
};

export const loadMapsPrefs = (): MapsAndPhotosPrefs => {
  try {
    const raw = localStorage.getItem(MAPS_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_MAPS_PREFS;
    const parsed = JSON.parse(raw);
    return {
      mode: parsed?.mode === 'with_voice_tool' ? 'with_voice_tool' : 'auto_buttons',
      enableWikimediaRef: Boolean(parsed?.enableWikimediaRef),
    };
  } catch {
    return DEFAULT_MAPS_PREFS;
  }
};

export const saveMapsPrefs = (prefs: MapsAndPhotosPrefs): void => {
  try {
    localStorage.setItem(MAPS_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
};

export const buildGoogleMapsSearchUrl = (query: string): string =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query.trim())}`;

export const buildGoogleMapsDirectionsUrl = (
  destination: string,
  origin?: { latitude?: number; longitude?: number }
): string => {
  const params = new URLSearchParams({
    api: '1',
    destination: destination.trim(),
  });
  if (
    origin &&
    typeof origin.latitude === 'number' &&
    typeof origin.longitude === 'number' &&
    Number.isFinite(origin.latitude) &&
    Number.isFinite(origin.longitude)
  ) {
    params.set('origin', `${origin.latitude.toFixed(6)},${origin.longitude.toFixed(6)}`);
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
};

export const buildGoogleImageSearchUrl = (query: string): string =>
  `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(query.trim())}`;

/**
 * Extracts unique Taiwanese postal/street addresses from AI reply text.
 * Handles spaces inserted by streaming CJK/OpenCC output (e.g. "新北市 板橋區 文化路 188 號").
 * Zero API cost — runs locally and never alters stored conversation text.
 */
export const extractTaiwanAddresses = (text: string, maxItems = 4): string[] => {
  if (!text) return [];
  const clean = text.replace(/\*\*|__/g, '');
  const cityPattern =
    '(?:台|臺)(?:北|中|南|東)|新北|桃園|新竹|苗栗|彰化|南投|雲林|嘉義|屏東|宜蘭|花蓮|澎湖|金門|連江';
  const regex = new RegExp(
    `(?:(?:${cityPattern})\\s*(?:市|縣)\\s*)?[^\\s，,。；;：:「」『』（）()、！？!?\\n\\r]{1,5}\\s*(?:區|鄉|鎮|市)\\s*[^\\s，,。；;：:「」『』（）()、！？!?\\n\\r]{1,18}(?:路|街|大道)\\s*(?:[一二三四五六七八九十\\d]+\\s*段\\s*)?(?:\\d+\\s*巷\\s*)?(?:\\d+\\s*弄\\s*)?\\d+(?:\\s*(?:之|-)\\s*\\d+)?\\s*號`,
    'g'
  );

  const seen = new Set<string>();
  const results: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(clean)) !== null) {
    // Remove stray spaces between Chinese characters & numbers inserted by streaming transcripts
    const addr = match[0]
      .replace(/^(?:地址|位於|位置|地點)(?:是|在|為)?[:：]?\s*/, '')
      .replace(/^(?:是|在|為)\s*/, '')
      .replace(/\s+/g, '')
      .trim();
    if (addr.length < 6) continue;
    if (seen.has(addr)) continue;
    const isDup = results.some((r) => r.includes(addr) || addr.includes(r));
    if (isDup) continue;
    seen.add(addr);
    results.push(addr);
    if (results.length >= maxItems) break;
  }
  return results;
};

const stripHtmlPlain = (raw: unknown): string => {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
};

const isSafeWikimediaUrl = (raw: unknown): raw is string => {
  if (typeof raw !== 'string') return false;
  try {
    const u = new URL(raw);
    return (
      u.protocol === 'https:' &&
      (u.hostname === 'upload.wikimedia.org' || u.hostname === 'commons.wikimedia.org')
    );
  } catch {
    return false;
  }
};

/**
 * Fetches freely licensed reference photos from Wikimedia Commons (with full author/license attribution).
 */
export const fetchWikimediaPhotos = async (
  rawQuery: string,
  limit = 3
): Promise<WikimediaPhotoResult[]> => {
  const query = rawQuery.trim();
  if (!query) return [];

  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6', // File: namespace on Wikimedia Commons
    gsrsearch: `${query} filetype:bitmap`,
    gsrlimit: String(Math.max(1, Math.min(6, limit))),
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: '400',
    format: 'json',
    origin: '*',
  });

  const resp = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`, {
    signal: AbortSignal.timeout(6000),
  });
  if (!resp.ok) {
    throw new Error('暫時無法連線到 Wikimedia Commons 百科圖庫');
  }

  const data = await resp.json();
  const pagesObj = data?.query?.pages;
  if (!pagesObj || typeof pagesObj !== 'object') return [];

  const results: WikimediaPhotoResult[] = [];
  for (const page of Object.values<any>(pagesObj)) {
    const info = page?.imageinfo?.[0];
    if (!info) continue;
    const thumbUrl = info.thumburl || info.url;
    const pageUrl = info.descriptionurl;
    if (!isSafeWikimediaUrl(thumbUrl) || !isSafeWikimediaUrl(pageUrl)) continue;
    const meta = info.extmetadata || {};
    const artist = stripHtmlPlain(meta.Artist?.value).slice(0, 60) || 'Wikimedia 貢獻者';
    const license = stripHtmlPlain(meta.LicenseShortName?.value).slice(0, 40) || 'CC / 公開授權';
    const cleanTitle = String(page.title || '').replace(/^File:/i, '').replace(/\.[^.]+$/, '');
    results.push({
      pageId: Number(page.pageid) || results.length,
      title: cleanTitle || query,
      thumbUrl,
      pageUrl,
      artist,
      license,
    });
  }
  return results.slice(0, limit);
};
