import { db, notify, refresh } from "./db";
import type { Rows } from "../types/db";
export type Pending = {
  book: string;
  expected: number;
  action: "save" | "reset" | "finish";
  position_in_book: number;
};
const busy = new Map<string, Promise<void>>();
export function record(uid: string, p: Pending) {
  const key = "hq:" + uid + ":" + p.book;
  const pending = localStorage.getItem(key);
  if (pending && p.action === "save" && (JSON.parse(pending) as Pending).action !== "save")
    return send(key);
  localStorage.setItem(key, JSON.stringify(p));
  return send(key);
}
export function resume(uid: string) {
  for (const key of Object.keys(localStorage)) if (key.startsWith("hq:" + uid + ":")) void send(key);
}
function send(key: string): Promise<void> {
  const existing = busy.get(key);
  if (existing) return existing;
  const task = (async () => {
    while (localStorage.getItem(key)) {
      const raw = localStorage.getItem(key)!;
      const p = JSON.parse(raw) as Pending;
      const { data, error } = await db.rpc("progress", p);
      if (error) {
        if (error.message.includes("revision conflict")) {
          localStorage.removeItem(key);
          await refresh();
          notify("Leitura alterada em outro dispositivo. Recarregamos o progresso.");
          window.dispatchEvent(new CustomEvent("conflict", { detail: p.book }));
        } else notify("Progresso pendente. Nova tentativa ao reconectar.");
        return;
      }
      const row = (Array.isArray(data) ? data[0] : data) as Rows["reading_progress"];
      window.dispatchEvent(new CustomEvent("hq-progress", { detail: row }));
      const next = localStorage.getItem(key);
      if (next === raw) localStorage.removeItem(key);
      else if (next)
        localStorage.setItem(key, JSON.stringify({ ...JSON.parse(next), expected: row.revision }));
      await refresh();
    }
  })().finally(() => busy.delete(key));
  busy.set(key, task);
  return task;
}
