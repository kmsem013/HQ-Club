import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { expand } from "./validate-catalog.ts";
import { convert } from "./extract-covers.ts";
const [, , cmd, ...args] = process.argv;
function option(name: string, fallback: number, min: number, max: number) {
  const i = args.findIndex((x) => x === name || x.startsWith(name + "="));
  if (i < 0) return fallback;
  const value = Number(args[i] === name ? args[i + 1] : args[i].slice(name.length + 1));
  assert(
    args.includes("--optimize-webp") && Number.isInteger(value) && value >= min && value <= max,
    "Opção inválida " + name,
  );
  return value;
}
const height = option("--max-height", 1800, 600, 6000),
  quality = option("--quality", 82, 1, 100);
const webp = args.includes("--optimize-webp") ? { height, quality } : undefined;
const rows = expand();
assert.deepEqual(rows, JSON.parse(fs.readFileSync("catalog/reading-order.json", "utf8")));
const map: Record<string, { file: string; cover?: number }> = fs.existsSync("comics-local/map.json")
  ? JSON.parse(fs.readFileSync("comics-local/map.json", "utf8"))
  : {};
export type Item = {
  id: string;
  arc: number;
  size: number;
  cover: number;
  pages: number;
  hash: string;
  format: string;
  coverHash: string;
};
export const sha = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
const items: Item[] = [],
  errors: string[] = [],
  missing: string[] = [];
const dry = args.includes("--dry-run");
const acts = args
  .find((x) => x.startsWith("--acts="))
  ?.slice(7)
  .split(",")
  .map(Number);
const selected = args
  .find((x) => x.startsWith("--ids="))
  ?.slice(6)
  .split(",");
for (const row of rows) {
  const { id, display_series: s, issue_number: n, arc_id: arc } = row;
  if (cmd === "validate" || (acts && !acts.includes(arc)) || (selected && !selected.includes(id)))
    continue;
  const base = s + "/" + s.replaceAll(" ", "_") + "_" + n.padStart(2, "0");
  const files = map[id]
    ? [map[id].file]
    : ["cbz", "cbr", "pdf"].map((ext) => base + "." + ext).filter((f) => fs.existsSync(f));
  if (!files.length) {
    missing.push(id);
    continue;
  }
  try {
    assert(files.length === 1, "Ambiguidade");
    assert(fs.statSync(files[0]).size <= 180e6);
    const source = sha(fs.readFileSync(files[0]));
    // The known 142-image edition contains a second story after the Marvel end card.
    const lastPage =
      id === "infinity-2013-001" &&
      source === "7615d0b88f6476da712273d79d3aa6202f5073f18f658bb449945a125616f6ee"
        ? 57
        : undefined;
    const { book, cover, format, pages } = await convert(
      path.resolve(files[0]),
      map[id]?.cover,
      lastPage,
      webp,
    );
    if (args.includes("--free-eligible") && book.length > 50e6) {
      console.log("Excluída por tamanho", id, book.length);
      continue;
    }
    const hash = sha(book),
      coverHash = sha(cover);
    assert(!items.some((x) => x.hash === hash), "Duplicata");
    items.push({ id, arc, size: book.length, cover: cover.length, pages, hash, format, coverHash });
    if (!dry && cmd !== "scan") {
      fs.writeFileSync("comics-local/" + hash + ".cbz", book);
      fs.writeFileSync("comics-local/" + coverHash + ".webp", cover);
    }
    console.log(id, format, pages, book.length);
  } catch (e) {
    errors.push(id + " " + String(e).slice(0, 180));
    console.error(errors.at(-1));
  }
}
console.log(
  rows.length,
  "registros",
  items.length,
  "arquivos",
  missing.length,
  "pendentes",
  errors.length,
  "erros",
);
if (errors.length) process.exitCode = 1;
if (cmd === "capacity" && !dry) {
  const sum = (list: Item[]) => list.reduce((a, x) => a + x.size, 0);
  const total = sum(items);
  const avatars = ["Kaio", "Caroline", "Nayra"]
    .map((x) => "comics-local/" + x + ".webp")
    .filter((f) => fs.existsSync(f))
    .reduce((a, f) => a + fs.statSync(f).size, 0);
  const batch = items.filter((i) => i.arc <= 2 && i.size <= 50e6);
  fs.writeFileSync("comics-local/inventory.json", JSON.stringify(items, null, 2));
  fs.writeFileSync(
    "docs/STORAGE_REPORT.md",
    `# Inventário local em bytes

HQs ${total}, maior ${Math.max(0, ...items.map((i) => i.size))}, capas ${items.reduce((a, i) => a + i.cover, 0)}, três leituras sem cache ${3 * total}. Atos I–II disponíveis ${sum(items.filter((x) => x.arc <= 2))}. Reserva para capas, avatares e margem 100000000. Objetos acima de 50 MB ${items.filter((i) => i.size > 50e6).length}. Plano, avatares e ocupação remotos não consultados. Referência https://supabase.com/pricing

Avatares locais ${avatars}. Ato I ${sum(items.filter((i) => i.arc === 1))}. Atos I e II com objetos de até 50 MB, ${batch.length} edições em ${sum(batch)} bytes, antes de capas e margem. A reserva de 100 MB é aplicada pelo importador além dos objetos medidos.

Pendentes ${missing.join(", ")}. Erros ${errors.join(", ") || "nenhum"}.

ID | Origem | Páginas | CBZ | WebP
---|---|---:|---:|---:
${items.map((x) => [x.id, x.format, x.pages, x.size, x.cover].join("|")).join("\n")}
`,
  );
}
if (
  (["import", "sync"].includes(cmd) || (cmd === "capacity" && args.includes("--remote"))) &&
  !errors.length
)
  await (await import("./sync-storage.ts")).sync(items, args);
