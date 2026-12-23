import { useState, useEffect } from "react";
import { Mail, ArrowRight, ShieldCheck, Check } from "lucide-react";
import { db, configured } from "../lib/db";
export function Logo() {
  return (
    <div className="logo">
      <img alt="" src={import.meta.env.BASE_URL + "icons/logo.svg"} />
      HQ <span>CLUB</span>
    </div>
  );
}
function Cosmos() {
  const rand = (n: number) => Math.abs(Math.sin(121 * n + 13) * 17331) % 1;
  return (
    <svg
      aria-hidden="true"
      className="cosmos"
      viewBox="0 0 800 960"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <radialGradient id="flare">
          <stop stopColor="#ffb061" />
          <stop offset=".47" stopColor="#d33927" />
          <stop offset=".76" stopColor="#611d22" />
          <stop offset="1" stopColor="#100f18" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="planet" x2=".15" y2="1">
          <stop stopColor="#070a11" />
          <stop offset=".68" stopColor="#130f17" />
          <stop offset=".94" stopColor="#44151b" />
          <stop offset="1" stopColor="#c04724" />
        </linearGradient>
        <linearGradient id="earth" x2=".1" y2="1">
          <stop stopColor="#ffdf94" />
          <stop offset=".013" stopColor="#cd522c" />
          <stop offset=".06" stopColor="#45202a" />
          <stop offset=".18" stopColor="#11101a" />
          <stop offset=".42" stopColor="#080a10" />
        </linearGradient>
        <pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.2" fill="#08090e" />
        </pattern>
        <filter id="grain">
          <feTurbulence type="fractalNoise" baseFrequency=".68" numOctaves="3" stitchTiles="stitch" />
        </filter>
      </defs>
      <rect width="800" height="960" fill="#0b0e16" />
      <circle cx="400" cy="402" r="550" fill="url(#flare)" />
      {Array.from({ length: 490 }, (_, i) => (
        <circle
          key={i}
          cx={rand(i) * 800}
          cy={rand(i + 845) * 750}
          r={rand(i + 500) * 1.4}
          fill="#ffedbd"
          opacity={rand(i + 12)}
        />
      ))}
      <g fill="none" stroke="#e4bd7c" opacity=".65">
        <circle cx="400" cy="365" r="298" />
        <circle cx="400" cy="365" r="308" strokeDasharray="1 8" strokeWidth="5" />
        <path d="M0 365H800M400 0V900M0 765L800 -35M0 -35L800 765" />
        <circle cx="400" cy="365" r="375" opacity=".5" />
      </g>
      <circle cx="400" cy="365" r="237" fill="url(#planet)" stroke="#f4b161" strokeWidth="2" />
      <circle cx="400" cy="365" r="236" fill="url(#dots)" opacity=".5" />
      <g stroke="#dfb573" fill="none">
        <path d="M400 0V465M307 365H493M400 300L465 365 400 430 335 365Z" />
        <circle cx="400" cy="365" r="42" />
        <circle cx="400" cy="365" r="28" strokeWidth="6" />
        <circle cx="400" cy="365" r="6" fill="#ffeab1" />
      </g>
      {Array.from({ length: 125 }, (_, i) => {
        const x = rand(i) * 800,
          y = rand(i + 500) * 430 + 270;
        return (
          <path
            key={i}
            transform={
              "translate(" +
              x +
              " " +
              y +
              ") rotate(" +
              rand(i + 3) * 180 +
              ") scale(" +
              (rand(i + 45) ** 4 * 2 + 0.08) +
              ")"
            }
            d="M-6 0L-3 -7 5 -4 9 2 2 5Z"
            fill="#100d15"
            stroke="#ad4d35"
            strokeWidth=".5"
          />
        );
      })}
      <circle cy="1465" cx="400" r="845" fill="url(#earth)" />
      <path fill="#ffedb5" d="M400 534L405 606 677 611 405 616 400 677 395 616 123 611 395 606Z" />
      <rect width="800" height="960" filter="url(#grain)" opacity=".105" />
    </svg>
  );
}
export function Login({ invalid }: { invalid: boolean }) {
  const [email, edit] = useState(""),
    [sent, set] = useState(false),
    [seconds, tick] = useState(0),
    [loading, wait] = useState(false);
  useEffect(() => {
    if (seconds) {
      const timer = setTimeout(() => tick(seconds - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [seconds]);
  return (
    <div className="login">
      <div className="poster">
        <Cosmos />
        <Logo />
        <div className="collection">
          <small>Volume 01 &nbsp; / &nbsp; Marvel</small>
          <h1>
            THE HICKMAN
            <br />
            <span>COLLECTION</span>
          </h1>
          <div className="rule" />
        </div>
      </div>
      <div className="access">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!configured || seconds) return;
            wait(true);
            try {
              await db.auth.signInWithOtp({
                email: email.trim(),
                options: {
                  shouldCreateUser: false,
                  emailRedirectTo: location.origin + import.meta.env.BASE_URL,
                },
              });
            } finally {
              wait(false);
              set(true);
              tick(60);
            }
          }}
        >
          <small>
            <span className="diamond" /> Clube de leitura
          </small>
          <h1>{sent ? "Confira seu e-mail" : "Entre no clube"}</h1>
          <p role="status">
            {sent
              ? "Se o endereço estiver autorizado, você receberá um link de acesso."
              : invalid
                ? "O link expirou ou é inválido. Solicite outro abaixo."
                : "Use o e-mail vinculado ao clube para receber seu link de acesso."}
          </p>
          <label htmlFor="email">E-mail</label>
          <div className="email">
            <Mail />
            <input
              autoComplete="email"
              type="email"
              placeholder="seu@email.com"
              id="email"
              required
              value={email}
              onChange={(e) => {
                edit(e.target.value);
                set(false);
              }}
            />
          </div>
          <button type="submit" className="primary" disabled={loading || !!seconds || !configured}>
            {seconds ? (
              <>
                <Check />
                Reenviar em {seconds}s
              </>
            ) : loading ? (
              "Enviando…"
            ) : (
              <>
                {sent ? "Reenviar link" : "Enviar link"}
                <ArrowRight />
              </>
            )}
          </button>
          {!configured && <p role="alert">Configure o Supabase para habilitar o envio.</p>}
          <footer>
            <ShieldCheck /> Acesso exclusivo para membros
          </footer>
        </form>
      </div>
    </div>
  );
}
