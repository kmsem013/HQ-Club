import { useState } from "react";
import { Link } from "react-router-dom";
import { db, save, useClub } from "../lib/db";
import { Guard, ParticipantAvatar } from "../components/Common";
import { title, type Book } from "../lib/domain";
import type { Rows } from "../types/db";
export function Composer({
  b,
  page,
  comment = false,
  parent,
  arc,
}: {
  b?: Book;
  page?: number;
  comment?: boolean;
  parent?: string;
  arc?: number;
}) {
  const [body, set] = useState(""),
    [flag, mark] = useState(false),
    [busy, wait] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        wait(true);
        const value = { comic_id: b?.id, body: body.trim(), page };
        if (
          await save(
            comment
              ? db.from("comments").insert({ ...value, parent_id: parent, is_spoiler: flag })
              : db
                  .from("notes")
                  .insert({ ...value, arc_id: arc, visibility: flag ? "shared" : "private" }),
          )
        ) {
          set("");
          mark(false);
        }
        wait(false);
      }}
    >
      <textarea
        required
        maxLength={3000}
        value={body}
        onChange={(e) => set(e.target.value)}
        placeholder={comment ? "Escreva sua mensagem…" : "Impressões de leitura…"}
      />
      <div className="row">
        <label>
          <input type="checkbox" checked={flag} onChange={(e) => mark(e.target.checked)} />
          {comment ? " Contém spoiler" : " Compartilhar com o clube"}
        </label>
        <button type="submit" disabled={!body.trim() || busy}>
          {comment ? (parent ? "Responder" : "Comentar") : "Salvar nota"}
        </button>
      </div>
    </form>
  );
}
function Entry({ x, b }: { x: Rows["comments"] | Rows["notes"]; b?: Book }) {
  const c = useClub(),
    comment = "is_spoiler" in x,
    own = c.id === x.user_id;
  const table = comment ? "comments" : "notes";
  const update = (patch: object) => save(db.from(table).update(patch).eq("id", x.id));
  const reactions = c.comment_reactions.filter((r) => r.comment_id === x.id),
    liked = reactions.some((r) => r.user_id === c.id);
  const content = (
    <article>
      <ParticipantAvatar uid={x.user_id} />{" "}
      <small>
        {x.page && "p. " + x.page} {!comment && (x.visibility === "private" ? "Só você" : "Clube")}
      </small>
      <p className="body">{x.body}</p>
      {!(comment && x.deleted) && (
        <div className="row">
          {own && (
            <>
              <button
                type="button"
                onClick={() => {
                  const body = prompt("Editar texto", x.body)?.trim();
                  if (body && body.length <= 3000) void update({ body });
                }}
              >
                Editar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirm("Excluir este texto?"))
                    void (comment
                      ? update({ deleted: true })
                      : save(db.from(table).delete().eq("id", x.id)));
                }}
              >
                Excluir
              </button>
              <button
                type="button"
                onClick={() =>
                  update(
                    comment
                      ? { is_spoiler: !x.is_spoiler }
                      : { visibility: x.visibility === "private" ? "shared" : "private" },
                  )
                }
              >
                {comment
                  ? x.is_spoiler
                    ? "Remover aviso"
                    : "Marcar spoiler"
                  : x.visibility === "private"
                    ? "Compartilhar"
                    : "Tornar privada"}
              </button>
            </>
          )}
          {comment && (
            <button
              type="button"
              aria-pressed={liked}
              onClick={() =>
                save(
                  liked
                    ? db.from("comment_reactions").delete().match({ user_id: c.id, comment_id: x.id })
                    : db.from("comment_reactions").insert({ comment_id: x.id }),
                )
              }
            >
              ♥ {reactions.length}
            </button>
          )}
        </div>
      )}
      {comment && !x.parent_id && (
        <div className="reply">
          {c.comments
            .filter((r) => r.parent_id === x.id)
            .map((r) => (
              <Entry key={r.id} x={r} b={b} />
            ))}
          {!x.deleted && (
            <details>
              <summary>Responder</summary>
              <Composer comment b={b} parent={x.id} page={x.page ?? undefined} />
            </details>
          )}
        </div>
      )}
    </article>
  );
  if (comment && x.is_spoiler && b)
    return (
      <Guard b={b} spoiler>
        {content}
      </Guard>
    );
  if (
    !comment &&
    !own &&
    (!b || !c.done(b) || (!!x.page && x.page > (c.progress(b)?.current_page ?? 0)))
  )
    return (
      <details>
        <summary>Nota compartilhada · revelar</summary>
        {content}
      </details>
    );
  return content;
}
export function Discussion({ b, page }: { b: Book; page?: number }) {
  const list = useClub().comments.filter(
    (x) => x.comic_id === b.id && !x.parent_id && (!page || x.page === page),
  );
  return (
    <section>
      <h2>Discussão</h2>
      <Guard b={b}>
        <Composer b={b} comment page={page} />
        {list.length ? (
          list.map((x) => <Entry key={x.id} x={x} b={b} />)
        ) : (
          <p>Abra a conversa sobre esta edição.</p>
        )}
      </Guard>
    </section>
  );
}
export function Notes({ b, page }: { b: Book; page?: number }) {
  const c = useClub();
  return (
    <section>
      <h2>Notas</h2>
      <Composer b={b} page={page} />
      {c.notes
        .filter((x) => x.comic_id === b.id)
        .map((x) => (
          <Entry key={x.id} x={x} b={b} />
        ))}
    </section>
  );
}
export function Journal() {
  const c = useClub(),
    [q, search] = useState(""),
    [issue, choose] = useState(""),
    [arc, pick] = useState(0);
  const own = c.notes.filter((x) => x.user_id === c.id),
    marks = c.bookmarks.filter((x) => x.user_id === c.id),
    favs = c.favorites.filter((x) => x.user_id === c.id);
  const book = (id: string | null) => c.books.find((b) => b.id === id);
  const matches = (b?: Book) => (!issue || issue === b?.id) && (!arc || arc === b?.arc_id);
  const label = (x: Rows["notes"]) =>
    x.comic_id ? title(book(x.comic_id)!) : c.arcs.find((a) => a.id === x.arc_id)?.title;
  function download(json: boolean) {
    const data = json
      ? JSON.stringify({ notes: own, bookmarks: marks, favorites: favs }, null, 2)
      : own
          .map(
            (x) =>
              "## " +
              label(x) +
              (x.page ? " · p. " + x.page : "") +
              "\n\n" +
              x.body.replaceAll("<", "&lt;"),
          )
          .join("\n\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([data], { type: "text/plain" }));
    a.download = "diario." + (json ? "json" : "md");
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <>
      <h1>Meu diário</h1>
      <div className="row">
        <button type="button" onClick={() => download(false)}>
          Exportar Markdown
        </button>
        <button type="button" onClick={() => download(true)}>
          Exportar JSON
        </button>
      </div>
      <div className="row">
        <input placeholder="Buscar notas" value={q} onChange={(e) => search(e.target.value)} />
        <select aria-label="Ato" value={arc} onChange={(e) => pick(+e.target.value)}>
          <option value="0">Todos os atos</option>
          {c.arcs.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
            </option>
          ))}
        </select>
        <select aria-label="Edição" value={issue} onChange={(e) => choose(e.target.value)}>
          <option value="">Todas as edições</option>
          {c.books.map((b) => (
            <option key={b.id} value={b.id}>
              {title(b)}
            </option>
          ))}
        </select>
      </div>
      {issue ? (
        <Composer b={book(issue)} />
      ) : arc ? (
        <Composer arc={arc} />
      ) : (
        <p>Escolha um ato ou uma edição para escrever.</p>
      )}
      {c.notes
        .filter(
          (x) =>
            (x.comic_id ? matches(book(x.comic_id)) : !issue && (!arc || x.arc_id === arc)) &&
            (!q || (x.user_id === c.id && x.body.toLowerCase().includes(q.toLowerCase()))),
        )
        .map((x) => (
          <section key={x.id}>
            <h3>{label(x)}</h3>
            <Entry x={x} b={book(x.comic_id)} />
          </section>
        ))}
      <h2>Marcadores</h2>
      {marks
        .filter((x) => matches(book(x.comic_id)))
        .map((x) => (
          <div className="row" key={x.id}>
            <Link to={"/reader/" + x.comic_id + "?page=" + x.page}>
              {title(book(x.comic_id)!)} · p. {x.page} · {x.label}
            </Link>
            <button type="button" onClick={() => save(db.from("bookmarks").delete().eq("id", x.id))}>
              Excluir
            </button>
          </div>
        ))}
      <h2>Favoritas</h2>
      {favs
        .filter((x) => matches(book(x.comic_id)))
        .map((x) => (
          <p key={x.comic_id}>
            <Link to={"/comic/" + x.comic_id}>{title(book(x.comic_id)!)}</Link>
          </p>
        ))}
    </>
  );
}
