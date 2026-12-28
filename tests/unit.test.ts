import { test, expect } from "vitest";
import { expand } from "../scripts/validate-catalog.ts";
import { natural, metadata, signature } from "../scripts/extract-covers.ts";
import { database } from "../scripts/schema.ts";
import { metrics, pct, protect, status, type Data } from "../src/lib/domain";
import { fixtures } from "./fixtures.ts";
import { validate } from "../src/features/reader/adapter.ts";
import fs from "node:fs";
import os from "node:os";
test("ordem e arquivos", () => {
  const b = expand();
  expect(b.map((x) => x.reading_order)).toEqual(Array.from({ length: 93 }, (_, i) => i + 1));
  expect(new Set(b.map((x) => x.id)).size).toBe(93);
  expect([1, 2, 3, 4, 5].map((i) => b.filter((x) => x.arc_id === i).length)).toEqual([
    20, 21, 22, 20, 10,
  ]);
  expect(["10", "2"].sort(natural)).toEqual(["2", "10"]);
  expect(
    metadata('<ComicInfo><Pages><Page Image="3" Type="FrontCover"/></Pages></ComicInfo>').front,
  ).toBe(3);
  expect(() => signature(Buffer.from("blah"))).toThrow();
  expect(() => validate(new ArrayBuffer(100), 2)).toThrow();
});
test("interseção, marcos e reversão", () => {
  const members = ["a", "b", "c"].map((user_id) => ({ user_id }));
  const comics = expand();
  const d = {
    comics,
    arcs: [1, 2, 3, 4, 5].map((id) => ({ id })),
    profiles: members,
    club_members: members,
    reading_progress: members.map(({ user_id }, i) => ({
      user_id,
      comic_id: comics[i].id,
      status: "done",
    })),
  } as unknown as Data;
  expect(metrics(d, "a").group).toBe(0);
  expect(metrics(d, "a").badges[0].n).toBe(1);
  d.reading_progress = members.flatMap(({ user_id }) =>
    comics.map(({ id }) => ({ ...d.reading_progress[0], comic_id: id, user_id })),
  );
  expect(metrics(d, "a").badges.every((x) => x.n === x.total)).toBe(true);
  d.reading_progress.pop();
  expect(metrics(d, "a").group).toBe(92);
  expect(metrics(d, "a").badges.at(-1)?.n).toBe(92);
  expect(pct(1, 3)).toBe(33);
  expect(status()).toBe("Não iniciada");
  expect(protect(true, true)).toBe(true);
  expect(protect(true, false)).toBe(false);
  expect(protect(false, false)).toBe(true);
});
test("PDF, ZIP, RAR4, RAR5 sintéticos", async () => {
  const dir = fs.mkdtempSync(os.tmpdir() + "/club-");
  const files = await fixtures(dir);
  expect(files.map((x) => x.format)).toEqual(["ZIP", "RAR4", "RAR5", "PDF"]);
  for (const x of files) validate(Uint8Array.from(x.book).buffer, x.pages);
}, 30000);
test("RLS, autoria, revogação e revisão em PostgreSQL", async () => {
  const db = await database();
  const u = (n: number) => "00000000-0000-4000-8000-00000000000" + n;
  const run = async (sql: string) => (await db.query(sql)).rows;
  const as = async (n: number) =>
    db.exec("reset role;set role " + (n ? "authenticated" : "anon") + ";set test.uid='" + u(n) + "'");
  const id = expand()[0].id;
  await db.exec(
    [1, 2, 3, 4].map((n) => "insert into auth.users values('" + u(n) + "');").join("") +
      ["Kaio", "Caroline", "Nayra"]
        .map((name, i) => "insert into club_members values('" + u(i + 1) + "','" + name + "',true);")
        .join("") +
      "update comics set page_count=10;insert into storage.objects values('covers','x'),('comics','x');",
  );
  await as(0);
  await expect(run("select * from comics")).rejects.toThrow();
  expect(await run("select * from storage.objects")).toHaveLength(0);
  await as(4);
  expect(await run("select * from comics")).toHaveLength(0);
  await expect(run("insert into notes(comic_id,body) values('" + id + "','x')")).rejects.toThrow();
  for (const n of [1, 2, 3]) {
    await as(n);
    expect(await run("select * from comics")).toHaveLength(93);
    await run("insert into notes(comic_id,body) values('" + id + "','private'),('" + id + "','test')");
    await run("update notes set visibility='shared' where body='test'");
    await run("insert into storage.objects values('avatars','" + u(n) + "/avatar.webp')");
    await expect(run("insert into storage.objects values('comics','x')")).rejects.toThrow();
    await run("insert into bookmarks(comic_id,page,label) values('" + id + "',1,'x')");
    expect(await run("select * from bookmarks")).toHaveLength(1);
    await run("insert into comments(comic_id,body) values('" + id + "','text')");
    await run(
      "insert into comments(comic_id,body,parent_id) select '" +
        id +
        "','reply',id from comments where parent_id is null limit 1",
    );
    await expect(
      run(
        "insert into comments(comic_id,body,parent_id) select '" +
          id +
          "','reply',id from comments where parent_id is not null limit 1",
      ),
    ).rejects.toThrow();
    await run("select progress('" + id + "',0,'save',6)");
    await expect(run("select progress('" + id + "',0,'finish',10)")).rejects.toThrow(/conflict/);
    expect(await run("select (progress('" + id + "',1,'save',2)).furthest_page")).toEqual([
      { furthest_page: 6 },
    ]);
    await run("select progress('" + id + "',2,'finish',10)");
    expect(await run("select (progress('" + id + "',3,'save',1)).status")).toEqual([{ status: "done" }]);
  }
  expect(await run("select * from notes")).toHaveLength(4);
  for (const table of ["notes", "comments"]) {
    expect(
      await run("update " + table + " set body='bad' where user_id='" + u(1) + "' returning *"),
    ).toHaveLength(0);
    await expect(run("update " + table + " set user_id='" + u(2) + "'")).rejects.toThrow();
  }
  expect(await run("delete from notes where user_id='" + u(1) + "' returning *")).toHaveLength(0);
  expect(
    await run("delete from storage.objects where name='" + u(1) + "/avatar.webp' returning *"),
  ).toHaveLength(0);
  await db.exec("reset role;update club_members set active=false where user_id='" + u(3) + "'");
  await as(3);
  expect(await run("select * from notes")).toHaveLength(0);
  expect(await run("select * from storage.objects")).toHaveLength(0);
  const publish = "select publish_edition('" + id + "',null,repeat('a',64),repeat('b',64),5000,11,";
  await expect(run(publish + "null)")).rejects.toThrow();
  await db.exec("reset role");
  await expect(run(publish + "null)")).rejects.toThrow(/page map/);
  await run(publish + "array[2,3,4,5,6,7,8,9,10,11])");
  expect(await run("select distinct page from bookmarks")).toEqual([{ page: 2 }]);
  expect(await run("select distinct total_pages,revision from reading_progress")).toEqual([
    { total_pages: 11, revision: 5 },
  ]);
  await expect(run(publish + "null)")).rejects.toThrow(/conflict/);
  await db.close();
}, 30000);
test("capacidade falha fechada e respeita margem, limite de objeto e tráfego", async () => {
  const { capacity, alreadyPublished } = await import("../scripts/sync-storage.ts");
  const items = [
    { id: "a", hash: "1", coverHash: "2", pages: 20, format: "ZIP", size: 45e6, cover: 20000, arc: 1 },
  ];
  const row = { availability: true, checksum: "1", file_path: "a/1.cbz", cover_path: "a/2.webp" };
  const objects = new Map([
    ["comics/a/1.cbz", 45e6],
    ["covers/a/2.webp", 20000],
  ]);
  expect(alreadyPublished(items[0], row, objects)).toBe(true);
  expect(alreadyPublished({ ...items[0], hash: "3" }, row, objects)).toBe(false);
  objects.delete("covers/a/2.webp");
  expect(alreadyPublished(items[0], row, objects)).toBe(false);
  expect(capacity(items, 1e9, 50e6, 0, 5e9)).toBe(true);
  expect(capacity(items, 1e9, 40e6, 0, 5e9)).toBe(false);
  expect(capacity(items, 1e9, 50e6, 860e6, 5e9)).toBe(false);
  expect(capacity(items, 1e9, 50e6, NaN, 5e9)).toBe(false);
  expect(capacity(items, 1e9, 50e6, 0, 10e6)).toBe(false);
});

test("WebP opcional preserva ordem, proporções e originais", async () => {
  const { convert } = await import("../scripts/extract-covers.ts");
  const { unzipSync, zipSync } = await import("fflate");
  const { default: sharp } = await import("sharp");
  const file = fs.mkdtempSync(os.tmpdir() + "/hq-webp-") + "/test.cbz";
  const png = await sharp({ create: { width: 500, height: 1000, channels: 3, background: "red" } })
    .png()
    .toBuffer();
  const small = await sharp(png).resize(100).png().toBuffer();
  const source = zipSync({ "10.png": small, "2.png": png });
  fs.writeFileSync(file, source);
  const { book } = await convert(file, undefined, undefined, { height: 600, quality: 82 });
  const pages = unzipSync(book);
  expect(Object.keys(pages)).toEqual(["0001.webp", "0002.webp"]);
  expect(await sharp(pages["0001.webp"]).metadata()).toMatchObject({
    width: 300,
    height: 600,
    format: "webp",
  });
  expect((await sharp(pages["0002.webp"]).metadata()).height).toBe(200);
  expect(fs.readFileSync(file).equals(source)).toBe(true);
  expect(Object.keys(unzipSync((await convert(file)).book))).toEqual(["0001.png", "0002.png"]);
});

test("câmera focal, duplo toque, paisagem e lupa mobile", async () => {
  const {
    computeLoupe,
    doubleTapCamera,
    effectiveFitMode,
    initialCamera,
    nextDoubleTapZoom,
    panLimits,
    rubberBand,
    verticalZoomScroll,
    zoomAroundPoint,
  } = await import("../src/features/reader/viewport.ts");

  const phone = { w: 360, h: 800 };
  const page = { w: 360, h: 554 };

  // Double-tap cycle on compact mobile: 1 -> 2.4 -> 3.4 -> 1
  expect(nextDoubleTapZoom(1, 360)).toBe(2.4);
  expect(nextDoubleTapZoom(2.4, 360)).toBe(3.4);
  expect(nextDoubleTapZoom(3.4, 360)).toBe(1);

  // Focal pinch keeps the exact content point pinned under the fingers
  const startCam = { z: 1, x: 0, y: 0 };
  const focal = { x: 280, y: 520 };
  const pinched = zoomAroundPoint(startCam, focal, focal, 2.5, phone, page, false);
  const contentUxBefore = (focal.x - phone.w / 2 - startCam.x) / startCam.z;
  const contentUyBefore = (focal.y - phone.h / 2 - startCam.y) / startCam.z;
  const screenAfterX = phone.w / 2 + pinched.x + contentUxBefore * pinched.z;
  const screenAfterY = phone.h / 2 + pinched.y + contentUyBefore * pinched.z;
  expect(screenAfterX).toBeCloseTo(focal.x, 4);
  expect(screenAfterY).toBeCloseTo(focal.y, 4);

  // Double-tap near bottom-right balloon moves camera negatively to bring balloon toward center
  const tapped = doubleTapCamera(startCam, { x: 310, y: 600 }, phone, page, false);
  expect(tapped.z).toBe(2.4);
  expect(tapped.x).toBeLessThan(0);
  expect(tapped.y).toBeLessThan(0);
  const lim = panLimits(phone, page, tapped.z);
  expect(Math.abs(tapped.x)).toBeLessThanOrEqual(lim.x + 0.001);
  expect(Math.abs(tapped.y)).toBeLessThanOrEqual(lim.y + 0.001);

  // Landscape mobile auto-width aligns initial camera to top of page
  const landscape = { w: 800, h: 360 };
  expect(effectiveFitMode("height", landscape, true)).toBe("width");
  expect(effectiveFitMode("height", landscape, false)).toBe("height");
  expect(effectiveFitMode("height", { w: 1280, h: 720 }, true)).toBe("height");
  const initLand = initialCamera(landscape, { w: 800, h: 1200 }, 1, false);
  expect(initLand.y).toBeCloseTo((1200 - 360) / 2, 4);

  // Vertical scroll focal zoom keeps point stable
  const scrolled = verticalZoomScroll(0, 400, { x: 180, y: 300 }, 1, 2);
  expect(scrolled.x).toBe(180);
  expect(scrolled.y).toBe(1100);

  // Rubber-band is monotonic and bounded
  expect(Math.abs(rubberBand(-100, 96))).toBeLessThan(96);
  expect(rubberBand(80)).toBeGreaterThan(0);

  // Loupe stays inside screen and flips below when finger is near top edge
  const imgRect = { left: 0, top: 123, width: 360, height: 554 };
  const midLoupe = computeLoupe({ x: 180, y: 460 }, imgRect, phone, 2.8);
  expect(midLoupe.placedBelow).toBe(false);
  expect(midLoupe.lensTop + midLoupe.lensH).toBeLessThan(460);
  expect(midLoupe.lensLeft).toBeGreaterThanOrEqual(12);
  expect(midLoupe.lensLeft + midLoupe.lensW).toBeLessThanOrEqual(phone.w - 12);

  const topLoupe = computeLoupe({ x: 340, y: 140 }, imgRect, phone, 2.8);
  expect(topLoupe.placedBelow).toBe(true);
  expect(topLoupe.lensTop).toBeGreaterThan(140);
  expect(topLoupe.lensLeft + topLoupe.lensW).toBeLessThanOrEqual(phone.w - 12);
});
