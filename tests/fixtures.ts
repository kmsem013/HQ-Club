import { crc32 } from "node:zlib";
import sharp from "sharp";
import { zipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import fs from "node:fs";
import { convert } from "../scripts/extract-covers.ts";
function le(n: number, length = 4) {
  const b = Buffer.alloc(length);
  b.writeUIntLE(n >>> 0, 0, length);
  return b;
}
function vint(n: number): number[] {
  return n < 128 ? [n] : [(n & 127) | 128, ...vint(n >>> 7)];
}
function rar(data: Buffer, five: boolean) {
  const name = Buffer.from("001.png"),
    size = data.length;
  const block = (body: Buffer) => Buffer.concat([le(crc32(body)).subarray(0, five ? 4 : 2), body]);
  const header = (bytes: number[]) => block(Buffer.from([...vint(bytes.length), ...bytes]));
  const old = (type: number, flags: number, extra: Buffer) =>
    block(Buffer.concat([Buffer.from([type]), le(flags, 2), le(extra.length + 7, 2), extra]));
  return five
    ? Buffer.concat([
        Buffer.from("526172211a070100", "hex"),
        header([1, 0, 0]),
        header([
          2,
          2,
          ...vint(size),
          4,
          ...vint(size),
          0,
          ...le(crc32(data)),
          0,
          0,
          name.length,
          ...name,
        ]),
        data,
        header([5, 0, 0]),
      ])
    : Buffer.concat([
        Buffer.from("526172211a0700", "hex"),
        old(0x73, 0, Buffer.alloc(6)),
        old(
          0x74,
          0x8000,
          Buffer.concat([
            le(size),
            le(size),
            Buffer.from([2]),
            le(crc32(data)),
            le(0),
            Buffer.from([20, 48]),
            le(name.length, 2),
            le(32),
            name,
          ]),
        ),
        data,
        old(0x7b, 0, Buffer.alloc(0)),
      ]);
}
export async function fixtures(dir: string) {
  const png = await sharp({ create: { width: 400, height: 620, channels: 3, background: "#806322" } })
    .png()
    .toBuffer();
  const pdf = await PDFDocument.create();
  pdf.addPage([120, 180]).drawImage(await pdf.embedPng(png), { width: 120, height: 180 });
  const inputs = {
    ZIP: zipSync({ "01.png": png, "02.png": png, "03.png": png }),
    RAR4: rar(png, false),
    RAR5: rar(png, true),
    PDF: await pdf.save(),
  };
  return Promise.all(
    Object.entries(inputs).map(async ([name, bytes]) => {
      const path = dir + "/" + name;
      fs.writeFileSync(path, bytes);
      return convert(
        path,
        undefined,
        undefined,
        name === "RAR5" ? { height: 1800, quality: 82 } : undefined,
      );
    }),
  );
}
