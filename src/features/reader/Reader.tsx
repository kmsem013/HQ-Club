import { useEffect, useLayoutEffect, useRef, useState } from "react";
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
  X,
} from "lucide-react";
import { useClub, db, save, notify, cache, type Club } from "../../lib/db";
import { protect, title, type Book } from "../../lib/domain";
import { record } from "../../lib/progress";
import { Composer, Discussion, Notes } from "../Social";
import { Rate } from "../../components/Common";
import { Preferences } from "../Profile";
import { ReaderAdapter, StorageProvider } from "./adapter";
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
function Page({ blob, n, onSize }: { blob: Blob; n: number; onSize?: (n: number, r: number) => void }) {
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
      onLoad={(e) => onSize?.(n, e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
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
  const [page, set] = useState(Math.min(total, Math.max(1, Math.round(start)))),
    [zoom, scale] = useState(c.pref.zoom);
  const [panel, open] = useState(""),
    [controls, toggle] = useState(true),
    [ratios, measure] = useState<Record<number, number>>({});
  const area = useRef<HTMLButtonElement>(null),
    target = useRef<number | null>(page),
    revision = useRef(p?.revision ?? 0),
    dirty = useRef(false);
  const [{ width, height }, resize] = useState({ width: innerWidth, height: innerHeight });
  const vertical = c.pref.mode === "vertical",
    rtl = c.pref.direction === "rtl";
  const double = c.pref.mode === "double" && width >= 760 && width >= height;
  const [offset, shift] = useState(false);
  const firstPair = offset ? 3 : 2;
  const pair = double && page >= firstPair && page < total && ratios[page] <= 1 && ratios[page + 1] <= 1;
  const end = pair ? page + 1 : page;
  const next = c.books.find((x) => x.reading_order > b.reading_order && x.availability);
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
      hide();
    };
  }, []);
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
    if (!vertical) area.current?.scrollTo(0, 0);
  }
  function move(forward: boolean) {
    if (forward && end === total) {
      open("finish");
      toggle(true);
      return;
    }
    go(
      forward
        ? end + 1
        : page -
            (double && page >= firstPair + 2 && ratios[page - 1] <= 1 && ratios[page - 2] <= 1 ? 2 : 1),
    );
  }
  function magnify(z: number) {
    const value = Math.max(0.5, Math.min(4, +z.toFixed(2)));
    scale(value);
    void save(db.from("reader_preferences").update({ zoom: value }).eq("user_id", c.id));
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
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        move((e.key === "ArrowRight") !== rtl);
      }

      if (e.key === "h") toggle(!controls);
      if (e.key === "+" || e.key === "-") magnify(zoom + (e.key === "+" ? 0.25 : -0.25));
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
    a.addEventListener("scroll", scroll);
    return () => a.removeEventListener("scroll", scroll);
  }, [vertical, adapter]);
  const tap = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(tap.current);
      tap.current = undefined;
    },
    [page, panel],
  );
  const touch = useRef({ x: 0, y: 0, dist: 0, ignoreUntil: 0, z: 1 });
  const t = touch.current;
  const mode = c.pref.fit;
  const mark = c.bookmarks.find((m) => m.comic_id === b.id && m.page === page);
  const visibleComments = c.comments.filter(
    (x) =>
      x.comic_id === b.id && !x.deleted && !protect(c.done(b), x.is_spoiler, c.pref.spoiler_protection),
  );
  const ids = new Set(visibleComments.map((x) => x.id));
  const threads = new Set(
    visibleComments.filter((x) => !x.parent_id || ids.has(x.parent_id)).map((x) => x.id),
  );
  const count = c.comment_reactions.filter(
    (r) => r.user_id !== c.id && threads.has(r.comment_id),
  ).length;
  const style = (n: number) => {
    const r = ratios[n] ?? 0.65;
    const w =
      mode === "width"
        ? width / (pair ? 2 : 1)
        : mode === "height"
          ? Math.min(width / (pair ? 2 : 1), innerHeight * r)
          : 0;
    return {
      width: w ? w * zoom : undefined,
      zoom: !w ? zoom : 1,
      aspectRatio: String(r),
      flexShrink: 0,
    };
  };
  function sized(n: number, r: number) {
    if (ratios[n] !== r) measure((old) => ({ ...old, [n]: r }));
  }
  return (
    <div className="reader">
      <button
        type="button"
        className={"stage " + (vertical ? "vertical" : "")}
        ref={area}
        aria-label="Páginas"
        onClick={(e) => {
          if (panel) {
            open("");
            return;
          }
          if (!e.detail) {
            toggle(!controls);
            return;
          }
          if (Date.now() < t.ignoreUntil) return;
          if (tap.current !== undefined) {
            clearTimeout(tap.current);
            tap.current = undefined;
            magnify(zoom === 1 ? 2 : 1);
            return;
          }
          const x = e.clientX / width;
          tap.current = window.setTimeout(() => {
            tap.current = undefined;
            if (zoom <= 1 && (x < 0.25 || x > 0.75)) move(x > 0.75 !== rtl);
            else toggle(!controls);
          }, 280);
        }}
        onTouchStart={(e) => {
          const [a, d] = Array.from(e.touches);
          t.x = a.clientX;
          t.y = a.clientY;
          t.dist = d ? Math.hypot(a.clientX - d.clientX, a.clientY - d.clientY) : 0;
          t.z = zoom;
        }}
        onTouchMove={(e) => {
          const [a, d] = Array.from(e.touches);
          if (d && t.dist)
            scale(
              Math.min(
                4,
                Math.max(0.5, (t.z * Math.hypot(a.clientX - d.clientX, a.clientY - d.clientY)) / t.dist),
              ),
            );
        }}
        onTouchEnd={(e) => {
          if (t.dist) {
            t.ignoreUntil = Date.now() + 400;
            magnify(zoom);
            return;
          }
          const a = e.changedTouches[0],
            dx = a.clientX - t.x;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(a.clientY - t.y) && zoom <= 1 && !vertical)
            move(dx < 0 !== rtl);
          if (Math.abs(dx) > 8 || Math.abs(a.clientY - t.y) > 8) t.ignoreUntil = Date.now() + 350;
        }}
      >
        <div
          className="spread"
          style={{ flexDirection: vertical ? "column" : rtl ? "row-reverse" : "row" }}
        >
          {pages.map((blob, i) => {
            const n = i + 1,
              visible = vertical ? Math.abs(n - page) <= 3 : n === page || n === end;
            if (!vertical && !visible) return null;
            return (
              <div
                key={n}
                data-page={n}
                className={mode === "original" && visible ? "native" : ""}
                style={vertical && mode === "original" && !visible ? { height: innerHeight } : style(n)}
              >
                {visible && <Page n={n} blob={blob} onSize={sized} />}
              </div>
            );
          })}
        </div>
      </button>
      <div className="preload">
        {pages.map((blob, i) =>
          i + 1 > end && i + 1 <= end + 2 ? <Page key={i} n={i + 1} blob={blob} onSize={sized} /> : null,
        )}
      </div>
      {controls && (
        <>
          <div className="toolbar top">
            <Link aria-label="Fechar" to={"/comic/" + b.id}>
              <X />
            </Link>
            <strong>{title(b)}</strong>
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
            <button type="button" aria-label="Reduzir" onClick={() => magnify(zoom - 0.25)}>
              <Minus />
            </button>
            <button type="button" aria-label="Ampliar" onClick={() => magnify(zoom + 0.25)}>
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
          visible={controls && (!panel || panel === "finish")}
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
