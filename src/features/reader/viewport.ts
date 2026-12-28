export type Camera = {
  z: number;
  x: number;
  y: number;
};

export type Point = {
  x: number;
  y: number;
};

export type Size = {
  w: number;
  h: number;
};

export type Rect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 4;

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function roundZoom(z: number) {
  return clamp(Number(z.toFixed(2)), MIN_ZOOM, MAX_ZOOM);
}

/**
 * Maximum horizontal and vertical pan offsets from center when content (cw × ch)
 * is scaled by `z` inside a viewport (vw × vh).
 */
export function panLimits(viewport: Size, content: Size, z: number): Point {
  const sw = content.w * z;
  const sh = content.h * z;
  return {
    x: Math.max(0, (sw - viewport.w) / 2),
    y: Math.max(0, (sh - viewport.h) / 2),
  };
}

export function clampCamera(cam: Camera, viewport: Size, content: Size): Camera {
  const z = clamp(cam.z, MIN_ZOOM, MAX_ZOOM);
  const lim = panLimits(viewport, content, z);
  return {
    z,
    x: clamp(cam.x, -lim.x, lim.x),
    y: clamp(cam.y, -lim.y, lim.y),
  };
}

/**
 * Initial camera when opening a page: aligns top of content to top of viewport
 * if the page is taller than the screen (e.g. fit="width" in landscape),
 * and left/right edge if wider than the screen.
 */
export function initialCamera(
  viewport: Size,
  content: Size,
  z = 1,
  rtl = false,
): Camera {
  const safeZ = clamp(z, MIN_ZOOM, MAX_ZOOM);
  const lim = panLimits(viewport, content, safeZ);
  return {
    z: safeZ,
    x: lim.x > 0 ? (rtl ? -lim.x : lim.x) : 0,
    y: lim.y > 0 ? lim.y : 0,
  };
}

/**
 * Keeps the content point under `fromScreen` locked to `toScreen` while scaling
 * from `start.z` to `nextZ`. Used for pinch-to-zoom + simultaneous two-finger pan.
 */
export function zoomAroundPoint(
  start: Camera,
  fromScreen: Point,
  toScreen: Point,
  nextZ: number,
  viewport: Size,
  content: Size,
  applyClamp = true,
): Camera {
  const z = clamp(nextZ, MIN_ZOOM, MAX_ZOOM);
  const cx = viewport.w / 2;
  const cy = viewport.h / 2;
  const ux = (fromScreen.x - cx - start.x) / start.z;
  const uy = (fromScreen.y - cy - start.y) / start.z;
  const next: Camera = {
    z,
    x: toScreen.x - cx - ux * z,
    y: toScreen.y - cy - uy * z,
  };
  return applyClamp ? clampCamera(next, viewport, content) : next;
}

/**
 * Cycles double-tap zoom levels tailored to mobile comic speech bubbles.
 * On narrow screens, 2.4x and 3.4x make dense lettering clearly legible.
 */
export function nextDoubleTapZoom(currentZ: number, viewportWidth: number): number {
  const compact = viewportWidth < 760;
  const step1 = compact ? 2.4 : 2;
  const step2 = compact ? 3.4 : 3;
  if (currentZ < 1.15) return step1;
  if (currentZ < step2 - 0.35) return step2;
  return 1;
}

/**
 * Computes the target camera for a double-tap at `tapPoint`.
 * When zooming in, gently brings the tapped balloon toward the center of the viewport
 * (within page bounds) so the reader can read comfortably without edges blocking it.
 * When resetting to 1x, returns to the page's natural alignment.
 */
export function doubleTapCamera(
  current: Camera,
  tapPoint: Point,
  viewport: Size,
  content: Size,
  rtl = false,
): Camera {
  const targetZ = nextDoubleTapZoom(current.z, viewport.w);
  if (targetZ <= 1.01) {
    return initialCamera(viewport, content, 1, rtl);
  }
  const center: Point = { x: viewport.w / 2, y: viewport.h / 2 };
  return zoomAroundPoint(current, tapPoint, center, targetZ, viewport, content, true);
}

/**
 * Focal scroll calculation for vertical continuous scrolling mode.
 */
export function verticalZoomScroll(
  scrollLeft: number,
  scrollTop: number,
  focal: Point,
  fromZ: number,
  toZ: number,
): Point {
  const ratio = toZ / fromZ;
  return {
    x: Math.max(0, (scrollLeft + focal.x) * ratio - focal.x),
    y: Math.max(0, (scrollTop + focal.y) * ratio - focal.y),
  };
}

/**
 * Soft rubber-band resistance when dragging past page boundaries (for edge-swipe feedback).
 */
export function rubberBand(overscroll: number, maxStretch = 96): number {
  if (overscroll === 0) return 0;
  const sign = Math.sign(overscroll);
  const abs = Math.abs(overscroll);
  return sign * ((maxStretch * abs) / (abs + maxStretch * 1.4));
}

/**
 * Determines effective fit mode on compact landscape devices (phones rotated horizontally):
 * fitting by width turns a narrow phone landscape screen into a comfortable wide strip.
 */
export function effectiveFitMode(
  prefFit: string,
  viewport: Size,
  autoLandscapeWidth: boolean,
): "width" | "height" | "original" {
  const fit = prefFit === "width" || prefFit === "original" ? prefFit : "height";
  const isCompactLandscape =
    autoLandscapeWidth && viewport.w > viewport.h && viewport.h <= 560 && viewport.w <= 1024;
  if (isCompactLandscape && fit === "height") return "width";
  return fit;
}

/**
 * Computes floating loupe geometry so the magnified lens stays fully inside the viewport
 * and offset above the user's thumb (flipping below when near the top edge).
 */
export function computeLoupe(
  pointer: Point,
  imageRect: Rect,
  viewport: Size,
  loupeZoom: number,
): {
  lensLeft: number;
  lensTop: number;
  lensW: number;
  lensH: number;
  imgW: number;
  imgH: number;
  imgX: number;
  imgY: number;
  dotX: number;
  dotY: number;
  placedBelow: boolean;
} {
  const lensW = Math.round(clamp(viewport.w * 0.84, 210, 320));
  const lensH = Math.round(clamp(viewport.h * 0.24, 136, 196));
  const margin = 12;
  const thumbGap = 54;

  const u = clamp((pointer.x - imageRect.left) / Math.max(1, imageRect.width), 0, 1);
  const v = clamp((pointer.y - imageRect.top) / Math.max(1, imageRect.height), 0, 1);

  const aboveTop = pointer.y - lensH - thumbGap;
  const placedBelow = aboveTop < margin;
  const lensTop = placedBelow
    ? clamp(pointer.y + thumbGap, margin, Math.max(margin, viewport.h - lensH - margin))
    : aboveTop;
  const lensLeft = clamp(pointer.x - lensW / 2, margin, Math.max(margin, viewport.w - lensW - margin));

  const minScaledWidth = Math.min(viewport.w, viewport.h) * loupeZoom;
  const imgW = Math.max(imageRect.width * loupeZoom, minScaledWidth);
  const ratio = imageRect.height / Math.max(1, imageRect.width);
  const imgH = imgW * ratio;

  const imgX = lensW / 2 - u * imgW;
  const imgY = lensH / 2 - v * imgH;

  return {
    lensLeft,
    lensTop,
    lensW,
    lensH,
    imgW,
    imgH,
    imgX,
    imgY,
    dotX: imageRect.left + u * imageRect.width,
    dotY: imageRect.top + v * imageRect.height,
    placedBelow,
  };
}
