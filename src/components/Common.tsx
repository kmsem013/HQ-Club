import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { BookOpen, Check, Heart, Star } from "lucide-react";
import { db, save, useClub } from "../lib/db";
import { status, title, type Book, protect } from "../lib/domain";
import { record } from "../lib/progress";
export function PrivateImage({ bucket, path, alt }: { bucket: string; path: string; alt: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, set] = useState(false);
  const { id } = useClub();
  useEffect(() => {
    const ob = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        set(true);
        ob.disconnect();
      }
    });
    ob.observe(ref.current!);
    return () => ob.disconnect();
  }, []);
  const q = useQuery({
    queryKey: [bucket, id, path],
    enabled: visible,
    staleTime: bucket === "covers" ? Infinity : 60000,
    queryFn: async () => {
      const { data, error } = await db.storage.from(bucket).download(path);
      if (error) throw error;
      return data;
    },
  });
  const [url, show] = useState("");
  useEffect(() => {
    if (q.data) {
      const src = URL.createObjectURL(q.data);
      show(src);
      return () => URL.revokeObjectURL(src);
    }
  }, [q.data]);
  return (
    <span ref={ref} className="private">
      {url ? <img loading="lazy" alt={alt} src={url} /> : alt.slice(0, 1)}
    </span>
  );
}
export function ParticipantAvatar({ uid, compact = false }: { uid: string; compact?: boolean }) {
  const p = useClub().profiles.find((x) => x.user_id === uid);
  if (!p) return null;
  return (
    <span className="person" title={p.display_name}>
      <span className="face" style={{ borderColor: p.color, color: p.color }}>
        {p.avatar_path ? (
          <PrivateImage bucket="avatars" alt={p.display_name} path={p.avatar_path} />
        ) : (
          p.display_name[0]
        )}
      </span>
      {!compact && p.display_name}
    </span>
  );
}
export function Cover({ b }: { b: Book }) {
  return (
    <Link className="cover" to={"/comic/" + b.id} aria-label={title(b)}>
      {b.cover_path ? (
        <PrivateImage bucket="covers" path={b.cover_path} alt={title(b)} />
      ) : (
        <>
          <BookOpen />
          {title(b)}
        </>
      )}
    </Link>
  );
}
export function State({ b, uid }: { b: Book; uid?: string }) {
  const c = useClub(),
    p = c.progress(b, uid);
  return (
    <span className={p?.status}>
      {status(p?.status)}
      {p?.status === "reading" && " · " + p.current_page + "/" + p.total_pages}
    </span>
  );
}
export function Trio({ b }: { b: Book }) {
  const c = useClub();
  return (
    <div className="row">
      {c.people.map((p) => (
        <span
          key={p.user_id}
          title={p.display_name + " · " + status(c.progress(b, p.user_id)?.status)}
          className="indicator"
        >
          <ParticipantAvatar compact uid={p.user_id} />
          {c.done(b, p.user_id) ? "✓" : c.progress(b, p.user_id)?.status === "reading" ? "◐" : "–"}
        </span>
      ))}
    </div>
  );
}
export function Actions({ b }: { b: Book }) {
  const c = useClub(),
    p = c.progress(b),
    done = c.done(b);
  return (
    <div className="row">
      {b.availability ? (
        <Link className="primary" to={"/reader/" + b.id}>
          <BookOpen />
          {p?.status === "reading" ? "Continuar leitura" : done ? "Reler" : "Ler edição"}
        </Link>
      ) : (
        <small>Arquivo indisponível</small>
      )}
      {b.page_count && (
        <button
          type="button"
          onClick={() => {
            if (
              confirm(
                done ? "Reiniciar seu progresso nesta edição?" : "Confirmar a conclusão desta leitura?",
              )
            )
              void record(c.id, {
                book: b.id,
                expected: p?.revision ?? 0,
                action: done ? "reset" : "finish",
                position_in_book: done ? 1 : b.page_count!,
              });
          }}
        >
          <Check />
          {done ? "Desmarcar" : "Marcar lida"}
        </button>
      )}
    </div>
  );
}
export function Rate({ b }: { b: Book }) {
  const c = useClub(),
    match = { comic_id: b.id, user_id: c.id },
    mine = (x: typeof match) => x.comic_id === b.id && x.user_id === c.id;
  const r = c.ratings.find(mine),
    f = c.favorites.find(mine),
    a = c.avg([b]);
  return (
    <div>
      <div className="row">
        <button
          type="button"
          aria-pressed={!!f}
          onClick={() =>
            save(
              f
                ? db.from("favorites").delete().match(match)
                : db.from("favorites").insert({ comic_id: b.id }),
            )
          }
        >
          <Heart fill={f ? "currentColor" : "none"} />
          Favorita
        </button>
        {f && (
          <button
            type="button"
            onClick={() =>
              save(
                db
                  .from("favorites")
                  .update({ visibility: f.visibility === "shared" ? "private" : "shared" })
                  .match(match),
              )
            }
          >
            {f.visibility === "shared" ? "Tornar privada" : "Compartilhar"}
          </button>
        )}
      </div>
      <div className="row stars">
        {[1, 2, 3, 4, 5].map((stars) => (
          <button
            type="button"
            key={stars}
            aria-label={stars + " estrelas"}
            onClick={() =>
              save(
                r
                  ? db.from("ratings").update({ stars }).match(match)
                  : db.from("ratings").insert({ comic_id: b.id, stars }),
              )
            }
          >
            <Star fill={stars <= (r?.stars ?? 0) ? "currentColor" : "none"} />
          </button>
        ))}
        {a.n ? a.stars.toFixed(1) + " (" + a.n + ")" : "Sem avaliações"}
      </div>
    </div>
  );
}
export function Guard({
  b,
  spoiler = false,
  children,
}: {
  b: Book;
  spoiler?: boolean;
  children: ReactNode;
}) {
  const c = useClub();
  return protect(c.done(b), spoiler, c.pref.spoiler_protection) ? (
    <details>
      <summary>Possível spoiler · revelar</summary>
      {children}
    </details>
  ) : (
    children
  );
}
