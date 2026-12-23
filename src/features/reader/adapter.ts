import { cacheGeneration, cachedBook } from "../../lib/bookCache";
import { db } from "../../lib/db";
import type { Book } from "../../lib/domain";
export function validate(bytes: ArrayBuffer, count: number) {
  const d = new DataView(bytes);
  let i = 0,
    n = 0;
  while (d.getUint32(i, true) === 0x04034b50) {
    const size = d.getUint32(i + 18, true),
      len = d.getUint16(i + 26, true);
    const name = new TextDecoder().decode(new Uint8Array(bytes, i + 30, len));
    if (
      !/^\d{4}\.(png|jpg|webp)$/.test(name) ||
      d.getUint16(i + 6, true) !== 0 ||
      d.getUint16(i + 8, true) !== 0 ||
      size !== d.getUint32(i + 22, true) ||
      size > 32e6 ||
      !size ||
      ++n > 250
    )
      throw Error("Página inválida");
    i += 30 + len + d.getUint16(i + 28, true) + size;
  }
  if (!n || n !== count || d.getUint32(i, true) !== 0x02014b50) throw Error("CBZ inválido");
}
async function checksum(buffer: ArrayBuffer) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", buffer)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export class StorageProvider {
  constructor(private uid: string) {}
  stored = false;
  async download(b: Book, signal: AbortSignal, progress: (n: number) => void) {
    const version = cacheGeneration(),
      key = this.uid + ":" + b.checksum;
    const size = b.file_size;
    if (!b.file_path || !size || size > 181e6) throw Error("Arquivo indisponível");
    for (let attempt = 0; attempt < 2; attempt++) {
      const { data, error } = await db.storage.from("comics").createSignedUrl(b.file_path, 60);
      if (error) throw Error("Acesso negado");
      signal.throwIfAborted();
      if (!attempt) {
        const hit = await cachedBook(key, version, signal);
        if (hit?.byteLength === size && (await checksum(hit)) === b.checksum) {
          signal.throwIfAborted();
          this.stored = true;
          progress(100);
          return hit;
        }
      }
      const res = await fetch(data.signedUrl, {
        signal,
        cache: "no-store",
        referrerPolicy: "no-referrer",
      });
      if ([400, 401, 403].includes(res.status)) continue;
      if (!res.ok || !res.body) throw Error("Download falhou");
      const buf = new Uint8Array(size),
        stream = res.body.getReader();
      let offset = 0;
      for (;;) {
        const { value, done } = await stream.read();
        if (done) break;
        if (offset + value.length > size) {
          await stream.cancel();
          throw Error("Limite excedido");
        }
        buf.set(value, offset);
        offset += value.length;
        progress(Math.floor((100 * offset) / size));
      }
      if (offset !== size || (await checksum(buf.buffer)) !== b.checksum)
        throw Error("Arquivo corrompido");
      validate(buf.buffer, b.page_count!);
      this.stored = !!(await cachedBook(key, version, signal, buf.buffer));
      signal.throwIfAborted();
      return buf.buffer;
    }
    throw Error("Link expirado");
  }
}
export class ReaderAdapter {
  private controller = new AbortController();
  pages: Blob[] = [];
  current = 1;
  get total() {
    return this.pages.length;
  }
  private listeners = new Set<(page: number, total: number) => void>();
  observe(listener: (page: number, total: number) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  navigate(page: number) {
    this.current = Math.max(1, Math.min(this.total, Math.round(page) || 1));
    for (const listener of this.listeners) listener(this.current, this.total);
    return this.current;
  }
  constructor(private provider: StorageProvider) {}
  async open(b: Book, update: (n: number) => void) {
    const signal = this.controller.signal;
    const bytes = await this.provider.download(b, signal, update);
    validate(bytes, b.page_count!);
    const path = import.meta.env.BASE_URL + "kthoom/club.js";
    const engine = await import(/* @vite-ignore */ path);
    signal.throwIfAborted();
    const pages: Blob[] = await engine.open(bytes, signal);
    signal.throwIfAborted();
    if (pages.length !== b.page_count) throw Error("Páginas incompletas");
    this.pages = pages;
    return pages;
  }
  close() {
    this.controller.abort();
    this.listeners.clear();
    this.pages = [];
  }
}
