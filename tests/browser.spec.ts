import { test, expect, type Page } from "@playwright/test";
import { expand, arcs } from "../scripts/validate-catalog";
import { fixtures } from "./fixtures";
import fs from "node:fs";
import os from "node:os";
import { createHash } from "node:crypto";
import sharp from "sharp";
const uid = "00000000-0000-4000-8000-000000000001";
let files: Awaited<ReturnType<typeof fixtures>>;
test.beforeAll(async () => {
  files = await fixtures(fs.mkdtempSync(os.tmpdir() + "/club-e2e-"));
});
async function setup(page: Page) {
  const members = ["Kaio", "Caroline", "Nayra"].map((display_name, i) => ({
    user_id: i ? String(i) : uid,
    display_name,
    active: true,
    color: "#D9BA79",
  }));
  const comics = expand().map((b, i) =>
    files[i]
      ? {
          ...b,
          file_path: String(i) + ".cbz",
          cover_path: String(i) + ".webp",
          checksum: createHash("sha256").update(files[i].book).digest("hex"),
          file_size: files[i].book.length,
          page_count: files[i].pages,
          availability: true,
        }
      : b,
  );
  const tables: Record<string, Record<string, unknown>[]> = {
    comics,
    arcs,
    profiles: members,
    club_members: members,
    reader_preferences: [
      {
        user_id: uid,
        mode: "single",
        fit: "height",
        zoom: 1,
        direction: "ltr",
        spoiler_protection: true,
      },
    ],
    reading_progress: [],
  };
  let expired = true;
  await page.routeWebSocket("wss://**", () => {});
  await page.route("https://yywpudrjkmcduomnnesd.supabase.co/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname,
      table = path.split("/").at(-1)!;
    const send = (json: unknown) => route.fulfill({ json });
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204 });
    if (path.endsWith("/verify"))
      return send({
        access_token: "test-only",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "test",
        user: { id: uid },
      });
    if (path.includes("/auth/")) return send({});
    if (path.includes("/sign/") && req.method() === "POST")
      return send({ signedURL: "/object/sign/comics/" + table + "?token=test" });
    if (path.includes("/storage/")) {
      if (req.method() !== "GET") return send({ Key: "avatar.webp", Id: "avatar" });
      if (table.endsWith(".cbz") && expired) {
        expired = false;
        return route.fulfill({ status: 403 });
      }
      const f = files[parseInt(table, 10)] ?? files[0];
      return route.fulfill({ body: Buffer.from(table.endsWith(".cbz") ? f.book : f.cover) });
    }
    tables[table] ??= [];
    const data = tables[table];
    if (req.method() === "GET") return send(data);
    const body = req.postDataJSON();
    if (table === "progress") {
      const rows = tables.reading_progress;
      let row = rows.find((r) => r.comic_id === body.book);
      if (!row) {
        row = { user_id: uid, comic_id: body.book, revision: 0, updated_at: "0" };
        rows.push(row);
      }
      Object.assign(row, {
        current_page: body.position_in_book,
        total_pages: 3,
        revision: Number(row.revision) + 1,
        status: body.action === "finish" ? "done" : "reading",
      });
      return send(row);
    }
    if (req.method() === "PATCH") Object.assign(data[0], body);
    else
      data.push({
        ...(table === "comments" ? { deleted: false } : {}),
        ...body,
        id: crypto.randomUUID(),
        user_id: uid,
        created_at: "0",
        updated_at: "0",
      });
    return send({});
  });
  page.on("pageerror", (err) => console.error(err.message));
  return tables;
}
for (const width of [360, 820, 1366])
  test("acesso e jornada " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await setup(page);
    await page.goto("./#/journey");
    await expect(page.getByRole("heading", { name: "Entre no clube" })).toBeVisible();
    await page.screenshot({ path: "/tmp/hq-login-" + width + ".png" });
    await page.fill("#email", "reader@example.test");
    await page.getByText("Enviar link").click();
    await expect(page.getByText("Confira seu e-mail")).toBeVisible();
    await page.goto("./?token_hash=fixture#/journey");
    await expect(page.getByText("Sua próxima leitura", { exact: false })).toBeVisible();
    await page.getByRole("link", { name: "Jornada", exact: true }).click();
    await page.reload();
    await expect(page.locator("summary")).toHaveCount(5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.getByRole("link", { name: "Biblioteca", exact: true }).click();
    await page.getByRole("searchbox").fill("Novos Vingadores #1");
    await page.getByLabel("Arquivo", { exact: true }).selectOption({ label: "Disponível" });
    await expect(page.locator(".shelf article")).toHaveCount(1);
  });
test("Kthoom, renovação, modos, diário, conclusão, perfil e PNG", async ({ page }) => {
  const t = await setup(page);
  await page.goto("./?token_hash=fixture");
  await page.getByText("Ler edição", { exact: true }).click();
  await expect(page.locator(".spread img")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText("2 / 3", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept("Marca de teste"));
  await page.getByLabel("Marcador", { exact: true }).click();
  await expect.poll(() => t.bookmarks?.[0]?.page).toBe(2);
  await page.getByLabel("Ampliar").click();
  await page.getByLabel("Preferências").click();
  for (const mode of ["double", "vertical", "single"]) {
    await page.getByLabel("Modo de leitura").selectOption(mode);
    await expect.poll(() => t.reader_preferences[0].mode).toBe(mode);
  }
  await page.getByLabel("Voltar à leitura").click();
  await expect.poll(() => t.reading_progress[0]?.current_page).toBe(2);
  await page.reload();
  await expect(page.getByText("2 / 3", { exact: true })).toBeVisible();
  await page.getByLabel("Próxima", { exact: true }).click();
  await page.getByText("Finalizar").click();
  await page.getByText("Confirmar conclusão").click();
  await expect(page.getByText("Leitura concluída")).toBeVisible();
  await page.getByLabel("5 estrelas").click();
  await page.locator("textarea").fill("nota privada");
  await page.getByText("Salvar nota").click();
  await expect.poll(() => t.notes?.[0]?.visibility).toBe("private");
  await page.locator(".drawer").getByText("Biblioteca").click();
  await page.getByText("Meu diário", { exact: true }).click();
  await expect(page.getByText("nota privada")).toBeVisible();
  await expect(page.getByText("Marca de teste", { exact: false })).toBeVisible();
  for (const format of ["JSON", "Markdown"]) {
    const downloaded = page.waitForEvent("download");
    await page.getByText("Exportar " + format).click();
    const text = fs.readFileSync(await (await downloaded).path(), "utf8");
    expect(text).toContain("nota privada");
    if (format === "JSON") expect(JSON.parse(text).bookmarks[0].page).toBe(2);
  }
  await page.getByText("Perfil", { exact: true }).click();
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "avatar.webp", mimeType: "image/webp", buffer: files[0].cover });
  await expect.poll(() => t.profiles[0].avatar_path).toBe(uid + "/avatar.webp");
  for (const h of [1920, 1350]) {
    await page.getByLabel("Formato").selectOption(String(h));
    await expect
      .poll(() =>
        page
          .locator(".preview")
          .evaluateAll((imgs) =>
            imgs.map((i) => [
              (i as HTMLImageElement).naturalWidth,
              (i as HTMLImageElement).naturalHeight,
            ]),
          ),
      )
      .toEqual([[1080, h]]);
    const dl = page.waitForEvent("download");
    await page.getByText("Baixar PNG").click();
    expect((await sharp(await (await dl).path()).metadata()).height).toBe(h);
  }
  await page.evaluate(() => localStorage.setItem("hq:logout-test", "test"));
  await page.getByText("Sair da conta").click();
  await expect(page.getByText("Entre no clube")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("hq:logout-test"))).toBeNull();
  expect(await cacheKeys(page)).toHaveLength(0);
});
for (const [i, name] of ["ZIP", "RAR4", "RAR5", "PDF"].entries())
  test("leitor " + name, async ({ page }) => {
    const t = await setup(page);
    await page.goto("./?token_hash=fixture");
    await page.locator("section.hero").waitFor();
    await page.evaluate((id) => {
      location.hash = "/reader/" + id;
    }, t.comics[i].id);
    await expect(page.locator(".spread img")).toBeVisible();
  });

test("comentário protegido, resposta, curtida e favorito", async ({ page }) => {
  const t = await setup(page);
  await page.goto("./?token_hash=fixture");
  await page.locator(".hero .cover").click();
  await page.getByText("Favorita", { exact: true }).click();
  await expect.poll(() => t.favorites?.length).toBe(1);
  await page.getByText("Possível spoiler · revelar").click();
  await page.locator("textarea").first().fill("Discussão de teste");
  await page.getByText("Contém spoiler").click();
  await page.getByText("Comentar", { exact: true }).click();
  await expect(page.getByText("Discussão de teste")).toBeHidden();
  await page.getByText("Possível spoiler · revelar").last().click();
  await expect(page.getByText("Discussão de teste")).toBeVisible();
  await page.getByText("♥ 0").click();
  await expect(page.getByText("♥ 1")).toBeVisible();
  await page.locator(".reply summary").click();
  await page.locator(".reply textarea").fill("Resposta de teste");
  await page.locator(".reply button[type=submit]").click();
  await expect(page.getByText("Resposta de teste")).toBeVisible();
});
test("arquivo inválido e retry", async ({ page }) => {
  const t = await setup(page);
  const hash = t.comics[0].checksum;
  t.comics[0].checksum = "invalid";
  await page.goto("./?token_hash=fixture");
  await page.getByText("Ler edição", { exact: true }).click();
  await expect(page.getByText("Tentar novamente")).toBeVisible();
  t.comics[0].checksum = hash;
  await page.reload();
  await expect(page.locator(".spread img")).toBeVisible();
});
test("não membro e ausência de dados", async ({ page }) => {
  const t = await setup(page);
  t.club_members = [];
  await page.goto("./?token_hash=fixture");
  await expect(page.getByText("Acesso restrito", { exact: false })).toBeVisible();
  await expect(page.locator(".hero")).toHaveCount(0);
});
if (process.env.CHECK_LOCAL_BOOK === "yes")
  test("validação local de um arquivo real sem artefatos", async ({ page }) => {
    const [item] = JSON.parse(fs.readFileSync("comics-local/inventory.json", "utf8"));
    const originals = files;
    files = [
      {
        ...originals[0],
        book: fs.readFileSync("comics-local/" + item.hash + ".cbz"),
        cover: fs.readFileSync("comics-local/" + item.coverHash + ".webp"),
        pages: item.pages,
      },
      ...originals.slice(1),
    ];
    await setup(page);
    await page.goto("./?token_hash=fixture");
    await expect(page.locator(".hero .cover img")).toBeVisible();
    await page.getByText("Ler edição", { exact: true }).click();
    await expect(page.locator(".spread img")).toBeVisible({ timeout: 20000 });
    await page.keyboard.press("ArrowRight");
    await expect(page.getByText("2 / " + item.pages, { exact: true })).toBeVisible();
    files = originals;
  });
test("cancelamento e nova tentativa sem rede", async ({ page }) => {
  await setup(page);
  await page.goto("./?token_hash=fixture");
  await page.route("**/object/sign/comics/**", (route) => route.abort("internetdisconnected"));
  await page.getByText("Ler edição", { exact: true }).click();
  await expect(page.getByText("Tentar novamente")).toBeVisible();
  await page.getByText("Cancelar").click();
  await expect(page.locator(".hero")).toBeVisible();
  await page.unroute("**/object/sign/comics/**");
  await page.getByText("Ler edição", { exact: true }).click();
  await expect(page.locator(".spread img")).toBeVisible();
});
test("arquivo grande bloqueado antes de obter URL", async ({ page }) => {
  const t = await setup(page);
  t.comics[0].file_size = 200000000;
  let signed = false;
  page.on("request", (r) => {
    if (r.url().includes("/sign/")) signed = true;
  });
  await page.goto("./?token_hash=fixture");
  await page.getByText("Ler edição", { exact: true }).click();
  await expect(page.getByText("Tentar novamente")).toBeVisible();
  expect(signed).toBe(false);
});

async function cacheKeys(page: Page) {
  return page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const req = indexedDB.open("hq-club-books");
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          const db = req.result;
          const keys = db.transaction("books").objectStore("books").getAllKeys();
          keys.onsuccess = () => {
            resolve(keys.result.map(String));
            db.close();
          };
        };
      }),
  );
}

test.describe("Toque", () => {
  test.use({ hasTouch: true });
  test("zonas, atalhos, discussão protegida e retomada sem novo download", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    const t = await setup(page);
    let downloads = 0;
    page.on("request", (r) => {
      if (r.method() === "GET" && r.url().includes(".cbz?")) downloads++;
    });
    await page.goto("./?token_hash=fixture");
    await page.getByText("Ler edição", { exact: true }).click();
    const counter = page.getByLabel("Ir para página", { exact: true });
    await expect(counter).toHaveText("1 / 3");
    await page.touchscreen.tap(330, 350);
    await expect(counter).toHaveText("2 / 3");
    await page.keyboard.press("Shift+Space");
    await expect(counter).toHaveText("1 / 3");
    await page.keyboard.press("End");
    await expect(counter).toHaveText("3 / 3");
    await page.getByText("Pré-carregar próxima edição").click();
    await expect(page.getByText("Próxima edição pronta")).toBeVisible();
    expect(await cacheKeys(page)).toHaveLength(2);
    await page.keyboard.press("Home");
    await counter.click();
    await page.getByRole("spinbutton").fill("2");
    await page.getByRole("button", { name: "Ir", exact: true }).click();
    await page.getByLabel(/Clube · 0/).click();
    await page.locator(".drawer summary").first().click();
    await page.getByPlaceholder("Escreva sua mensagem…").fill("Página dois");
    await page.getByText("Comentar", { exact: true }).click();
    await expect.poll(() => t.comments?.[0]?.page).toBe(2);
    await page.keyboard.press("Escape");
    const before = downloads;
    expect(before).toBeGreaterThan(0);
    await page.reload();
    await expect(page.locator(".spread img")).toBeVisible();
    expect(downloads).toBe(before);
  });
});
test("LRU mantém três HQs e exige autorização para reabrir", async ({ page }) => {
  const t = await setup(page);
  await page.goto("./?token_hash=fixture");
  await page.locator("section.hero").waitFor();
  for (const i of [0, 1, 2, 0, 3]) {
    await page.evaluate((id) => {
      location.hash = "/reader/" + id;
    }, t.comics[i].id);
    await expect(page.locator(".spread img").first()).toBeVisible();
    await page.getByLabel("Fechar", { exact: true }).click();
    await expect(page.locator(".stage")).toHaveCount(0);
  }
  expect((await cacheKeys(page)).sort()).toEqual(
    [0, 2, 3].map((i) => uid + ":" + t.comics[i].checksum).sort(),
  );
  await page.route("**/object/sign/comics/**", (route) =>
    route.fulfill({ status: 403, json: { message: "denied" } }),
  );
  await page.evaluate((id) => {
    location.hash = "/reader/" + id;
  }, t.comics[0].id);
  await expect(page.getByText("Tentar novamente")).toBeVisible();
});

test("deslocamento em dupla e contador sem spoilers", async ({ page }) => {
  const t = await setup(page);
  t.reader_preferences[0].mode = "double";
  t.reader_preferences[0].spoiler_protection = false;
  t.comments = [false, true].map((is_spoiler, i) => ({
    comic_id: t.comics[0].id,
    page: 2,
    id: String(i),
    user_id: uid,
    is_spoiler,
    body: "teste",
    updated_at: "0",
    created_at: "0",
  }));
  t.comment_reactions = [
    { comment_id: "0", user_id: "1" },
    { comment_id: "0", user_id: uid },
    { comment_id: "1", user_id: "2" },
  ];
  await page.goto("./?token_hash=fixture");
  await page.getByText("Ler edição", { exact: true }).click();
  await expect(page.getByLabel(/Clube · 1/)).toBeVisible();
  await page.keyboard.press("Space");
  await expect(page.locator(".spread img")).toHaveCount(2);
  await page.getByLabel("Preferências").click();
  await page.getByText("Ajustar deslocamento de página dupla").click();
  await expect(page.locator(".spread img")).toHaveCount(1);
  await expect(page.getByLabel("Ir para página")).toHaveText("3 / 3");
});

test.describe("Zoom e lupa mobile", () => {
  test.use({ hasTouch: true });
  test("duplo toque focal, pílula 1x, paisagem, lupa e sem refetch de zoom", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await setup(page);
    let prefPatches = 0;
    page.on("request", (r) => {
      if (r.method() === "PATCH" && r.url().includes("reader_preferences")) prefPatches++;
    });
    await page.goto("./?token_hash=fixture");
    await page.getByText("Ler edição", { exact: true }).click();
    await expect(page.locator(".spread img")).toBeVisible();

    // Double-tap near lower-right area zooms to 2,4x anchored without hitting Supabase
    await page.touchscreen.tap(270, 520);
    await page.touchscreen.tap(270, 520);
    const pill = page.getByLabel("Redefinir zoom para 100%");
    await expect(pill).toBeVisible();
    await expect(pill).toContainText("2,4×");
    const transform = await page.locator(".spread").evaluate((el) => getComputedStyle(el).transform);
    expect(transform).not.toBe("none");
    expect(prefPatches).toBe(0);

    // Second double-tap steps up to 3,4x
    await page.touchscreen.tap(270, 520);
    await page.touchscreen.tap(270, 520);
    await expect(pill).toContainText("3,4×");

    // Thumb tap on reset pill returns smoothly to 1x
    await pill.click();
    await expect(pill).toBeHidden();

    // Locked loupe mode opens lens and switches magnification
    await page.getByLabel("Lupa", { exact: true }).click();
    await expect(page.locator(".loupe-lens")).toBeVisible();
    await expect(page.locator(".loupe-badge")).toHaveText("2,8×");
    await page.getByRole("button", { name: "3,6×" }).click();
    await expect(page.locator(".loupe-badge")).toHaveText("3,6×");
    await page.getByLabel("Fechar lupa", { exact: true }).click();
    await expect(page.locator(".loupe-lens")).toHaveCount(0);

    // Compact landscape automatically uses full width for easier dialogue reading
    await page.setViewportSize({ width: 800, height: 360 });
    await expect
      .poll(() =>
        page
          .locator(".spread img")
          .first()
          .evaluate((img) => Math.round(img.getBoundingClientRect().width)),
      )
      .toBeGreaterThanOrEqual(790);

    // Mobile reading preferences persist locally and clear on logout
    await page.getByLabel("Preferências", { exact: true }).click();
    const landscapeCheck = page.getByLabel("Ajustar à largura na horizontal");
    await expect(landscapeCheck).toBeChecked();
    await landscapeCheck.uncheck();
    await expect
      .poll(() =>
        page
          .locator(".spread img")
          .first()
          .evaluate((img) => Math.round(img.getBoundingClientRect().width)),
      )
      .toBeLessThan(600);
  });
});
