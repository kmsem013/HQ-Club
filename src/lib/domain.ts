import type { Rows } from "../types/db";
export type Book = Rows["comics"];
export type Data = { [K in keyof Rows]: Rows[K][] };
export const title = (b: Book) => b.display_series + " #" + b.issue_number;
export const pct = (n: number, total: number) => (total ? Math.floor((100 * n) / total) : 0);
export const status = (s?: string) =>
  s === "done" ? "Concluída" : s === "reading" ? "Em leitura" : "Não iniciada";
export const protect = (done: boolean, spoiler: boolean, enabled = true) =>
  spoiler || (!done && enabled);
export function metrics(d: Data, id: string) {
  const books = d.comics.filter((b) => !b.is_optional);
  const people = d.profiles.filter((p) => d.club_members.some((m) => m.user_id === p.user_id));
  const progress = (b: Book, u = id) =>
    d.reading_progress.find((p) => p.comic_id === b.id && p.user_id === u);
  const done = (b: Book, u = id) => progress(b, u)?.status === "done";
  const count = (b: Book) => people.filter((p) => done(b, p.user_id)).length;
  const all = (b: Book) => count(b) === 3;
  const read = books.filter((b) => done(b)).length,
    group = books.filter(all).length;
  const arc = (a: number) => books.filter((b) => b.arc_id === a);
  const avg = (bs: Book[]) => {
    const r = d.ratings.filter((x) => bs.some((b) => x.comic_id === b.id));
    return { stars: r.length ? r.reduce((s, x) => s + x.stars, 0) / r.length : 0, n: r.length };
  };
  const badges: { name: string; n: number; total: number }[] = [];
  function add(name: string, total: number, n = read) {
    badges.push({ name, total, n: Math.min(n, total) });
  }
  add("Everything Dies", 1);
  add("Avenger", 10);
  add("Illuminati", 25);
  for (const a of d.arcs) {
    const bs = arc(a.id);
    add(a.title, bs.length, bs.filter((b) => done(b)).length);
    if (a.id === 2) add("Infinity", bs.length, bs.filter((b) => done(b)).length);
  }
  for (const t of [25, 50, 75, 100]) add(t + "%", Math.ceil((books.length * t) / 100));
  add("Multiversal Traveler", Math.ceil(books.length / 2));
  const early = books.filter((b) => b.arc_id < 5);
  add("Time Runs Out", early.length, early.filter((b) => done(b)).length);
  add("God Emperor", books.length);
  add("Avengers Assemble", books.length, group);
  return { books, people, progress, done, count, all, read, group, arc, avg, badges };
}
