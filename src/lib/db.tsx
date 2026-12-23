import { clearBooks } from "./bookCache";
import { createClient } from "@supabase/supabase-js";
import { createContext, useContext } from "react";
import { QueryClient } from "@tanstack/react-query";
import { metrics, type Data } from "./domain";
import type { Rows } from "../types/db";
const host = "https://yywpudrjkmcduomnnesd.supabase.co";
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const configured =
  !!key && import.meta.env.VITE_SUPABASE_URL === host && key.startsWith("sb_publishable_");
export const db = createClient(host, configured ? key : "unconfigured", {
  auth: { detectSessionInUrl: false, flowType: "pkce" },
});
export const cache = new QueryClient();
export const refresh = () => cache.invalidateQueries({ queryKey: ["club"] });
export async function load(id: string) {
  async function list<T extends keyof Rows>(t: T) {
    const rows: Rows[T][] = [];
    for (let i = 0; ; i += 500) {
      let query = db.from(t).select("*");
      for (const k of ["arcs", "comics", "comments", "notes", "bookmarks"].includes(t)
        ? ["id"]
        : t === "comment_reactions"
          ? ["user_id", "comment_id"]
          : ["reading_progress", "ratings", "favorites"].includes(t)
            ? ["user_id", "comic_id"]
            : ["user_id"])
        query = query.order(k);
      const { data } = await query.range(i, i + 499).throwOnError();
      rows.push(...(data as unknown as Rows[T][]));
      if (data.length < 500) return rows;
    }
  }
  const club_members = await list("club_members");
  if (!club_members.some((m) => m.user_id === id)) return null;
  const names = [
    "profiles",
    "arcs",
    "comics",
    "reading_progress",
    "notes",
    "comments",
    "comment_reactions",
    "ratings",
    "favorites",
    "bookmarks",
    "reader_preferences",
  ] as const;
  const d = Object.fromEntries(await Promise.all(names.map(async (t) => [t, await list(t)]))) as Data;
  d.club_members = club_members;
  d.comics.sort((a, b) => a.reading_order - b.reading_order);
  d.comments.sort((a, b) => a.created_at.localeCompare(b.created_at));
  if (!d.reader_preferences.length || !d.comics.length) throw Error("Configuração incompleta");
  return {
    ...d,
    ...metrics(d, id),
    id,
    pref: d.reader_preferences[0],
    me: d.profiles.find((p) => p.user_id === id)!,
  };
}
export type Club = NonNullable<Awaited<ReturnType<typeof load>>>;
export const Context = createContext<Club | null>(null);
export const useClub = () => useContext(Context)!;
export function notify(message: string) {
  window.dispatchEvent(new CustomEvent("notice", { detail: message }));
}
export async function save(request: PromiseLike<{ error: unknown }>) {
  try {
    const { error } = await request;
    if (error) throw error;
    await refresh();
    return true;
  } catch {
    notify("Não foi possível salvar. Verifique a conexão e tente novamente.");
    return false;
  }
}
export function clear() {
  const cleanup = clearBooks().catch(() =>
    notify("Não foi possível apagar o cache. Limpe os dados do site."),
  );
  cache.clear();
  for (const k of Object.keys(localStorage)) if (k.startsWith("hq:")) localStorage.removeItem(k);
  return cleanup;
}
export async function changePreferences(uid: string, patch: Partial<Rows["reader_preferences"]>) {
  const key = ["club", uid];
  await cache.cancelQueries({ queryKey: key });
  const before = cache.getQueryData<Club>(key);
  if (!before) return;
  const optimistic = { ...before, pref: { ...before.pref, ...patch } };
  cache.setQueryData(key, optimistic);
  if (!(await save(db.from("reader_preferences").update(patch).eq("user_id", uid)))) {
    cache.setQueryData(key, before);
    await refresh();
  }
}
export async function logout() {
  await clear();
  await db.auth.signOut({ scope: "local" });
  location.replace(import.meta.env.BASE_URL + "#/login");
}
