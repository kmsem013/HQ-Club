export type MobileReaderPrefs = {
  autoLandscapeWidth: boolean;
  resetZoomOnPageTurn: boolean;
  longPressLoupe: boolean;
  loupeZoom: number;
};

const STORAGE_KEY = "hq:reader-mobile-prefs";

export const DEFAULT_MOBILE_PREFS: MobileReaderPrefs = {
  autoLandscapeWidth: true,
  resetZoomOnPageTurn: true,
  longPressLoupe: true,
  loupeZoom: 2.8,
};

export const LOUPE_LEVELS = [2.2, 2.8, 3.6] as const;

export function loadMobilePrefs(): MobileReaderPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_MOBILE_PREFS;
    const parsed = JSON.parse(raw) as Partial<MobileReaderPrefs>;
    const loupeZoom =
      typeof parsed.loupeZoom === "number" && parsed.loupeZoom >= 1.8 && parsed.loupeZoom <= 4.5
        ? parsed.loupeZoom
        : DEFAULT_MOBILE_PREFS.loupeZoom;
    return {
      autoLandscapeWidth:
        typeof parsed.autoLandscapeWidth === "boolean"
          ? parsed.autoLandscapeWidth
          : DEFAULT_MOBILE_PREFS.autoLandscapeWidth,
      resetZoomOnPageTurn:
        typeof parsed.resetZoomOnPageTurn === "boolean"
          ? parsed.resetZoomOnPageTurn
          : DEFAULT_MOBILE_PREFS.resetZoomOnPageTurn,
      longPressLoupe:
        typeof parsed.longPressLoupe === "boolean"
          ? parsed.longPressLoupe
          : DEFAULT_MOBILE_PREFS.longPressLoupe,
      loupeZoom,
    };
  } catch {
    return DEFAULT_MOBILE_PREFS;
  }
}

export function saveMobilePrefs(prefs: MobileReaderPrefs): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota/storage errors in restricted contexts
  }
}
