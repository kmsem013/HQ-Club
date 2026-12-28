import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Bookmark,
  Settings,
  Grid2x2,
  Notebook,
  MessageCircle,
  Minus,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useClub, db, save, notify, cache, type Club } from "../../lib/db";
import { protect, title, type Book } from "../../lib/domain";
import { record } from "../../lib/progress";
import { Composer, Discussion, Notes } from "../Social";
import { Rate } from "../../components/Common";
import { Preferences } from "../Profile";
import { ReaderAdapter, StorageProvider } from "./adapter";
import {
  findPageImageAtPoint,
  formatZoom,
  LoupeControls,
  LoupeOverlay,
  type LoupeTarget,
} from "./Loupe";
import {
  loadMobilePrefs,
  LOUPE_LEVELS,
  saveMobilePrefs,
  type MobileReaderPrefs,
} from "./mobilePrefs";
import {
  clamp,
  clampCamera,
  doubleTapCamera,
  effectiveFitMode,
  initialCamera,
  MAX_ZOOM,
  MIN_ZOOM,
  panLimits,
  roundZoom,
  rubberBand,
  verticalZoomScroll,
  zoomAroundPoint,
  type Camera,
  type Point,
  type Size,
} from "./viewport";

const EDGE_SWIPE_THRESHOLD = 72;
const LONG_PRESS_MS = 320;
const DOUBLE_TAP_MS = 260;
const DOUBLE_TAP_DIST = 44;

type PageSize = { w: number; h: number };

export function Reader() {
  const { id } = useParams(),
    c = useClub(),
    b = c.books.find((x) => x.id === id);
  const [load, set] = useState(0),
    [pct, update] = useState(0),
    [pages, show] = useState<Blob[]>([]),
    [error, fail] = useState("");
  const ref = useRef<ReaderAdapter | null>(null);
  useEffect(() => {
    if (!b?.availability) return;
    const a = new ReaderAdapter(new StorageProvider(c.id));
    ref.current = a;
    fail("");
    show([]);
    update(0);
    a.open(b, update)
      .then(show)
      .catch(() => {
        if (ref.current === a) fail("Falha ao abrir a edição. Verifique o arquivo e a conexão.");
      });
    return () => {
      ref.current = null;
      a.close();
    };
  }, [c.id, b?.checksum, b?.availability, load]);
  if (!b?.availability)
    return (
      <p>
        Arquivo indisponível. <Link to="/library">Biblioteca</Link>
      </p>
    );
  if (!pages.length)
    return (
      <section>
        <h2>{title(b)}</h2>
        {error ? (
          <>
            <p>{error}</p>
            <button type="button" onClick={() => set(load + 1)}>
              Tentar novamente
            </button>
          </>
        ) : (
          <progress max={100} value={pct} />
        )}{" "}
        <Link to={"/comic/" + id}>Cancelar</Link>
      </section>
    );
  return <Viewer key={b.id} b={b} pages={pages} adapter={ref.current!} />;
}

function Page({
  blob,
  n,
  onSize,
}: {
  blob: Blob;
  n: number;
  onSize?: (n: number, size: PageSize) => void;
}) {
  const [url, set] = useState("");
  useLayoutEffect(() => {
    const u = URL.createObjectURL(blob);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url ? (
    <img
      draggable={false}
      src={url}
      alt={"Página " + n}
      onLoad={(e) =>
        onSize?.(n, {
          w: e.currentTarget.naturalWidth,
          h: e.currentTarget.naturalHeight,
        })
      }
      onError={() => notify("Imagem inválida")}
    />
  ) : null;
}

function Viewer({ b, pages, adapter }: { b: Book; pages: Blob[]; adapter: ReaderAdapter }) {
  const c = useClub(),
    p = c.progress(b),
    [params] = useSearchParams(),
    total = pages.length;
  const start = Number(params.get("page")) || p?.current_page || 1;
  const [page, set] = useState(Math.min(total, Math.max(1, Math.round(start))));
  const [mobilePrefs, setMobilePrefs] = useState<MobileReaderPrefs>(() => loadMobilePrefs());
  const [cam, setCam] = useState<Camera>(() => ({ z: roundZoom(c.pref.zoom || 1), x: 0, y: 0 }));
  const [animateCam, setAnimateCam] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [edgeHint, setEdgeHint] = useState<{ dir: -1 | 1; ready: boolean } | null>(null);
  const [loupe, setLoupe] = useState<LoupeTarget | null>(null);
  const [loupeLocked, setLoupeLocked] = useState(false);
  const [panel, open] = useState(""),
    [controls, toggle] = useState(true),
    [sizes, setSizes] = useState<Record<number, PageSize>>({});

  const area = useRef<HTMLDivElement>(null),
    spreadRef = useRef<HTMLDivElement>(null),
    zoomPillRef = useRef<HTMLButtonElement>(null),
    target = useRef<number | null>(page),
    revision = useRef(p?.revision ?? 0),
    dirty = useRef(false);

  const camRef = useRef<Camera>(cam);
  const userPannedRef = useRef(false);
  const momentumRaf = useRef<number | null>(null);
  const pendingVerticalScroll = useRef<Point | null>(null);

  const [{ width, height }, resize] = useState({ width: innerWidth, height: innerHeight });
  const viewport: Size = { w: width, h: height };
  const vertical = c.pref.mode === "vertical",
    rtl = c.pref.direction === "rtl";
  const double = c.pref.mode === "double" && width >= 760 && width >= height && height >= 540;
  const [offset, shift] = useState(false);
  const firstPair = offset ? 3 : 2;
  const ratioOf = (n: number) => (sizes[n] ? sizes[n].w / sizes[n].h : 0.65);
  const pair =
    double && page >= firstPair && page < total && ratioOf(page) <= 1 && ratioOf(page + 1) <= 1;
  const end = pair ? page + 1 : page;
  const next = c.books.find((x) => x.reading_order > b.reading_order && x.availability);
  const mode = effectiveFitMode(c.pref.fit, viewport, mobilePrefs.autoLandscapeWidth);

  const pageBox = (n: number): Size => {
    const r = ratioOf(n);
    if (mode === "width") {
      const w = width / (pair ? 2 : 1);
      return { w, h: w / r };
    }
    if (mode === "height") {
      const w = Math.min(width / (pair ? 2 : 1), height * r);
      return { w, h: w / r };
    }
    const natural = sizes[n];
    if (natural) return natural;
    return { w: Math.round(height * r), h: height };
  };

  const contentSize: Size = (() => {
    const a = pageBox(page);
    if (!pair) return a;
    const second = pageBox(page + 1);
    return { w: a.w + second.w, h: Math.max(a.h, second.h) };
  })();

  const updateMobilePrefs = (patch: Partial<MobileReaderPrefs>) => {
    setMobilePrefs((prev) => {
      const updated = { ...prev, ...patch };
      saveMobilePrefs(updated);
      return updated;
    });
  };

  const stopMomentum = useCallback(() => {
    if (momentumRaf.current !== null) {
      cancelAnimationFrame(momentumRaf.current);
      momentumRaf.current = null;
    }
  }, []);

  const applyLiveTransform = useCallback((nextCam: Camera, stretchX = 0) => {
    camRef.current = nextCam;
    if (spreadRef.current) {
      spreadRef.current.style.transform = `translate3d(${nextCam.x + stretchX}px, ${nextCam.y}px, 0) scale(${nextCam.z})`;
    }
    if (zoomPillRef.current) {
      zoomPillRef.current.dataset.live = formatZoom(nextCam.z);
    }
  }, []);

  const commitCamera = useCallback(
    (nextCam: Camera, animated = false) => {
      stopMomentum();
      const clamped = clampCamera(nextCam, viewport, contentSize);
      camRef.current = clamped;
      setAnimateCam(animated);
      setCam(clamped);
    },
    [stopMomentum, viewport.w, viewport.h, contentSize.w, contentSize.h],
  );

  // Sync camera transform when React cam state changes
  useLayoutEffect(() => {
    if (vertical) return;
    camRef.current = cam;
    if (spreadRef.current) {
      spreadRef.current.style.transform = `translate3d(${cam.x}px, ${cam.y}px, 0) scale(${cam.z})`;
    }
  }, [cam, vertical]);

  // Apply focal scroll adjustment in vertical mode after zoom re-layout
  useLayoutEffect(() => {
    if (!vertical || !pendingVerticalScroll.current || !area.current) return;
    const pt = pendingVerticalScroll.current;
    pendingVerticalScroll.current = null;
    area.current.scrollTo(pt.x, pt.y);
  }, [cam.z, vertical]);

  // Keep camera aligned / clamped on page change, viewport resize, fit change, or natural image sizing
  const prevPageRef = useRef(page);
  const prevModeRef = useRef(mode);
  useLayoutEffect(() => {
    stopMomentum();
    const pageChanged = prevPageRef.current !== page;
    const modeChanged = prevModeRef.current !== mode;
    prevPageRef.current = page;
    prevModeRef.current = mode;

    if (vertical) {
      if (pageChanged) {
        setLoupe(null);
      }
      return;
    }

    if (pageChanged) {
      userPannedRef.current = false;
      setLoupe(null);
      setEdgeHint(null);
      const nextZ = mobilePrefs.resetZoomOnPageTurn ? 1 : camRef.current.z;
      const aligned = initialCamera(viewport, contentSize, nextZ, rtl);
      camRef.current = aligned;
      setAnimateCam(false);
      setCam(aligned);
      return;
    }

    if (modeChanged || !userPannedRef.current) {
      const aligned = initialCamera(viewport, contentSize, camRef.current.z, rtl);
      if (aligned.x !== camRef.current.x || aligned.y !== camRef.current.y || aligned.z !== camRef.current.z) {
        camRef.current = aligned;
        setAnimateCam(false);
        setCam(aligned);
      }
    } else {
      const clamped = clampCamera(camRef.current, viewport, contentSize);
      if (clamped.x !== camRef.current.x || clamped.y !== camRef.current.y || clamped.z !== camRef.current.z) {
        camRef.current = clamped;
        setAnimateCam(false);
        setCam(clamped);
      }
    }
  }, [
    page,
    end,
    mode,
    vertical,
    rtl,
    viewport.w,
    viewport.h,
    contentSize.w,
    contentSize.h,
    mobilePrefs.resetZoomOnPageTurn,
    stopMomentum,
  ]);

  useLayoutEffect(() => {
    const unsubscribe = adapter.observe(set);
    adapter.navigate(start);
    return unsubscribe;
  }, [adapter]);

  const flush = () => {
    if (!dirty.current) return;
    dirty.current = false;
    void record(c.id, {
      book: b.id,
      position_in_book: page,
      expected: revision.current,
      action: "save",
    });
  };
  const latest = useRef(flush);
  latest.current = flush;
  useEffect(() => {
    dirty.current = true;
    const timer = setTimeout(() => latest.current(), 750);
    return () => clearTimeout(timer);
  }, [page]);
  useEffect(() => {
    if (p?.current_page === page) revision.current = p.revision;
    const updated = (ev: Event) => {
      const row = (ev as CustomEvent).detail;
      if (row.comic_id === b.id && row.user_id === c.id) revision.current = row.revision;
    };
    const conflict = (ev: Event) => {
      if ((ev as CustomEvent).detail === b.id) {
        const remote = cache.getQueryData<Club>(["club", c.id])?.progress(b);
        revision.current = remote?.revision ?? 0;
        dirty.current = false;
        if (remote) {
          target.current = remote.current_page;
          set(remote.current_page);
        }
      }
    };
    window.addEventListener("hq-progress", updated);
    window.addEventListener("conflict", conflict);
    return () => {
      window.removeEventListener("conflict", conflict);
      window.removeEventListener("hq-progress", updated);
    };
  }, [p, page]);
  useEffect(() => {
    const hide = () => latest.current(),
      size = () => resize({ width: innerWidth, height: innerHeight });
    window.addEventListener("resize", size);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("resize", size);
      document.removeEventListener("visibilitychange", hide);
      stopMomentum();
      hide();
    };
  }, [stopMomentum]);
  useEffect(() => {
    let lock: WakeLockSentinel | undefined,
      active = true;
    async function wake() {
      if (c.pref.keep_awake && navigator.wakeLock && !document.hidden) {
        try {
          lock = await navigator.wakeLock.request("screen");
          if (!active) await lock.release();
        } catch {
          notify("Tela ligada indisponível");
        }
      }
    }
    void wake();
    document.addEventListener("visibilitychange", wake);
    return () => {
      active = false;
      void lock?.release();
      document.removeEventListener("visibilitychange", wake);
    };
  }, [c.pref.keep_awake]);

  function go(n: number) {
    const dest = Math.max(1, Math.min(total, n));
    target.current = dest;
    adapter.navigate(dest);
    open("");
    if (vertical) {
      area.current?.querySelector('[data-page="' + dest + '"]')?.scrollIntoView({ block: "start" });
    }
  }

  function move(forward: boolean) {
    if (forward && end === total) {
      open("finish");
      toggle(true);
      return;
    }
    if (!forward && page === 1) return;
    go(
      forward
        ? end + 1
        : page -
            (double && page >= firstPair + 2 && ratioOf(page - 1) <= 1 && ratioOf(page - 2) <= 1
              ? 2
              : 1),
    );
  }

  function setZoomLevel(z: number, focal?: Point, animated = true) {
    const value = roundZoom(z);
    if (vertical) {
      const a = area.current;
      if (a && camRef.current.z !== value) {
        const pt = focal ?? { x: viewport.w / 2, y: viewport.h / 2 };
        pendingVerticalScroll.current = verticalZoomScroll(
          a.scrollLeft,
          a.scrollTop,
          pt,
          camRef.current.z,
          value,
        );
      }
      camRef.current = { ...camRef.current, z: value };
      setCam(camRef.current);
      return;
    }
    if (Math.abs(value - 1) <= 0.01) {
      userPannedRef.current = false;
      commitCamera(initialCamera(viewport, contentSize, 1, rtl), animated);
      return;
    }
    userPannedRef.current = true;
    const anchor = focal ?? { x: viewport.w / 2, y: viewport.h / 2 };
    const nextCam = zoomAroundPoint(camRef.current, anchor, anchor, value, viewport, contentSize, true);
    commitCamera(nextCam, animated);
  }

  function resetZoom() {
    setZoomLevel(1, undefined, true);
  }

  function handleDoubleTap(pt: Point) {
    if (vertical) {
      const nextZ = camRef.current.z < 1.15 ? (viewport.w < 760 ? 2.2 : 1.8) : 1;
      setZoomLevel(nextZ, pt, false);
      return;
    }
    const nextCam = doubleTapCamera(camRef.current, pt, viewport, contentSize, rtl);
    userPannedRef.current = nextCam.z > 1.02;
    commitCamera(nextCam, true);
  }

  function toggleLoupeLocked() {
    if (loupeLocked) {
      setLoupeLocked(false);
      setLoupe(null);
      return;
    }
    open("");
    setLoupeLocked(true);
    const hit = findPageImageAtPoint(spreadRef.current, viewport.w / 2, viewport.h / 2);
    if (hit) setLoupe(hit);
  }

  function bookmark() {
    if (mark) void save(db.from("bookmarks").delete().eq("id", mark.id));
    else {
      const label = prompt("Nome do marcador", "Página " + page);
      if (label !== null)
        void save(db.from("bookmarks").insert({ comic_id: b.id, page, label: label.slice(0, 120) }));
    }
  }

  function fullscreen() {
    if (!document.fullscreenEnabled) return;
    void (
      document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
    ).catch(() => notify("Tela cheia indisponível"));
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (loupeLocked || loupe) {
          setLoupeLocked(false);
          setLoupe(null);
          return;
        }
        open("");
        return;
      }
      if (
        panel ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        (e.target as HTMLElement).closest("textarea,input,select,[contenteditable],a")
      )
        return;
      if (e.key === " " && !(e.target as HTMLElement).closest("button:not(.stage)")) {
        e.preventDefault();
        move(!e.shiftKey);
        return;
      }
      if (e.key === "Home" || e.key === "End") {
        e.preventDefault();
        go(e.key === "Home" ? 1 : total);
        return;
      }
      if (!e.repeat && e.key.toLowerCase() === "b") bookmark();
      if (!e.repeat && e.key.toLowerCase() === "f") fullscreen();
      if (!e.repeat && e.key.toLowerCase() === "l") toggleLoupeLocked();
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        move((e.key === "ArrowRight") !== rtl);
      }
      if (e.key === "h") toggle(!controls);
      if (e.key === "+" || e.key === "=" || e.key === "-") {
        setZoomLevel(camRef.current.z + (e.key === "-" ? -0.35 : 0.35));
      }
      if (e.key === "0") resetZoom();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  useLayoutEffect(() => {
    if (vertical && target.current !== null) {
      area.current
        ?.querySelector('[data-page="' + target.current + '"]')
        ?.scrollIntoView({ block: "start" });
      target.current = null;
    }
  }, [vertical, page]);

  useEffect(() => {
    if (!vertical) return;
    const a = area.current!;
    const scroll = () => {
      const items = Array.from(a.querySelectorAll<HTMLElement>("[data-page]"));
      const n = items.find((x) => x.offsetTop + x.offsetHeight > a.scrollTop + a.clientHeight * 0.35);
      if (n) adapter.navigate(Number(n.dataset.page));
    };
    a.addEventListener("scroll", scroll, { passive: true });
    return () => a.removeEventListener("scroll", scroll);
  }, [vertical, adapter]);

  // Gesture state refs (zero React re-renders during drag/pinch)
  const tapTimer = useRef<number | undefined>(undefined);
  const longPressTimer = useRef<number | undefined>(undefined);
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const gesture = useRef({
    mode: "idle" as "idle" | "pan" | "pinch" | "loupe",
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    startCam: { z: 1, x: 0, y: 0 } as Camera,
    startDist: 0,
    startMid: { x: 0, y: 0 } as Point,
    edgeStart: 0 as -1 | 0 | 1,
    edgeOverscroll: 0,
    samples: [] as { x: number; y: number; t: number }[],
    ignoreClickUntil: 0,
    mouseDown: false,
    mouseMoved: false,
  });

  const clearTimers = useCallback(() => {
    if (tapTimer.current !== undefined) {
      clearTimeout(tapTimer.current);
      tapTimer.current = undefined;
    }
    if (longPressTimer.current !== undefined) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = undefined;
    }
  }, []);

  useEffect(() => clearTimers, [page, panel, clearTimers]);

  // Latest values ref for native non-passive listeners (iOS Safari gesture + wheel)
  const liveRef = useRef({
    vertical,
    viewport,
    contentSize,
    rtl,
    loupeLocked,
    panel,
    setZoomLevel,
    commitCamera,
    applyLiveTransform,
  });
  liveRef.current = {
    vertical,
    viewport,
    contentSize,
    rtl,
    loupeLocked,
    panel,
    setZoomLevel,
    commitCamera,
    applyLiveTransform,
  };

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const preventGesture = (e: Event) => {
      e.preventDefault();
    };
    const preventTouchScroll = (e: TouchEvent) => {
      const g = gesture.current;
      if (!liveRef.current.vertical || g.mode === "pinch" || g.mode === "loupe" || liveRef.current.loupeLocked) {
        e.preventDefault();
      }
    };
    const onWheel = (e: WheelEvent) => {
      if (liveRef.current.panel) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = Math.exp(-e.deltaY * 0.004);
        liveRef.current.setZoomLevel(
          camRef.current.z * factor,
          { x: e.clientX, y: e.clientY },
          false,
        );
        return;
      }
      if (!liveRef.current.vertical) {
        const lim = panLimits(
          liveRef.current.viewport,
          liveRef.current.contentSize,
          camRef.current.z,
        );
        if (lim.y > 0 || lim.x > 0) {
          e.preventDefault();
          userPannedRef.current = true;
          liveRef.current.commitCamera(
            {
              z: camRef.current.z,
              x: camRef.current.x - e.deltaX,
              y: camRef.current.y - e.deltaY,
            },
            false,
          );
        }
      }
    };
    el.addEventListener("gesturestart", preventGesture, { passive: false });
    el.addEventListener("gesturechange", preventGesture, { passive: false });
    el.addEventListener("touchmove", preventTouchScroll, { passive: false });
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("gesturestart", preventGesture);
      el.removeEventListener("gesturechange", preventGesture);
      el.removeEventListener("touchmove", preventTouchScroll);
      el.removeEventListener("wheel", onWheel);
    };
  }, []);

  function startMomentum(vx: number, vy: number) {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const speed = Math.hypot(vx, vy);
    if (speed < 0.16) return;
    stopMomentum();
    let curVx = vx;
    let curVy = vy;
    let lastTime = performance.now();
    const step = (now: number) => {
      const dt = Math.min(32, Math.max(4, now - lastTime));
      lastTime = now;
      const decay = 0.92 ** (dt / 16);
      curVx *= decay;
      curVy *= decay;
      const prev = camRef.current;
      const next = clampCamera(
        { z: prev.z, x: prev.x + curVx * dt, y: prev.y + curVy * dt },
        viewport,
        contentSize,
      );
      const movedX = Math.abs(next.x - prev.x);
      const movedY = Math.abs(next.y - prev.y);
      applyLiveTransform(next);
      if (movedX < 0.05) curVx = 0;
      if (movedY < 0.05) curVy = 0;
      if (Math.hypot(curVx, curVy) > 0.03 && (movedX > 0.05 || movedY > 0.05)) {
        momentumRaf.current = requestAnimationFrame(step);
      } else {
        momentumRaf.current = null;
        setAnimateCam(false);
        setCam(camRef.current);
      }
    };
    momentumRaf.current = requestAnimationFrame(step);
  }

  function handleTapAction(x: number, y: number) {
    if (panel) {
      open("");
      return;
    }
    const now = Date.now();
    const prev = lastTap.current;
    if (prev && now - prev.time <= DOUBLE_TAP_MS && Math.hypot(x - prev.x, y - prev.y) <= DOUBLE_TAP_DIST) {
      clearTimers();
      lastTap.current = null;
      handleDoubleTap({ x, y });
      return;
    }
    lastTap.current = { time: now, x, y };
    clearTimers();
    const ratioX = x / Math.max(1, width);
    tapTimer.current = window.setTimeout(() => {
      tapTimer.current = undefined;
      lastTap.current = null;
      if (camRef.current.z <= 1.05 && (ratioX < 0.25 || ratioX > 0.75)) {
        move((ratioX > 0.75) !== rtl);
      } else {
        toggle((v) => !v);
      }
    }, DOUBLE_TAP_MS);
  }

  function updateLoupeAt(x: number, y: number) {
    const hit = findPageImageAtPoint(spreadRef.current, x, y);
    if (hit) setLoupe(hit);
  }

  const mark = c.bookmarks.find((m) => m.comic_id === b.id && m.page === page);
  const visibleComments = c.comments.filter(
    (x) =>
      x.comic_id === b.id &&
      !x.deleted &&
      !protect(c.done(b), x.is_spoiler, c.pref.spoiler_protection),
  );
  const ids = new Set(visibleComments.map((x) => x.id));
  const threads = new Set(
    visibleComments.filter((x) => !x.parent_id || ids.has(x.parent_id)).map((x) => x.id),
  );
  const count = c.comment_reactions.filter(
    (r) => r.user_id !== c.id && threads.has(r.comment_id),
  ).length;

  const verticalStyle = (n: number) => {
    const r = ratioOf(n);
    const w =
      mode === "width"
        ? width
        : mode === "height"
          ? Math.min(width, height * r)
          : 0;
    return {
      width: w ? w * cam.z : undefined,
      zoom: !w ? cam.z : 1,
      aspectRatio: String(r),
      flexShrink: 0,
    };
  };

  function sized(n: number, size: PageSize) {
    setSizes((old) =>
      old[n]?.w === size.w && old[n]?.h === size.h ? old : { ...old, [n]: size },
    );
  }

  const zoomed = Math.abs(cam.z - 1) > 0.04;
  const limNow = panLimits(viewport, contentSize, cam.z);
  const canPanMouse = !vertical && (limNow.x > 1 || limNow.y > 1);

  return (
    <div className="reader">
      <div
        role="application"
        className={
          "stage" +
          (vertical ? " vertical" : " paginated") +
          (canPanMouse ? " pannable" : "") +
          (dragging ? " dragging" : "") +
          (loupeLocked ? " loupe-mode" : "")
        }
        ref={area}
        aria-label="Páginas"
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === "Enter" && e.target === area.current) {
            e.preventDefault();
            toggle((v) => !v);
          }
        }}
        onMouseDown={(e) => {
          if (e.button !== 0 || panel) return;
          if (loupeLocked) {
            gesture.current.mouseDown = true;
            updateLoupeAt(e.clientX, e.clientY);
            return;
          }
          if (!canPanMouse) return;
          stopMomentum();
          const g = gesture.current;
          g.mouseDown = true;
          g.mouseMoved = false;
          g.startX = e.clientX;
          g.startY = e.clientY;
          g.startCam = { ...camRef.current };
          setAnimateCam(false);
          setDragging(true);
        }}
        onMouseMove={(e) => {
          const g = gesture.current;
          if (!g.mouseDown) return;
          if (loupeLocked) {
            updateLoupeAt(e.clientX, e.clientY);
            return;
          }
          const dx = e.clientX - g.startX;
          const dy = e.clientY - g.startY;
          if (Math.hypot(dx, dy) > 4) g.mouseMoved = true;
          if (g.mouseMoved) {
            userPannedRef.current = true;
            const next = clampCamera(
              { z: g.startCam.z, x: g.startCam.x + dx, y: g.startCam.y + dy },
              viewport,
              contentSize,
            );
            applyLiveTransform(next);
          }
        }}
        onMouseUp={() => {
          const g = gesture.current;
          if (!g.mouseDown) return;
          g.mouseDown = false;
          setDragging(false);
          if (g.mouseMoved) {
            g.ignoreClickUntil = Date.now() + 250;
            setCam({ ...camRef.current });
          }
        }}
        onMouseLeave={() => {
          const g = gesture.current;
          if (g.mouseDown) {
            g.mouseDown = false;
            setDragging(false);
            if (g.mouseMoved) setCam({ ...camRef.current });
          }
        }}
        onClick={(e) => {
          if (loupeLocked) {
            updateLoupeAt(e.clientX, e.clientY);
            return;
          }
          if (panel) {
            open("");
            return;
          }
          if (!e.detail) {
            toggle((v) => !v);
            return;
          }
          if (Date.now() < gesture.current.ignoreClickUntil) return;
          handleTapAction(e.clientX, e.clientY);
        }}
        onTouchStart={(e) => {
          if (panel) return;
          stopMomentum();
          const g = gesture.current;
          const touches = Array.from(e.touches);
          if (loupeLocked) {
            clearTimers();
            g.mode = "loupe";
            g.moved = true;
            updateLoupeAt(touches[0].clientX, touches[0].clientY);
            return;
          }
          if (touches.length >= 2) {
            clearTimers();
            setLoupe(null);
            setEdgeHint(null);
            setAnimateCam(false);
            const [a, d] = touches;
            g.mode = "pinch";
            g.moved = true;
            g.startDist = Math.max(10, Math.hypot(a.clientX - d.clientX, a.clientY - d.clientY));
            g.startMid = { x: (a.clientX + d.clientX) / 2, y: (a.clientY + d.clientY) / 2 };
            g.startCam = { ...camRef.current };
            return;
          }
          const a = touches[0];
          g.mode = "pan";
          g.startX = g.lastX = a.clientX;
          g.startY = g.lastY = a.clientY;
          g.moved = false;
          g.startCam = { ...camRef.current };
          g.edgeOverscroll = 0;
          g.samples = [{ x: a.clientX, y: a.clientY, t: performance.now() }];
          setAnimateCam(false);

          const lim = panLimits(viewport, contentSize, camRef.current.z);
          if (!vertical && lim.x > 1) {
            if (camRef.current.x >= lim.x - 10) g.edgeStart = 1;
            else if (camRef.current.x <= -lim.x + 10) g.edgeStart = -1;
            else g.edgeStart = 0;
          } else {
            g.edgeStart = 0;
          }

          if (mobilePrefs.longPressLoupe) {
            if (longPressTimer.current !== undefined) clearTimeout(longPressTimer.current);
            const px = a.clientX;
            const py = a.clientY;
            longPressTimer.current = window.setTimeout(() => {
              longPressTimer.current = undefined;
              if (g.mode === "pan" && !g.moved) {
                const hit = findPageImageAtPoint(spreadRef.current, px, py);
                if (hit) {
                  g.mode = "loupe";
                  g.moved = true;
                  lastTap.current = null;
                  setLoupe(hit);
                  if (typeof navigator.vibrate === "function") navigator.vibrate(12);
                }
              }
            }, LONG_PRESS_MS);
          }
        }}
        onTouchMove={(e) => {
          const g = gesture.current;
          const touches = Array.from(e.touches);
          if (g.mode === "loupe" || loupeLocked) {
            if (touches[0]) updateLoupeAt(touches[0].clientX, touches[0].clientY);
            return;
          }
          if (touches.length >= 2) {
            if (longPressTimer.current !== undefined) {
              clearTimeout(longPressTimer.current);
              longPressTimer.current = undefined;
            }
            const [a, d] = touches;
            const dist = Math.max(10, Math.hypot(a.clientX - d.clientX, a.clientY - d.clientY));
            const mid = { x: (a.clientX + d.clientX) / 2, y: (a.clientY + d.clientY) / 2 };
            if (g.mode !== "pinch") {
              g.mode = "pinch";
              g.moved = true;
              g.startDist = dist;
              g.startMid = mid;
              g.startCam = { ...camRef.current };
              return;
            }
            const nextZ = clamp((g.startCam.z * dist) / g.startDist, MIN_ZOOM, MAX_ZOOM);
            if (vertical) {
              setZoomLevel(nextZ, mid, false);
            } else {
              userPannedRef.current = nextZ > 1.02;
              const nextCam = zoomAroundPoint(
                g.startCam,
                g.startMid,
                mid,
                nextZ,
                viewport,
                contentSize,
                true,
              );
              applyLiveTransform(nextCam);
            }
            return;
          }
          if (g.mode !== "pan" || !touches[0]) return;
          const a = touches[0];
          const dx = a.clientX - g.startX;
          const dy = a.clientY - g.startY;
          if (!g.moved && Math.hypot(dx, dy) > 8) {
            g.moved = true;
            if (longPressTimer.current !== undefined) {
              clearTimeout(longPressTimer.current);
              longPressTimer.current = undefined;
            }
          }
          g.lastX = a.clientX;
          g.lastY = a.clientY;
          const now = performance.now();
          g.samples.push({ x: a.clientX, y: a.clientY, t: now });
          while (g.samples.length > 6 && now - g.samples[0].t > 90) g.samples.shift();

          if (vertical) return;

          const lim = panLimits(viewport, contentSize, g.startCam.z);
          const rawX = g.startCam.x + dx;
          const rawY = g.startCam.y + dy;

          // Edge-swipe pull when starting at a horizontal boundary while zoomed
          if (lim.x > 1 && g.edgeStart !== 0 && Math.abs(dx) > Math.abs(dy) * 1.3) {
            const overscroll =
              g.edgeStart === 1 && rawX > lim.x
                ? rawX - lim.x
                : g.edgeStart === -1 && rawX < -lim.x
                  ? rawX + lim.x
                  : 0;
            if (overscroll !== 0) {
              const dir: -1 | 1 = overscroll < 0 ? 1 : -1;
              const forward = (dir === 1) !== rtl;
              if (forward || page > 1) {
                g.edgeOverscroll = overscroll;
                const clamped = clampCamera(
                  { z: g.startCam.z, x: rawX, y: g.startCam.y },
                  viewport,
                  contentSize,
                );
                applyLiveTransform(clamped, rubberBand(overscroll));
                if (Math.abs(overscroll) > 22) {
                  setEdgeHint({ dir, ready: Math.abs(overscroll) >= EDGE_SWIPE_THRESHOLD });
                } else {
                  setEdgeHint(null);
                }
                return;
              }
            }
          }

          g.edgeOverscroll = 0;
          setEdgeHint(null);

          if (lim.x > 1 || lim.y > 1) {
            userPannedRef.current = true;
            const nextCam = clampCamera(
              { z: g.startCam.z, x: rawX, y: rawY },
              viewport,
              contentSize,
            );
            applyLiveTransform(nextCam);
          } else if (Math.abs(dx) > Math.abs(dy) * 1.2) {
            // Subtle elastic preview on single-page horizontal swipe at 1x
            const dir: -1 | 1 = dx < 0 ? 1 : -1;
            const forward = (dir === 1) !== rtl;
            if (forward || page > 1) {
              applyLiveTransform(g.startCam, rubberBand(dx, 48));
            }
          }
        }}
        onTouchEnd={(e) => {
          if (longPressTimer.current !== undefined) {
            clearTimeout(longPressTimer.current);
            longPressTimer.current = undefined;
          }
          const g = gesture.current;
          const remaining = Array.from(e.touches);

          if (loupeLocked) {
            g.ignoreClickUntil = Date.now() + 400;
            if (remaining.length === 0) g.mode = "idle";
            return;
          }

          if (g.mode === "loupe") {
            g.ignoreClickUntil = Date.now() + 450;
            if (remaining.length === 0) {
              g.mode = "idle";
              setLoupe(null);
            }
            return;
          }

          if (g.mode === "pinch") {
            g.ignoreClickUntil = Date.now() + 450;
            if (remaining.length === 1 && !vertical) {
              // Smooth handoff from 2-finger pinch to 1-finger pan without jump
              const a = remaining[0];
              g.mode = "pan";
              g.startX = g.lastX = a.clientX;
              g.startY = g.lastY = a.clientY;
              g.moved = true;
              g.startCam = { ...camRef.current };
              g.edgeStart = 0;
              g.edgeOverscroll = 0;
              g.samples = [{ x: a.clientX, y: a.clientY, t: performance.now() }];
              return;
            }
            if (remaining.length === 0) {
              g.mode = "idle";
              g.startDist = 0;
              if (!vertical) {
                const settled =
                  camRef.current.z > 0.92 && camRef.current.z < 1.06
                    ? initialCamera(viewport, contentSize, 1, rtl)
                    : clampCamera(
                        { ...camRef.current, z: roundZoom(camRef.current.z) },
                        viewport,
                        contentSize,
                      );
                userPannedRef.current = settled.z > 1.02;
                commitCamera(settled, true);
              } else {
                const z = roundZoom(camRef.current.z);
                setZoomLevel(z > 0.92 && z < 1.06 ? 1 : z, undefined, false);
              }
            }
            return;
          }

          if (g.mode !== "pan" || remaining.length > 0) return;
          g.mode = "idle";
          g.ignoreClickUntil = Date.now() + 450;
          const a = e.changedTouches[0];
          const dx = a.clientX - g.startX;
          const dy = a.clientY - g.startY;

          if (!g.moved) {
            handleTapAction(a.clientX, a.clientY);
            return;
          }

          setEdgeHint(null);
          if (vertical) return;

          // Edge-swipe page turn while zoomed
          if (Math.abs(g.edgeOverscroll) >= EDGE_SWIPE_THRESHOLD) {
            const forward = (g.edgeOverscroll < 0) !== rtl;
            g.edgeOverscroll = 0;
            move(forward);
            return;
          }
          if (g.edgeOverscroll !== 0) {
            g.edgeOverscroll = 0;
            commitCamera(camRef.current, true);
            return;
          }

          const lim = panLimits(viewport, contentSize, camRef.current.z);
          if (lim.x <= 1) {
            if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy)) {
              applyLiveTransform(camRef.current, 0);
              move((dx < 0) !== rtl);
              return;
            }
            commitCamera(camRef.current, true);
            if (lim.y <= 1) return;
          }

          // Compute release velocity for smooth momentum pan
          const first = g.samples[0];
          const last = g.samples[g.samples.length - 1];
          const dt = last && first ? last.t - first.t : 0;
          if (dt > 8 && dt < 160) {
            const vx = lim.x > 1 ? (last.x - first.x) / dt : 0;
            const vy = lim.y > 1 ? (last.y - first.y) / dt : 0;
            startMomentum(vx, vy);
          } else {
            setCam({ ...camRef.current });
          }
        }}
        onTouchCancel={() => {
          clearTimers();
          stopMomentum();
          gesture.current.mode = "idle";
          gesture.current.edgeOverscroll = 0;
          setEdgeHint(null);
          if (!loupeLocked) setLoupe(null);
          if (!vertical) commitCamera(camRef.current, true);
        }}
      >
        <div
          ref={spreadRef}
          className={"spread" + (animateCam && !vertical ? " animate" : "")}
          style={
            vertical
              ? { flexDirection: "column" }
              : {
                  flexDirection: rtl ? "row-reverse" : "row",
                  width: contentSize.w,
                  height: contentSize.h,
                  transform: `translate3d(${cam.x}px, ${cam.y}px, 0) scale(${cam.z})`,
                }
          }
        >
          {pages.map((blob, i) => {
            const n = i + 1,
              visible = vertical ? Math.abs(n - page) <= 3 : n === page || n === end;
            if (!vertical && !visible) return null;
            const box = pageBox(n);
            return (
              <div
                key={n}
                data-page={n}
                className={vertical && mode === "original" && visible ? "native" : ""}
                style={
                  vertical
                    ? mode === "original" && !visible
                      ? { height }
                      : verticalStyle(n)
                    : { width: box.w, height: box.h, flexShrink: 0 }
                }
              >
                {visible && <Page n={n} blob={blob} onSize={sized} />}
              </div>
            );
          })}
        </div>
      </div>

      {edgeHint && (
        <div
          className={"edge-hint " + (edgeHint.dir === 1 ? "right" : "left") + (edgeHint.ready ? " ready" : "")}
          aria-live="polite"
        >
          {(edgeHint.dir === 1) !== rtl ? (
            <>
              <span>Próxima</span>
              <ChevronRight />
            </>
          ) : (
            <>
              <ChevronLeft />
              <span>Anterior</span>
            </>
          )}
        </div>
      )}

      {loupe && <LoupeOverlay target={loupe} viewport={viewport} zoom={mobilePrefs.loupeZoom} />}

      {loupeLocked && (
        <LoupeControls
          zoom={mobilePrefs.loupeZoom}
          onZoom={(z) => updateMobilePrefs({ loupeZoom: z })}
          onClose={() => {
            setLoupeLocked(false);
            setLoupe(null);
          }}
        />
      )}

      {zoomed && !loupeLocked && !panel && (
        <button
          ref={zoomPillRef}
          type="button"
          className={"zoom-pill" + (controls ? " raised" : "")}
          aria-label="Redefinir zoom para 100%"
          onClick={resetZoom}
        >
          <RotateCcw />
          <span>{formatZoom(cam.z)}</span>
        </button>
      )}

      <div className="preload">
        {pages.map((blob, i) =>
          i + 1 > end && i + 1 <= end + 2 ? <Page key={i} n={i + 1} blob={blob} onSize={sized} /> : null,
        )}
      </div>
      {controls && !loupeLocked && (
        <>
          <div className="toolbar top">
            <Link aria-label="Fechar" to={"/comic/" + b.id}>
              <X />
            </Link>
            <strong>{title(b)}</strong>
            <button
              type="button"
              aria-label="Lupa"
              aria-pressed={loupeLocked}
              onClick={toggleLoupeLocked}
            >
              <Search />
            </button>
            <button
              type="button"
              className="club-icon"
              aria-label={"Clube · " + count + " reações na edição"}
              onClick={() => open("club")}
            >
              <MessageCircle />
              {count > 0 && <small>{count}</small>}
            </button>
            <button type="button" aria-label="Preferências" onClick={() => open("prefs")}>
              <Settings />
            </button>
            <button type="button" aria-label="Miniaturas" onClick={() => open("thumb")}>
              <Grid2x2 />
            </button>
            <button type="button" aria-label="Anotar" onClick={() => open("notes")}>
              <Notebook />
            </button>
            <button type="button" aria-label="Marcador" aria-pressed={!!mark} onClick={bookmark}>
              <Bookmark />
            </button>
            {document.fullscreenEnabled && (
              <button type="button" aria-label="Tela cheia" onClick={fullscreen}>
                <Maximize />
              </button>
            )}
          </div>
          <div className="toolbar bottom">
            <button
              type="button"
              aria-label="Anterior"
              disabled={page === 1}
              onClick={() => move(false)}
            >
              <ChevronLeft />
            </button>
            <input
              aria-label="Página"
              type="range"
              min={1}
              max={total}
              value={page}
              onChange={(e) => go(+e.target.value)}
            />
            <button type="button" aria-label="Ir para página" onClick={() => open("jump")}>
              {page} / {total}
            </button>
            <button type="button" aria-label="Próxima" onClick={() => move(true)}>
              <ChevronRight />
            </button>
            <button
              type="button"
              aria-label="Reduzir"
              disabled={cam.z <= MIN_ZOOM}
              onClick={() => setZoomLevel(camRef.current.z - 0.35)}
            >
              <Minus />
            </button>
            <button
              type="button"
              aria-label="Ampliar"
              disabled={cam.z >= MAX_ZOOM}
              onClick={() => setZoomLevel(camRef.current.z + 0.35)}
            >
              <Plus />
            </button>
            {end === total && (
              <button type="button" onClick={() => open("finish")}>
                Finalizar
              </button>
            )}
          </div>
        </>
      )}
      {next && end >= Math.ceil(total * 0.8) && (
        <Preload
          key={next.checksum}
          book={next}
          uid={c.id}
          visible={controls && !loupeLocked && (!panel || panel === "finish")}
        />
      )}
      {panel && (
        <div className="drawer">
          <button type="button" aria-label="Voltar à leitura" onClick={() => open("")}>
            <X />
          </button>
          {panel === "jump" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                go(Number(new FormData(e.currentTarget).get("number")));
              }}
            >
              <label>
                Ir para página{" "}
                <input name="number" type="number" required min={1} max={total} defaultValue={page} />
              </label>
              <button type="submit">Ir</button>
            </form>
          )}
          {panel === "prefs" && (
            <>
              <Preferences />
              {double && (
                <button
                  type="button"
                  aria-pressed={offset}
                  onClick={() => {
                    shift(!offset);
                    go(page === 1 ? 1 : offset ? Math.max(2, page - 1) : Math.min(total, page + 1));
                  }}
                >
                  Ajustar deslocamento de página dupla
                </button>
              )}
              <div className="reader-mobile-prefs">
                <h3>Zoom e leitura no celular</h3>
                <p>
                  Toque duas vezes em um balão para ampliar no ponto exato ou segure o dedo para abrir a
                  lupa.
                </p>
                <div className="row">
                  <label>
                    <input
                      type="checkbox"
                      checked={mobilePrefs.autoLandscapeWidth}
                      onChange={() =>
                        updateMobilePrefs({ autoLandscapeWidth: !mobilePrefs.autoLandscapeWidth })
                      }
                    />{" "}
                    Ajustar à largura na horizontal
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={mobilePrefs.resetZoomOnPageTurn}
                      onChange={() =>
                        updateMobilePrefs({ resetZoomOnPageTurn: !mobilePrefs.resetZoomOnPageTurn })
                      }
                    />{" "}
                    Voltar a 1× ao virar página
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={mobilePrefs.longPressLoupe}
                      onChange={() =>
                        updateMobilePrefs({ longPressLoupe: !mobilePrefs.longPressLoupe })
                      }
                    />{" "}
                    Segurar o dedo ativa lupa
                  </label>
                  <label>
                    Aumento da lupa{" "}
                    <select
                      aria-label="Aumento da lupa"
                      value={mobilePrefs.loupeZoom}
                      onChange={(e) => updateMobilePrefs({ loupeZoom: Number(e.target.value) })}
                    >
                      {LOUPE_LEVELS.map((level) => (
                        <option key={level} value={level}>
                          {formatZoom(level)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </>
          )}
          {panel === "thumb" && (
            <div className="shelf">
              {pages.map((blob, i) => (
                <Thumb blob={blob} n={i + 1} key={i} go={go} />
              ))}
            </div>
          )}
          {(panel === "notes" || panel === "club") && (
            <>
              <h2>Página {page}</h2>
              <div className="row">
                <button type="button" aria-pressed={panel === "notes"} onClick={() => open("notes")}>
                  Notas
                </button>
                <button type="button" aria-pressed={panel === "club"} onClick={() => open("club")}>
                  Clube
                </button>
              </div>
              <div hidden={panel !== "notes"}>
                <Notes b={b} page={page} />
              </div>
              <div hidden={panel !== "club"}>
                <Discussion b={b} page={page} />
              </div>
            </>
          )}
          {panel === "finish" && (
            <>
              <h2>Fim da edição</h2>
              {c.done(b) ? (
                <p>Leitura concluída</p>
              ) : (
                <button
                  type="button"
                  className="primary"
                  onClick={() => {
                    dirty.current = false;
                    void record(c.id, {
                      book: b.id,
                      action: "finish",
                      expected: p?.revision ?? 0,
                      position_in_book: total,
                    });
                  }}
                >
                  Confirmar conclusão
                </button>
              )}
              <Rate b={b} />
              <Composer b={b} page={total} />
              <div className="row">
                {next && <Link to={"/reader/" + next.id}>Próxima · {title(next)}</Link>}
                <Link to="/library">Biblioteca</Link>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Thumb({ blob, n, go }: { blob: Blob; n: number; go: (n: number) => void }) {
  const ref = useRef<HTMLButtonElement>(null),
    [visible, set] = useState(false);
  useEffect(() => {
    const ob = new IntersectionObserver(([e]) => set(e.isIntersecting));
    ob.observe(ref.current!);
    return () => ob.disconnect();
  }, []);
  return (
    <button type="button" ref={ref} className="thumb" onClick={() => go(n)}>
      {visible && <Page blob={blob} n={n} />}
      {n}
    </button>
  );
}

function Preload({ book, uid, visible }: { book: Book; uid: string; visible: boolean }) {
  const active = useRef<AbortController | null>(null);
  const [label, setLabel] = useState("Pré-carregar próxima edição");
  useEffect(() => () => active.current?.abort(), []);
  return (
    <button
      type="button"
      hidden={!visible}
      className="next-load"
      disabled={label === "Próxima edição pronta"}
      onClick={async () => {
        if (active.current) {
          active.current.abort();
          active.current = null;
          setLabel("Pré-carregar próxima edição");
          return;
        }
        const ctrl = new AbortController();
        active.current = ctrl;
        const provider = new StorageProvider(uid);
        setLabel("Cancelar download");
        try {
          await provider.download(book, ctrl.signal, (n) => {
            if (!ctrl.signal.aborted) setLabel("Cancelar · " + n + "%");
          });
          if (!ctrl.signal.aborted)
            setLabel(provider.stored ? "Próxima edição pronta" : "Cache indisponível");
        } catch {
          if (!ctrl.signal.aborted) setLabel("Tentar pré-carregar novamente");
        } finally {
          if (active.current === ctrl) active.current = null;
        }
      }}
    >
      {label}
    </button>
  );
}
