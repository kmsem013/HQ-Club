import { createHash } from "node:crypto";
const sha = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
import fs from "node:fs";
import type { Item } from "./import-comics.ts";
export function capacity(items: Item[], storage: number, object: number, used: number, egress: number) {
  const bytes = items.reduce((a, i) => a + i.size + i.cover, 0);
  return (
    [storage, object, used, egress].every((x) => Number.isFinite(x) && x >= 0) &&
    items.every((i) => i.size <= object && i.cover <= Math.min(object, 2097152)) &&
    used + bytes + 100e6 <= storage &&
    4 * bytes <= egress
  );
}
export function alreadyPublished(
  i: Item,
  row: {
    availability: boolean;
    checksum: string | null;
    file_path: string | null;
    cover_path: string | null;
  },
  objects: Map<string, number>,
) {
  return (
    row.availability &&
    row.checksum === i.hash &&
    row.file_path === i.id + "/" + i.hash + ".cbz" &&
    row.cover_path === i.id + "/" + i.coverHash + ".webp" &&
    objects.get("comics/" + row.file_path) === i.size &&
    objects.get("covers/" + row.cover_path) === i.cover
  );
}
export async function sync(items: Item[], args: string[]) {
  const env = process.env;
  if (args.includes("--dry-run")) {
    console.log(
      "Simulação Free sem uso anterior, incluindo verificação e três leituras",
      capacity(items, 1e9, 50e6, 0, 5e9) ? "cabe" : "bloqueada",
    );
    return;
  }
  assert(
    env.SUPABASE_SERVICE_ROLE_KEY && args.includes("--authorized"),
    "Confirme autorização e chave local",
  );
  const db = createClient("https://yywpudrjkmcduomnnesd.supabase.co", env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  const { data: books } = await db.from("comics").select("*").throwOnError();
  const objects = new Map<string, number>();
  for (const bucket of ["comics", "covers", "avatars"]) {
    const list = async (prefix = "") => {
      for (let offset = 0; ; offset += 100) {
        const { data, error } = await db.storage.from(bucket).list(prefix, { limit: 100, offset });
        if (error) throw error;
        for (const x of data) {
          const name = prefix ? prefix + "/" + x.name : x.name;
          if (!x.id) {
            assert(name.split("/").length <= 4, "Estrutura de storage inválida");
            await list(name);
          } else objects.set(bucket + "/" + name, Number(x.metadata?.size));
        }
        if (data.length < 100) break;
      }
    };
    await list();
  }
  const used = [...objects.values()].reduce((a, b) => a + b, 0);
  fs.appendFileSync(
    "docs/STORAGE_REPORT.md",
    "\nOcupação observada nos três buckets (bytes) " +
      used +
      " • avatares " +
      [...objects].filter(([k]) => k.startsWith("avatars/")).reduce((a, [, n]) => a + n, 0) +
      "\n",
  );
  if (process.argv[2] === "capacity") return;
  if (args.includes("--retire") || args.includes("--clean")) {
    assert(args.some((x) => x.startsWith("--ids=")));
    for (const item of items) {
      const row = books.find((x) => x.id === item.id);
      assert(row);
      if (args.includes("--retire"))
        await db
          .from("comics")
          .update({ availability: false, file_path: null, cover_path: null })
          .eq("id", item.id)
          .throwOnError();
      else
        for (const key of objects.keys()) {
          const [bucket, ...parts] = key.split("/"),
            name = parts.join("/");
          if (
            bucket === "avatars" ||
            parts[0] !== item.id ||
            books.some((x) => x.file_path === name || x.cover_path === name)
          )
            continue;
          const { error } = await db.storage.from(bucket).remove([name]);
          if (error) throw error;
        }
    }
    return;
  }
  const remap: Record<string, number[]> = args.includes("--confirm-page-map")
    ? JSON.parse(fs.readFileSync("comics-local/pages.json", "utf8"))
    : {};
  const pending = items.filter((i) => {
    const r = books.find((x) => x.id === i.id);
    assert(r);
    assert(
      !r.page_count ||
        r.page_count === i.pages ||
        (args.includes("--replace") && remap[i.id]?.length === r.page_count),
      "Migração de páginas necessária",
    );
    assert(!r.checksum || r.checksum === i.hash || args.includes("--replace"), "Use --replace");
    return !alreadyPublished(i, r, objects);
  });
  if (!pending.length) {
    console.log("Sem alterações");
    return;
  }
  assert(
    [env.STORAGE_BYTES, env.OBJECT_BYTES, env.ORG_USED_BYTES, env.EGRESS_LEFT_BYTES].every(
      (v) => v && /^\d+$/.test(v),
    ),
    "Informe cotas em bytes",
  );
  assert(
    capacity(
      pending,
      Number(env.STORAGE_BYTES),
      Number(env.OBJECT_BYTES),
      Math.max(used, Number(env.ORG_USED_BYTES)),
      Number(env.EGRESS_LEFT_BYTES),
    ),
    "Cotas ausentes ou insuficientes",
  );
  for (const item of pending) {
    async function put(bucket: string, hash: string, ext: string, mime: string) {
      const file = hash + ext,
        name = item.id + "/" + file,
        target = db.storage.from(bucket);
      if (!objects.has(bucket + "/" + name)) {
        const bytes = fs.readFileSync("comics-local/" + file);
        assert.equal(sha(bytes), hash);
        const { error } = await target.upload(name, bytes, { contentType: mime, upsert: false });
        if (error) throw error;
      }
      const { data, error } = await target.download(name);
      if (error) throw error;
      assert.equal(sha(new Uint8Array(await data.arrayBuffer())), hash);
      return name;
    }
    await put("comics", item.hash, ".cbz", "application/zip");
    await put("covers", item.coverHash, ".webp", "image/webp");
    await db
      .rpc("publish_edition", {
        book: item.id,
        previous_hash: books.find((r) => r.id === item.id)?.checksum ?? null,
        version_hash: item.hash,
        cover_hash: item.coverHash,
        bytes: item.size,
        pages: item.pages,
        page_map: remap[item.id] ?? null,
      })
      .throwOnError();
  }
}
