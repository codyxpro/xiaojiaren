export interface UserLocation {
  label: string;
  streetLabel?: string;
  shortLabel?: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  source: 'gps' | 'ip' | 'manual';
  notice?: string;
  updatedAt: number;
}

const LOCATION_STORAGE_KEY = 'xiaojiaren_location';

export const TAIWAN_QUICK_LOCATIONS = [
  '桃園市桃園區',
  '桃園市中壢區',
  '台北市',
  '新北市',
  '新竹市',
  '台中市',
  '台南市',
  '高雄市',
] as const;

export const loadUserLocation = (): UserLocation | null => {
  try {
    const raw = localStorage.getItem(LOCATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.label === 'string' && parsed.label.trim()) {
      return parsed as UserLocation;
    }
    return null;
  } catch {
    return null;
  }
};

export const saveUserLocation = (location: UserLocation | null): void => {
  try {
    if (!location) {
      localStorage.removeItem(LOCATION_STORAGE_KEY);
    } else {
      localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(location));
    }
  } catch {
    // ignore storage errors
  }
};

const formatReverseGeocodeLabel = (data: any, lat: number, lon: number): string => {
  const parts = [
    data?.countryName,
    data?.principalSubdivision,
    data?.city,
    data?.locality,
  ]
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean);

  // Deduplicate adjacent or identical administrative names (e.g. 桃園市 + 桃園市)
  const unique: string[] = [];
  for (const part of parts) {
    if (!unique.some((u) => u === part || u.includes(part) || part.includes(u))) {
      unique.push(part);
    } else if (unique.length > 0 && part.length > unique[unique.length - 1].length && part.includes(unique[unique.length - 1])) {
      unique[unique.length - 1] = part;
    }
  }

  if (unique.length > 0) {
    return unique.join(' ');
  }
  return `緯度 ${lat.toFixed(4)}, 經度 ${lon.toFixed(4)}`;
};

/**
 * Checks whether a returned coordinate/country plausibly matches the user's device timezone.
 * Catches desktop Chrome/Windows geolocation poisoned by router BSSID or foreign VPN/proxy IPs
 * (e.g. reporting US East Coast -80 lon while the device clock is strictly Asia/Taipei UTC+8).
 */
const isConsistentWithDeviceTimezone = (
  lat: number,
  lon: number,
  countryCode?: string
): boolean => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz === 'Asia/Taipei' || tz === 'Asia/TaiChung') {
      if (countryCode && countryCode.toUpperCase() !== 'TW') {
        return false;
      }
      // Taiwan + outlying islands envelope
      return lat >= 21.5 && lat <= 26.6 && lon >= 118.0 && lon <= 122.6;
    }

    // Generic solar-longitude sanity check from UTC offset (~15 deg per hour)
    const offsetHours = -new Date().getTimezoneOffset() / 60;
    const expectedLon = offsetHours * 15;
    const rawDiff = Math.abs(lon - expectedLon);
    const wrappedDiff = Math.min(rawDiff, 360 - rawDiff);
    return wrappedDiff <= 55;
  } catch {
    return true;
  }
};

const requestPosition = (options: PositionOptions): Promise<GeolocationPosition> =>
  new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });

/**
 * Strips specific alley/lane suffixes (e.g. "金華街10巷48弄" -> "金華街") so we
 * never expose exact house/alley details while giving Search ideal road keywords.
 */
const simplifyRoadName = (raw?: string): string => {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/\d+之?\d*號.*$/, '')
    .replace(/\d+巷.*$/, '')
    .replace(/\d+弄.*$/, '')
    .trim();
};

const reverseGeocodeStreetDetails = async (
  latitude: number,
  longitude: number
): Promise<{
  city?: string;
  district?: string;
  neighborhood?: string;
  area?: string;
  road?: string;
  countryCode?: string;
}> => {
  // Query Nominatim & Photon in parallel for fast, zero-key street + neighborhood precision
  const [nomRes, photonRes] = await Promise.allSettled([
    fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=18&accept-language=zh-TW`,
      { signal: AbortSignal.timeout(4500) }
    ).then((r) => (r.ok ? r.json() : null)),
    fetch(
      `https://photon.komoot.io/reverse?lat=${latitude}&lon=${longitude}`,
      { signal: AbortSignal.timeout(4500) }
    ).then((r) => (r.ok ? r.json() : null)),
  ]);

  const nom = nomRes.status === 'fulfilled' ? nomRes.value : null;
  const photonProps =
    photonRes.status === 'fulfilled' ? photonRes.value?.features?.[0]?.properties : null;

  const addr = nom?.address || {};
  const city = (addr.city || addr.county || addr.state || photonProps?.city || '').toString().trim() || undefined;
  const district =
    (addr.suburb || addr.town || addr.city_district || photonProps?.district || '').toString().trim() || undefined;
  const rawNeighborhood = (addr.neighbourhood || addr.quarter || '').toString().trim();
  const neighborhood = rawNeighborhood && !/^\d+$/.test(rawNeighborhood) ? rawNeighborhood : undefined;
  const area = (addr.village || addr.hamlet || '').toString().trim() || undefined;
  const road = simplifyRoadName(addr.road || photonProps?.street) || undefined;
  const countryCode =
    (typeof addr.country_code === 'string' && addr.country_code) ||
    (typeof photonProps?.countrycode === 'string' && photonProps.countrycode) ||
    undefined;

  return { city, district, neighborhood, area, road, countryCode };
};

export const enrichLocationWithStreet = async (loc: UserLocation): Promise<UserLocation> => {
  if (loc.latitude === undefined || loc.longitude === undefined) return loc;
  const details = await reverseGeocodeStreetDetails(loc.latitude, loc.longitude);
  const parts = [details.city, details.district, details.road].filter(Boolean) as string[];
  if (parts.length === 0) return loc;

  const label = parts.join(' ');
  const hoodParts = [details.neighborhood, details.area]
    .filter((p): p is string => Boolean(p && p !== details.district && p !== details.road))
    .filter((p, i, arr) => arr.indexOf(p) === i);

  const streetLabel = [
    details.district,
    details.road,
    hoodParts.length > 0 ? `（${hoodParts.join('・')}）` : '',
  ]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+（/, '（')
    .trim();

  const shortLabel =
    details.road && details.district
      ? `${details.district.replace(/[區鄉鎮市]$/, '')}・${details.road}`
      : details.road || details.district || loc.shortLabel;

  return {
    ...loc,
    label,
    streetLabel: streetLabel || undefined,
    shortLabel: shortLabel || undefined,
  };
};

const reverseGeocodeCoords = async (
  latitude: number,
  longitude: number
): Promise<{ label: string; streetLabel?: string; shortLabel?: string; countryCode?: string }> => {
  const [streetResult, bdcResult] = await Promise.allSettled([
    reverseGeocodeStreetDetails(latitude, longitude),
    fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=zh-Hant`,
      { signal: AbortSignal.timeout(4500) }
    ).then((r) => (r.ok ? r.json() : null)),
  ]);

  const street = streetResult.status === 'fulfilled' ? streetResult.value : null;
  const bdc = bdcResult.status === 'fulfilled' ? bdcResult.value : null;
  const countryCode =
    street?.countryCode || (typeof bdc?.countryCode === 'string' ? bdc.countryCode : undefined);

  if (street && (street.road || street.district || street.city)) {
    const city = street.city || (typeof bdc?.principalSubdivision === 'string' ? bdc.principalSubdivision.trim() : '');
    const district = street.district || (typeof bdc?.locality === 'string' ? bdc.locality.trim() : '');
    const uniqueParts: string[] = [];
    for (const part of [city, district, street.road]) {
      if (part && !uniqueParts.some((u) => u === part || u.includes(part))) {
        uniqueParts.push(part);
      }
    }
    const hoodParts = [street.neighborhood, street.area]
      .filter((p): p is string => Boolean(p && p !== district && p !== street.road))
      .filter((p, i, arr) => arr.indexOf(p) === i);
    const streetLabel = [
      district,
      street.road,
      hoodParts.length > 0 ? `（${hoodParts.join('・')}）` : '',
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+（/, '（')
      .trim();
    const shortLabel =
      street.road && district
        ? `${district.replace(/[區鄉鎮市]$/, '')}・${street.road}`
        : street.road || district || undefined;

    return {
      label: uniqueParts.join(' '),
      streetLabel: streetLabel || undefined,
      shortLabel,
      countryCode,
    };
  }

  if (bdc) {
    return {
      label: formatReverseGeocodeLabel(bdc, latitude, longitude),
      countryCode,
    };
  }
  return { label: `緯度 ${latitude.toFixed(4)}, 經度 ${longitude.toFixed(4)}` };
};

interface CandidateFix {
  label: string;
  streetLabel?: string;
  shortLabel?: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  countryCode?: string;
  consistent: boolean;
}

const fetchBrowserGpsCandidate = async (): Promise<{ fix?: CandidateFix; errorMessage?: string }> => {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { errorMessage: '此瀏覽器不支援裝置定位' };
  }

  let position: GeolocationPosition;
  try {
    position = await requestPosition({
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 0,
    });
  } catch (err: any) {
    if (err?.code === 1) {
      return { errorMessage: '瀏覽器定位權限未開啟' };
    }
    try {
      position = await requestPosition({
        enableHighAccuracy: false,
        timeout: 6000,
        maximumAge: 0,
      });
    } catch (fallbackErr: any) {
      return {
        errorMessage:
          fallbackErr?.code === 1
            ? '瀏覽器定位權限未開啟'
            : '無法取得瀏覽器 GPS/Wi-Fi 定位',
      };
    }
  }

  const { latitude, longitude, accuracy } = position.coords;
  const geo = await reverseGeocodeCoords(latitude, longitude);
  return {
    fix: {
      label: geo.label,
      streetLabel: geo.streetLabel,
      shortLabel: geo.shortLabel,
      latitude,
      longitude,
      accuracy: typeof accuracy === 'number' && Number.isFinite(accuracy) ? Math.round(accuracy) : undefined,
      countryCode: geo.countryCode,
      consistent: isConsistentWithDeviceTimezone(latitude, longitude, geo.countryCode),
    },
  };
};

const fetchIpCandidate = async (): Promise<CandidateFix | null> => {
  try {
    // Query client-IP geolocation directly (no lat/lon params) as desktop fallback & sanity cross-check
    const resp = await fetch(
      'https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=zh-Hant',
      { signal: AbortSignal.timeout(5000) }
    );
    if (!resp.ok) return null;
    const data = await resp.json();
    const lat = Number(data?.latitude);
    const lon = Number(data?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const countryCode = typeof data?.countryCode === 'string' ? data.countryCode : undefined;
    return {
      label: formatReverseGeocodeLabel(data, lat, lon),
      latitude: lat,
      longitude: lon,
      countryCode,
      consistent: isConsistentWithDeviceTimezone(lat, lon, countryCode),
    };
  } catch {
    return null;
  }
};

export const detectCurrentLocation = async (): Promise<UserLocation> => {
  const [gpsResult, ipCandidate] = await Promise.all([
    fetchBrowserGpsCandidate(),
    fetchIpCandidate(),
  ]);

  const gps = gpsResult.fix;

  // Prefer Browser GPS only when it agrees with device timezone (real GPS or accurate local Wi-Fi)
  if (gps && gps.consistent && (!ipCandidate || !ipCandidate.consistent || (gps.accuracy ?? 99999) <= 5000)) {
    const loc: UserLocation = {
      label: gps.label,
      streetLabel: gps.streetLabel,
      shortLabel: gps.shortLabel,
      latitude: gps.latitude,
      longitude: gps.longitude,
      accuracy: gps.accuracy,
      source: 'gps',
      updatedAt: Date.now(),
    };
    saveUserLocation(loc);
    return loc;
  }

  // Fallback to IP geolocation when browser geolocation failed, was coarse (>5km), or contradicted device timezone (e.g. returned US while clock is UTC+8 Taiwan)
  if (ipCandidate && (ipCandidate.consistent || !gps)) {
    const notice = gps && !gps.consistent
      ? `偵測到瀏覽器裝置定位偏移（回傳「${gps.label}」，與電腦時區不符），已自動改用台灣網路定位。若行政區有誤差，可直接在下方點選或手動套用「桃園市桃園區」。`
      : '目前使用網路 IP 概略定位；若需精確到「桃園區」等行政區，可直接點選或輸入套用。';

    const loc: UserLocation = {
      label: ipCandidate.label,
      latitude: ipCandidate.latitude,
      longitude: ipCandidate.longitude,
      source: 'ip',
      notice,
      updatedAt: Date.now(),
    };
    saveUserLocation(loc);
    return loc;
  }

  // Last resort: use GPS even if mismatched, with explicit warning
  if (gps) {
    const loc: UserLocation = {
      label: gps.label,
      latitude: gps.latitude,
      longitude: gps.longitude,
      accuracy: gps.accuracy,
      source: 'gps',
      notice: !gps.consistent
        ? '偵測結果與系統時區不符（可能受 VPN、公司代理 IP 或裝置定位資料庫影響），建議直接點選或手動輸入實際位置（例如「桃園市桃園區」）。'
        : undefined,
      updatedAt: Date.now(),
    };
    saveUserLocation(loc);
    return loc;
  }

  throw new Error(gpsResult.errorMessage ? `${gpsResult.errorMessage}，請改用手動輸入地點或點選下方常用地區。` : '無法取得位置，請改用手動輸入地點。');
};

/**
 * Saves a manually specified location and enriches it with OpenStreetMap Photon coordinates when available.
 */
export const applyManualLocation = async (rawLabel: string): Promise<UserLocation> => {
  const label = rawLabel.trim();
  let latitude: number | undefined;
  let longitude: number | undefined;

  try {
    const resp = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(label)}&limit=1`,
      { signal: AbortSignal.timeout(3500) }
    );
    if (resp.ok) {
      const json = await resp.json();
      const coords = json?.features?.[0]?.geometry?.coordinates;
      if (Array.isArray(coords) && coords.length >= 2) {
        const lon = Number(coords[0]);
        const lat = Number(coords[1]);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          latitude = lat;
          longitude = lon;
        }
      }
    }
  } catch {
    // Label-only manual location still works cleanly with Google Search grounding
  }

  const loc: UserLocation = {
    label,
    streetLabel: label,
    shortLabel: label.length > 8 ? label.slice(-6) : label,
    latitude,
    longitude,
    source: 'manual',
    updatedAt: Date.now(),
  };
  saveUserLocation(loc);
  return loc;
};
