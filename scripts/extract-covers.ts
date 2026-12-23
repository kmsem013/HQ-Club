import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { zipSync } from "fflate";
import sharp from "sharp";
import { XMLParser } from "fast-xml-parser";
import assert from "node:assert/strict";
export const natural = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });
export function metadata(xml: string) {
  assert(xml.length < 500000 && !/<!DOCTYPE/i.test(xml));
  const info = new XMLParser({ ignoreAttributes: false, processEntities: false }).parse(xml).ComicInfo;
  const pages = [info?.Pages?.Page].flat();
  return {
    front: Number(pages.find((p) => p?.["@_Type"] === "FrontCover")?.["@_Image"]),
    number: info?.Number,
    series: info?.Series,
  };
}
export function signature(b: Buffer) {
  if (b.readUInt32LE(0) === 0x04034b50) return "ZIP";
  if (b.subarray(0, 6).toString("hex") === "526172211a07") return b[6] === 1 ? "RAR5" : "RAR4";
  if (b.subarray(0, 5).toString() === "%PDF-") return "PDF";
  throw Error("Assinatura inválida");
}
const run = (bin: string, args: string[], maxBuffer = 2000000) =>
  execFileSync(bin, args, { maxBuffer, timeout: 90000, env: { ...process.env, LC_ALL: "C.UTF-8" } });
export async function convert(
  file: string,
  override?: number,
  lastPage?: number,
  webp?: { height: number; quality: number },
) {
  assert(fs.statSync(file).size <= 180e6);
  const format = signature(fs.readFileSync(file).subarray(0, 8));
  const images: { name: string; data: Buffer }[] = [];
  let front = 0,
    total = 0;
  if (format === "PDF") {
    const count = Number(
      run("pdfinfo", [file])
        .toString()
        .match(/Pages:\s+(\d+)/)?.[1],
    );
    assert(count > 0 && count <= 250);
    for (let i = 1; i <= count; i++) {
      const data = run(
        "pdftoppm",
        ["-f", String(i), "-l", String(i), "-singlefile", "-scale-to", "3000", "-png", file],
        32e6,
      );
      total += data.length;
      assert(total <= 180e6);
      images.push({ name: i + ".png", data });
    }
  } else {
    const list = run("bsdtar", ["-tvf", file]).toString().trimEnd().split("\n");
    assert(list.length <= 500);
    const files = list.map((line) => {
      const m = line.match(/^([-d])\S+\s+\d+\s+\S+\s+\S+\s+(\d+)\s+\S+\s+\d+\s+\S+\s+(.+)$/);
      assert(m && !/(^\/|\\|(^|\/)\.\.(\/|$))/.test(m[3]), "Entrada insegura " + line);
      const size = Number(m[2]);
      total += size;
      assert(size <= 32e6 && total <= 180e6);
      return { size, name: m[3] };
    });
    const raw = run("bsdtar", ["-xOf", file], 180e6);
    assert.equal(raw.length, total);
    let offset = 0;
    for (const { size, name } of files) {
      const data = raw.subarray(offset, offset + size);
      offset += size;
      if (/\.(jpg|jpeg|webp|png)$/i.test(name)) images.push({ name, data });
      if (/(^|\/)ComicInfo.xml$/i.test(name)) front = metadata(data.toString()).front;
    }
  }
  images.sort((a, b) => natural(a.name, b.name));
  if (lastPage) images.splice(lastPage);
  assert(
    images.length && images.length <= 250 && new Set(images.map((x) => x.name)).size === images.length,
  );
  const entries: Record<string, Uint8Array> = {};
  for (const [i, img] of images.entries()) {
    const source = sharp(img.data, { limitInputPixels: 32000000, failOn: "error" });
    const meta = await source.metadata();
    assert(["jpeg", "png", "webp"].includes(meta.format) && !meta.pages);
    if (webp) {
      entries[String(i + 1).padStart(4, "0") + ".webp"] = await source
        .rotate()
        .resize({ height: webp.height, withoutEnlargement: true })
        .webp({ quality: webp.quality })
        .toBuffer();
      continue;
    }
    await source.resize(2).toBuffer();
    entries[String(i + 1).padStart(4, "0") + "." + (meta.format === "jpeg" ? "jpg" : meta.format)] =
      img.data;
  }
  const cover = await sharp((images[override ?? front] ?? images[0]).data)
    .rotate()
    .resize(400)
    .webp()
    .toBuffer();
  return {
    format,
    cover,
    book: zipSync(entries, { level: 0, mtime: new Date(2000, 0, 1) }),
    pages: images.length,
  };
}
