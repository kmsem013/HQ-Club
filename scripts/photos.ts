import sharp from "sharp";
import { homedir } from "node:os";
import { join } from "node:path";
for (const [name, file] of [
  ["Caroline", "Caroline.jpg"],
  ["Kaio", "Kaio.png"],
]) {
  const image = sharp(join(homedir(), "Downloads", file)).rotate();
  await image
    .resize(512, 512, { fit: "cover", position: "center" })
    .webp({ quality: 92 })
    .toFile("comics-local/" + name + ".webp");
  const check = await sharp("comics-local/" + name + ".webp").metadata();
  if (check.width !== 512 || check.height !== 512 || check.exif) throw Error("Avatar inválido");
  console.log(name, check.size ?? "WebP", check.width, check.height);
}
