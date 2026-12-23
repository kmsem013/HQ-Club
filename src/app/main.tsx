import "@fontsource-variable/inter/index.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "../styles/app.css";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { HashRouter, Routes, Route, NavLink, Navigate, useLocation } from "react-router-dom";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import {
  House,
  Route as JourneyIcon,
  LibraryBig,
  Users,
  MessageCircle,
  Notebook,
  UserRound,
  Ellipsis,
} from "lucide-react";
import { cache, clear, configured, db, load, logout, Context, refresh } from "../lib/db";
import { resume } from "../lib/progress";
import { Login, Logo } from "../features/Login";
import { Home, Club, Journey, Library, Details } from "../features/Catalog";
import { Profile } from "../features/Profile";
import { Journal } from "../features/Social";
import { Reader } from "../features/reader/Reader";
import { ParticipantAvatar } from "../components/Common";
const routes = [
  ["home", "Início", House, Home],
  ["journey", "Jornada", JourneyIcon, Journey],
  ["library", "Biblioteca", LibraryBig, Library],
  ["club", "Clube", Users, Club],
  ["discussions", "Discussões", MessageCircle, () => <Details discussion />],
  ["journal", "Meu diário", Notebook, Journal],
  ["profile", "Perfil", UserRound, Profile],
] as const;
function Private({ uid }: { uid: string }) {
  const { pathname } = useLocation();
  const [more, toggle] = useState(false);
  const q = useQuery({
    queryKey: ["club", uid],
    queryFn: () => load(uid),
    refetchInterval: 45000,
    retry: 1,
  });
  useEffect(() => {
    const sync = () => {
      resume(uid);
      void refresh();
    };
    resume(uid);
    window.addEventListener("online", sync);
    const channel = db
      .channel("club-" + uid)
      .on("postgres_changes", { event: "*", schema: "public" }, () => {
        void refresh();
        void cache.invalidateQueries({ queryKey: ["avatars"] });
      })
      .subscribe();
    return () => {
      window.removeEventListener("online", sync);
      void db.removeChannel(channel);
    };
  }, [uid]);
  useEffect(() => {
    toggle(false);
    window.scrollTo(0, 0);
  }, [pathname]);
  if (q.isPending) return <div className="skeleton">Carregando coleção…</div>;
  if (q.isError && !q.data)
    return (
      <section>
        Não foi possível carregar.{" "}
        <button type="button" onClick={() => q.refetch()}>
          Tentar novamente
        </button>
        <button type="button" onClick={logout}>
          Sair
        </button>
      </section>
    );
  if (!q.data)
    return (
      <section>
        Acesso restrito aos membros ativos.{" "}
        <button type="button" onClick={logout}>
          Sair
        </button>
      </section>
    );
  return (
    <Context.Provider value={q.data}>
      <aside>
        <Logo />
        <nav className={more ? "expanded" : ""}>
          {routes.map(([path, name, Icon], i) => (
            <NavLink className={i >= 4 ? "extra" : ""} key={path} to={"/" + path}>
              <Icon />
              {name}
            </NavLink>
          ))}
          <button type="button" className="more" aria-expanded={more} onClick={() => toggle(!more)}>
            <Ellipsis />
            Mais
          </button>
        </nav>
        <NavLink to="/profile">
          <ParticipantAvatar uid={uid} />
        </NavLink>
      </aside>
      <main>
        {q.data.people.length !== 3 && (
          <p role="alert">Configuração incompleta. São necessários três membros ativos.</p>
        )}
        {q.isError && <p role="alert">Conexão interrompida. Tentando sincronizar…</p>}
        <Routes>
          {routes.map(([path, , , Component]) => (
            <Route key={path} path={"/" + path} element={<Component />} />
          ))}
          <Route path="/comic/:id" element={<Details key={pathname} />} />
          <Route path="/discussions/:id" element={<Details discussion />} />
          <Route path="/reader/:id" element={<Reader key={pathname} />} />
          <Route path="*" element={<Navigate replace to="/home" />} />
        </Routes>
      </main>
    </Context.Provider>
  );
}
function App({ initial, invalid }: { initial: string; invalid: boolean }) {
  const [uid, set] = useState(initial),
    [message, show] = useState("");
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") clear();
      set(session?.user.id ?? "");
    });
    let timer: number;
    const notice = (e: Event) => {
      show((e as CustomEvent).detail);
      clearTimeout(timer);
      timer = window.setTimeout(() => show(""), 6000);
    };
    window.addEventListener("notice", notice);
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener("notice", notice);
    };
  }, []);
  return (
    <>
      {uid ? <Private key={uid} uid={uid} /> : <Login invalid={invalid} />}{" "}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </>
  );
}
async function start() {
  const url = new URL(location.href),
    token_hash = url.searchParams.get("token_hash"),
    code = url.searchParams.get("code");
  let invalid = url.searchParams.has("error") || url.hash.startsWith("#error");
  if (invalid || token_hash || code || url.hash.includes("access_token="))
    history.replaceState(null, "", url.pathname);
  if (configured && (token_hash || code)) {
    const { error } = token_hash
      ? await db.auth.verifyOtp({ type: "email", token_hash })
      : await db.auth.exchangeCodeForSession(code!);
    invalid = !!error;
  }
  const initial = configured ? ((await db.auth.getSession()).data.session?.user.id ?? "") : "";
  createRoot(document.getElementById("root")!).render(
    <QueryClientProvider client={cache}>
      <HashRouter>
        <App initial={initial} invalid={invalid} />
      </HashRouter>
    </QueryClientProvider>,
  );
}
void start();
