import { X } from "lucide-react";
import { LOUPE_LEVELS } from "./mobilePrefs";
import { computeLoupe, type Point, type Rect, type Size } from "./viewport";

export type LoupeTarget = {
  src: string;
  rect: Rect;
  pointer: Point;
};

export function findPageImageAtPoint(container: HTMLElement | null, x: number, y: number): LoupeTarget | null {
  if (!container) return null;
  const imgs = Array.from(container.querySelectorAll<HTMLImageElement>("img"));
  let best: { img: HTMLImageElement; rect: DOMRect; dist: number } | null = null;
  for (const img of imgs) {
    const src = img.currentSrc || img.src;
    if (!src) continue;
    const rect = img.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) continue;
    const dx = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
    const dy = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) {
      return {
        src,
        rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        pointer: { x, y },
      };
    }
    if (dist <= 64 && (!best || dist < best.dist)) {
      best = { img, rect, dist };
    }
  }
  if (!best) return null;
  return {
    src: best.img.currentSrc || best.img.src,
    rect: {
      left: best.rect.left,
      top: best.rect.top,
      width: best.rect.width,
      height: best.rect.height,
    },
    pointer: { x, y },
  };
}

export function formatZoom(z: number) {
  return z.toFixed(1).replace(".", ",") + "×";
}

export function LoupeOverlay({
  target,
  viewport,
  zoom,
}: {
  target: LoupeTarget;
  viewport: Size;
  zoom: number;
}) {
  const geo = computeLoupe(target.pointer, target.rect, viewport, zoom);
  return (
    <div className="loupe-layer" aria-hidden="true">
      <div
        className="loupe-dot"
        style={{ transform: `translate3d(${geo.dotX}px, ${geo.dotY}px, 0)` }}
      />
      <div
        className={"loupe-lens" + (geo.placedBelow ? " below" : "")}
        style={{
          width: geo.lensW,
          height: geo.lensH,
          transform: `translate3d(${geo.lensLeft}px, ${geo.lensTop}px, 0)`,
        }}
      >
        <img
          src={target.src}
          alt=""
          draggable={false}
          style={{
            width: geo.imgW,
            height: geo.imgH,
            transform: `translate3d(${geo.imgX}px, ${geo.imgY}px, 0)`,
          }}
        />
        <span className="loupe-badge">{formatZoom(zoom)}</span>
      </div>
    </div>
  );
}

export function LoupeControls({
  zoom,
  onZoom,
  onClose,
}: {
  zoom: number;
  onZoom: (z: number) => void;
  onClose: () => void;
}) {
  return (
    <div className="loupe-bar" role="toolbar" aria-label="Controles da lupa">
      <span className="loupe-hint">Arraste sobre os balões</span>
      <div className="loupe-levels">
        {LOUPE_LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            aria-pressed={Math.abs(zoom - level) < 0.05}
            onClick={() => onZoom(level)}
          >
            {formatZoom(level)}
          </button>
        ))}
      </div>
      <button type="button" aria-label="Fechar lupa" onClick={onClose}>
        <X />
      </button>
    </div>
  );
}
