import { Link, useParams } from "react-router-dom";
import { useState } from "react";
import { ArrowRight, LayoutGrid, List } from "lucide-react";
import { useClub } from "../lib/db";
import { title, pct, status, type Book } from "../lib/domain";
import { Cover, State, Actions, ParticipantAvatar, Rate, Trio } from "../components/Common";
import { Discussion, Notes } from "./Social";
export function Meter({ n, total, label }: { n: number; total: number; label: string }) {
  return (
    <div className="meter">
      <div className="row justify-between">
        <strong>{label}</strong>
        <span>
          {n} / {total} · {pct(n, total)}%
        </span>
      </div>
      <progress max={total} value={n} aria-label={label} />
    </div>
  );
}
function Cards({ books, list = false }: { books: Book[]; list?: boolean }) {
  return books.length ? (
    <div className={list ? "list" : "shelf"}>
      {books.map((b) => (
        <article key={b.id}>
          <Cover b={b} />
          <div>
            <small>
              Nº {String(b.reading_order).padStart(2, "0")} · Ato {b.arc_id}
            </small>
            <h3>
              <Link to={"/comic/" + b.id}>{title(b)}</Link>
            </h3>
            <State b={b} />
            {!b.availability && <p>Indisponível</p>}
            {list && <Trio b={b} />}
          </div>
          {list && <Actions b={b} />}
        </article>
      ))}
    </div>
  ) : (
    <p>Nenhum resultado.</p>
  );
}
function Activity() {
  const c = useClub();
  const rows = [
    ...c.reading_progress.map((p) => ({ ...p, text: status(p.status) })),
    ...c.comments.filter((x) => !x.deleted).map((x) => ({ ...x, text: "Comentou" })),
  ]
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, 5);
  return (
    <section>
      <h2>Atividade recente</h2>
      {rows.length ? (
        rows.map((x) => (
          <div className="row" key={x.updated_at + x.user_id}>
            <ParticipantAvatar uid={x.user_id} />
            {x.text} ·{" "}
            <Link to={"/comic/" + x.comic_id}>{title(c.books.find((b) => b.id === x.comic_id)!)}</Link>
          </div>
        ))
      ) : (
        <p>Aguardando a primeira leitura.</p>
      )}
    </section>
  );
}
function Members() {
  const c = useClub();
  return (
    <section>
      {c.people.map((p) => (
        <div className="member" key={p.user_id}>
          <ParticipantAvatar uid={p.user_id} />
          <Meter
            label="Lidas"
            total={c.books.length}
            n={c.books.filter((b) => c.done(b, p.user_id)).length}
          />
        </div>
      ))}
    </section>
  );
}
export function Home() {
  const c = useClub();
  const current = c.reading_progress
    .filter((p) => p.user_id === c.id && p.status === "reading")
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
  const pending = c.books.filter((b) => !c.done(b));
  const b = c.books.find((x) => x.id === current?.comic_id) ?? pending[0] ?? c.books[0];
  const next = [
    ...pending.filter((x) => x.reading_order > b.reading_order),
    ...pending.filter((x) => x.reading_order < b.reading_order),
  ].filter((x) => x.availability);
  return (
    <>
      <div className="row justify-between">
        <h1>Início</h1>
        <Link to="/profile">
          <ParticipantAvatar uid={c.id} />
        </Link>
      </div>
      <section className="hero">
        <Cover b={b} />
        <div>
          <small>
            {!pending.length ? "Coleção concluída!" : current ? "Lendo agora" : "Sua próxima leitura"} ·
            Ato {b.arc_id}
          </small>
          <h1>{title(b)}</h1>
          <p>{c.arcs.find((a) => a.id === b.arc_id)?.title}</p>
          <State b={b} />
          <Actions b={b} />
          {!b.availability && next.length > 0 && (
            <Link to={"/reader/" + next[0].id}>Abrir {title(next[0])} →</Link>
          )}
          <Meter label="Minha coleção" n={c.read} total={c.books.length} />
        </div>
      </section>
      <div className="row justify-between">
        <h2>A seguir</h2>
        <Link to="/journey">
          Ver jornada <ArrowRight />
        </Link>
      </div>
      <Cards books={next.slice(0, 5)} />
      <h2>O clube</h2>
      <Members />
      <Activity />
    </>
  );
}
export function Library() {
  const c = useClub(),
    [q, set] = useState(""),
    [list, toggle] = useState(false),
    [filters, change] = useState<Record<string, string>>({});
  const series = [...new Set(c.books.map((b) => b.display_series))];
  const labels = ["Série", "Ato", "Leitura", "Clube", "Arquivo", "Favoritas", "Ordenar"];
  const options = [
    series,
    c.arcs.map((a) => a.title),
    ["Não iniciada", "Em leitura", "Concluída"],
    ["Todos", "Alguns", "Ninguém"],
    ["Disponível", "Pendente"],
    ["Só favoritas"],
    ["Série e número", "Avaliação"],
  ];
  const books = c.books.filter(
    (b) =>
      [
        b.display_series,
        c.arcs.find((a) => a.id === b.arc_id)?.title,
        status(c.progress(b)?.status),
        c.all(b) ? "Todos" : c.count(b) ? "Alguns" : "Ninguém",
        b.availability ? "Disponível" : "Pendente",
        c.favorites.some((f) => f.user_id === c.id && f.comic_id === b.id) ? "Só favoritas" : "",
      ].every((v, i) => !filters[i] || v === filters[i]) &&
      [title(b), b.series, b.title].join(" ").toLowerCase().includes(q.toLowerCase()),
  );
  if (filters[6])
    books.sort((a, b) =>
      filters[6] === "Avaliação"
        ? c.avg([b]).stars - c.avg([a]).stars
        : title(a).localeCompare(title(b), "pt", { numeric: true }),
    );
  return (
    <>
      <h1>Biblioteca</h1>
      <div className="row">
        <input
          className="grow"
          type="search"
          placeholder="Série, número ou título"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
        <button type="button" aria-label="Alternar lista" onClick={() => toggle(!list)}>
          {list ? <LayoutGrid /> : <List />}
        </button>
      </div>
      <div className="filters">
        {labels.map((l, i) => (
          <select
            key={l}
            aria-label={l}
            value={filters[i] ?? ""}
            onChange={(e) => change({ ...filters, [i]: e.target.value })}
          >
            <option value="">{l}</option>
            {options[i].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
      </div>
      <p>{books.length} edições</p>
      <Cards books={books} list={list} />
    </>
  );
}
export function Journey({ club = false }: { club?: boolean }) {
  const c = useClub();
  return (
    <>
      {!club && <h1>Jornada</h1>}
      {c.arcs.map((a) => {
        const books = c.arc(a.id);
        return (
          <details key={a.id} open={!club && a.id === (c.books.find((b) => !c.done(b))?.arc_id ?? 1)}>
            <summary>
              Ato {a.id} · {a.title}
            </summary>
            <Meter label="Você" n={books.filter((b) => c.done(b)).length} total={books.length} />
            <Meter label="Clube" n={books.filter(c.all).length} total={books.length} />
            {club ? (
              <div className="matrix">
                <div />
                <>
                  {c.people.map((p) => (
                    <ParticipantAvatar compact key={p.user_id} uid={p.user_id} />
                  ))}
                </>
                {books.map((b) => (
                  <div className="contents" key={b.id}>
                    <Link to={"/comic/" + b.id}>{title(b)}</Link>
                    {c.people.map((p) => (
                      <State key={p.user_id} b={b} uid={p.user_id} />
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <Cards books={books} list />
            )}
          </details>
        );
      })}
    </>
  );
}
export function Club() {
  const c = useClub();
  return (
    <>
      <h1>Clube</h1>
      <Meter label="Lidas pelos três" n={c.group} total={c.books.length} />
      <Members />
      <h2>Matriz de leitura</h2>
      <Journey club />
      <Activity />
      <h2>Mais bem avaliadas</h2>
      <Cards
        books={c.books
          .filter((b) => c.avg([b]).n)
          .sort((a, b) => c.avg([b]).stars - c.avg([a]).stars)
          .slice(0, 5)}
      />
      <h2>Arcos preferidos</h2>
      {c.arcs
        .map((a) => ({ ...a, ...c.avg(c.arc(a.id)) }))
        .filter((a) => a.n)
        .sort((a, b) => b.stars - a.stars)
        .map((a) => (
          <p key={a.id}>
            {a.title} · ★ {a.stars.toFixed(1)} ({a.n})
          </p>
        ))}
      <h2>Favoritas compartilhadas</h2>
      <Cards
        books={c.books.filter((b) =>
          c.favorites.some((f) => f.comic_id === b.id && f.visibility === "shared"),
        )}
      />
    </>
  );
}
export function Details({ discussion = false }: { discussion?: boolean }) {
  const c = useClub(),
    { id } = useParams(),
    b = c.books.find((x) => x.id === id);
  if (!id)
    return (
      <>
        <h1>Discussões</h1>
        {c.books.map((x) => (
          <Link className="line" key={x.id} to={"/discussions/" + x.id}>
            {title(x)}{" "}
            <span>{c.comments.filter((m) => m.comic_id === x.id && !m.deleted).length} mensagens</span>
          </Link>
        ))}
      </>
    );
  if (!b) return <p>Edição não encontrada.</p>;
  return discussion ? (
    <>
      <h1>{title(b)}</h1>
      <Discussion key={id} b={b} />
    </>
  ) : (
    <>
      <section className="hero">
        <Cover b={b} />
        <div>
          <small>
            Nº {b.reading_order} · {c.arcs.find((a) => a.id === b.arc_id)?.title}
          </small>
          <h1>{title(b)}</h1>
          <p>
            {b.title} {b.writer} · {b.series} ({b.publication_year})
          </p>
          <p>
            {b.file_format} {b.page_count && b.page_count + " páginas"}
          </p>
          <Actions b={b} />
          <Rate b={b} />
        </div>
      </section>
      {c.people.map((p) => (
        <div key={p.user_id} className="row">
          <ParticipantAvatar uid={p.user_id} />
          <State b={b} uid={p.user_id} />
          {c.ratings
            .filter((r) => r.user_id === p.user_id && r.comic_id === b.id)
            .map((r) => (
              <span key={r.user_id}>★ {r.stars}</span>
            ))}
        </div>
      ))}
      <Discussion key={id} b={b} />
      <Notes b={b} />
    </>
  );
}
