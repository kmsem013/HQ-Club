import { useEffect, useState } from "react";
import { Trophy, Lock, Download, Share2 } from "lucide-react";
import { cache, changePreferences, db, logout, notify, save, useClub } from "../lib/db";
import { ParticipantAvatar } from "../components/Common";
import { title } from "../lib/domain";
import { Meter } from "./Catalog";
async function avatar(file: File) {
  if (file.size > 12e6 || !/^image\/(jpeg|png|webp)$/.test(file.type)) throw Error();
  const img = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  const size = Math.min(img.width, img.height);
  canvas.width = canvas.height = 512;
  canvas
    .getContext("2d")!
    .drawImage(img, (img.width - size) / 2, (img.height - size) / 2, size, size, 0, 0, 512, 512);
  img.close();
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b?.type === "image/webp" ? resolve(b) : reject()), "image/webp", 0.9),
  );
}
export function Profile() {
  const c = useClub(),
    [busy, set] = useState(false);
  async function photo(file?: File) {
    set(true);
    try {
      const bucket = db.storage.from("avatars"),
        path = c.id + "/avatar.webp";
      const { error } = file
        ? await bucket.upload(path, await avatar(file), {
            upsert: true,
            contentType: "image/webp",
            cacheControl: "0",
          })
        : await bucket.remove([path]);
      if (error) throw error;
      await cache.invalidateQueries({ queryKey: ["avatars"] });
      if (
        await save(
          db
            .from("profiles")
            .update({ avatar_path: file ? path : null })
            .eq("user_id", c.id),
        )
      )
        notify("Foto atualizada");
    } catch {
      notify("Use uma imagem JPG, PNG ou WebP de até 12 MB e confira sua conexão.");
    } finally {
      set(false);
    }
  }
  return (
    <>
      <h1>Perfil</h1>
      <section>
        <ParticipantAvatar uid={c.id} />
        <div className="row">
          <label>
            Escolher foto
            <input
              type="file"
              disabled={busy}
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void photo(f);
                e.target.value = "";
              }}
            />
          </label>
          {c.me.avatar_path && (
            <button type="button" disabled={busy} onClick={() => photo()}>
              Remover foto
            </button>
          )}
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            if (
              await save(
                db
                  .from("profiles")
                  .update({ display_name: String(data.get("name")).trim(), color: data.get("color") })
                  .eq("user_id", c.id),
              )
            )
              notify("Perfil salvo");
          }}
        >
          <div className="row">
            <label>
              Nome
              <input
                maxLength={32}
                name="name"
                required
                pattern="[^@]+"
                defaultValue={c.me.display_name}
              />
            </label>
            <label>
              Cor
              <input type="color" name="color" defaultValue={c.me.color} />
            </label>
            <button type="submit">Salvar perfil</button>
          </div>
        </form>
        <Preferences />
        <button type="button" onClick={logout}>
          Sair da conta
        </button>
      </section>
      <h2>Conquistas</h2>
      <div className="badges">
        {c.badges.map((x) => (
          <section key={x.name} className={x.n === x.total ? "reading" : ""}>
            {x.n === x.total ? <Trophy /> : <Lock />}
            <Meter label={x.name} n={x.n} total={x.total} />
          </section>
        ))}
      </div>
      <Share />
    </>
  );
}
export function Preferences() {
  const { pref, id } = useClub();
  function change(value: object) {
    void changePreferences(id, value);
  }
  return (
    <div className="row">
      <select
        aria-label="Modo de leitura"
        value={pref.mode}
        onChange={(e) => change({ mode: e.target.value })}
      >
        <option value="single">Simples</option>
        <option value="double">Dupla</option>
        <option value="vertical">Vertical</option>
      </select>
      <select aria-label="Ajuste" value={pref.fit} onChange={(e) => change({ fit: e.target.value })}>
        <option value="width">Largura</option>
        <option value="height">Altura</option>
        <option value="original">Original</option>
      </select>
      <select
        aria-label="Direção"
        value={pref.direction}
        onChange={(e) => change({ direction: e.target.value })}
      >
        <option value="ltr">Esquerda → direita</option>
        <option value="rtl">Direita → esquerda</option>
      </select>
      <label>
        <input
          type="checkbox"
          checked={pref.spoiler_protection}
          onChange={() => change({ spoiler_protection: !pref.spoiler_protection })}
        />{" "}
        Proteger spoilers
      </label>
      <label>
        <input
          type="checkbox"
          checked={pref.keep_awake}
          onChange={() => change({ keep_awake: !pref.keep_awake })}
        />{" "}
        Manter tela ligada
      </label>
    </div>
  );
}
function Share() {
  const c = useClub(),
    [height, size] = useState(1920),
    [choice, choose] = useState("Meu progresso"),
    [photo, include] = useState(false),
    [url, preview] = useState(""),
    [file, set] = useState<File>();
  const choices = [
    "Meu progresso",
    "Progresso coletivo",
    ...c.books.filter((b) => c.done(b)).map(title),
    ...c.badges.filter((x) => x.n === x.total).map((x) => "Conquista · " + x.name),
    ...c.arcs
      .filter((a) => c.arc(a.id).every((b) => c.done(b)))
      .map((a) => "Ato concluído · " + a.title),
  ];
  const label = choices.includes(choice) ? choice : choices[0];
  const n = label === choices[1] ? c.group : c.read,
    total = c.books.length;
  const caption = label + " · " + n + " de " + total + " edições | HQ Club";
  useEffect(() => {
    let active = true,
      src = "";
    async function draw() {
      await document.fonts.ready;
      const art = document.createElement("canvas");
      art.width = 1080;
      art.height = height;
      const g = art.getContext("2d")!,
        y = height / 2;
      g.fillStyle = "#0B0D12";
      g.fillRect(0, 0, 1080, height);
      g.strokeStyle = "#D9BA79";
      g.textAlign = "center";
      for (const r of [320, 330, 490, 680, 700]) {
        g.globalAlpha = 0.3;
        g.beginPath();
        g.arc(540, y, r, 0, 2 * Math.PI);
        g.stroke();
      }
      g.globalAlpha = 1;
      g.fillStyle = "#D9BA79";
      g.font = '700 68px "Barlow Condensed", sans-serif';
      g.fillText("HQ CLUB", 540, 160);
      if (photo && c.me.avatar_path) {
        const { data, error } = await db.storage.from("avatars").download(c.me.avatar_path);
        if (error) throw error;
        const img = await createImageBitmap(data);
        g.save();
        g.beginPath();
        g.arc(540, y - 290, 85, 0, Math.PI * 2);
        g.clip();
        g.drawImage(img, 455, y - 375, 170, 170);
        g.restore();
        img.close();
      }
      g.font = "44px sans-serif";
      g.fillText(c.me.display_name, 540, y - 130, 860);
      g.fillStyle = "#F1F2F4";
      g.font = '700 82px "Barlow Condensed", sans-serif';
      g.fillText(label.toUpperCase(), 540, y, 940);
      g.font = '700 130px "Barlow Condensed", sans-serif';
      g.fillText(n + " / " + total, 540, y + 165);
      g.fillStyle = "#252B38";
      g.fillRect(160, y + 240, 760, 14);
      g.fillStyle = "#D9BA79";
      g.fillRect(160, y + 240, (760 * n) / total, 14);
      g.font = "32px sans-serif";
      g.fillText("THE HICKMAN COLLECTION", 540, height - 115);
      art.toBlob((b) => {
        if (b && active) {
          src = URL.createObjectURL(b);
          preview(src);
          set(new File([b], "hq-club.png", { type: "image/png" }));
        }
      });
    }
    preview("");
    set(undefined);
    void draw().catch(() => notify("Falha ao gerar a prévia."));
    return () => {
      active = false;
      if (src) URL.revokeObjectURL(src);
    };
  }, [height, label, n, total, photo, c.me.display_name, c.me.avatar_path]);
  return (
    <section>
      <h2>Compartilhar</h2>
      <div className="row">
        <select aria-label="Formato" value={height} onChange={(e) => size(+e.target.value)}>
          <option value="1920">Stories</option>
          <option value="1350">Feed</option>
        </select>
        <select aria-label="Conteúdo" value={label} onChange={(e) => choose(e.target.value)}>
          {choices.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        {c.me.avatar_path && (
          <label>
            <input type="checkbox" checked={photo} onChange={() => include(!photo)} /> Tenho
            consentimento para incluir minha foto
          </label>
        )}
      </div>
      {url && file && (
        <>
          <img className="preview" alt="Prévia do cartão" src={url} />
          <p>{caption}</p>
          <div className="row">
            {navigator.canShare?.({ files: [file] }) && (
              <button
                type="button"
                onClick={() =>
                  navigator
                    .share({ files: [file], text: caption })
                    .catch(() => notify("Use o download para publicar manualmente."))
                }
              >
                <Share2 />
                Compartilhar
              </button>
            )}
            <a className="primary" download={file.name} href={url}>
              <Download />
              Baixar PNG
            </a>
            <button
              type="button"
              onClick={() =>
                navigator.clipboard
                  .writeText(caption)
                  .then(() => notify("Legenda copiada"))
                  .catch(() => notify("Selecione e copie a legenda acima."))
              }
            >
              Copiar legenda
            </button>
          </div>
        </>
      )}
    </section>
  );
}
