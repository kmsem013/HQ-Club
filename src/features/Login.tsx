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
        {/* Incursão Marvel: brilho carmesim + dourado */}
        <radialGradient id="flare" cx="50%" cy="42%" r="62%">
          <stop offset="0" stopColor="#ffe194" stopOpacity=".95" />
          <stop offset=".24" stopColor="#ed1d24" stopOpacity=".85" />
          <stop offset=".55" stopColor="#7a111a" stopOpacity=".6" />
          <stop offset=".85" stopColor="#170d16" stopOpacity=".25" />
          <stop offset="1" stopColor="#070910" stopOpacity="0" />
        </radialGradient>

        {/* Choque de Incursão entre as duas Terras */}
        <radialGradient id="incursionCore" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fff7d6" />
          <stop offset=".25" stopColor="#ffbe55" stopOpacity=".9" />
          <stop offset=".55" stopColor="#ed1d24" stopOpacity=".55" />
          <stop offset="1" stopColor="#ed1d24" stopOpacity="0" />
        </radialGradient>

        {/* Terra-1610 (Planeta superior em colisão) */}
        <linearGradient id="planet" x1=".15" y1="0" x2=".2" y2="1">
          <stop offset="0" stopColor="#060810" />
          <stop offset=".58" stopColor="#110d18" />
          <stop offset=".86" stopColor="#5c1018" />
          <stop offset=".97" stopColor="#ed1d24" />
          <stop offset="1" stopColor="#ffd17a" />
        </linearGradient>

        {/* Terra-616 (Horizonte inferior) */}
        <linearGradient id="earth" x1=".1" y1="0" x2=".15" y2="1">
          <stop offset="0" stopColor="#fff1bf" />
          <stop offset=".014" stopColor="#ed1d24" />
          <stop offset=".055" stopColor="#4c1320" />
          <stop offset=".16" stopColor="#100f1a" />
          <stop offset=".4" stopColor="#070910" />
        </linearGradient>

        {/* Gradiente metálico dourado/carmesim para o emblema dos Vingadores */}
        <linearGradient id="avengersGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff3c4" />
          <stop offset=".45" stopColor="#e4bd7c" />
          <stop offset="1" stopColor="#b8762c" />
        </linearGradient>

        {/* Retícula Ben-Day clássica de HQ */}
        <pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.25" fill="#07080d" />
          <circle cx="5" cy="5" r="0.9" fill="#07080d" />
        </pattern>

        {/* Grade hexagonal de Battleworld (Guerras Secretas) */}
        <pattern id="battleworldHex" width="28" height="48.5" patternUnits="userSpaceOnUse">
          <path
            d="M14 0L28 8.08V24.25L14 32.33L0 24.25V8.08ZM14 32.33L28 40.41V48.5M0 40.41L14 32.33"
            fill="none"
            stroke="#e4bd7c"
            strokeWidth=".65"
            opacity=".24"
          />
        </pattern>

        <clipPath id="upperPlanetClip">
          <circle cx="400" cy="318" r="206" />
        </clipPath>

        <filter id="grain">
          <feTurbulence type="fractalNoise" baseFrequency=".68" numOctaves="3" stitchTiles="stitch" />
        </filter>
      </defs>

      {/* Fundo cósmico profundo */}
      <rect width="800" height="960" fill="#070910" />
      <circle cx="400" cy="390" r="560" fill="url(#flare)" />

      {/* Campo de estrelas */}
      {Array.from({ length: 460 }, (_, i) => (
        <circle
          key={i}
          cx={rand(i) * 800}
          cy={rand(i + 845) * 760}
          r={rand(i + 500) * 1.45}
          fill={i % 9 === 0 ? "#ff8b7b" : "#ffedbd"}
          opacity={rand(i + 12) * 0.9}
        />
      ))}

      {/* Geometria Sagrada / Diagrama Multiversal (estilo Jonathan Hickman) */}
      <g fill="none" stroke="#e4bd7c">
        <circle cx="400" cy="318" r="274" opacity=".42" strokeWidth="1" />
        <circle cx="400" cy="318" r="286" strokeDasharray="2 9" strokeWidth="4" opacity=".55" />
        <circle cx="400" cy="318" r="348" opacity=".28" strokeWidth="1" />
        <circle cx="400" cy="318" r="358" strokeDasharray="16 8 2 8" opacity=".35" strokeWidth="1.2" />
        {/* Eixos de incursão */}
        <path d="M0 318H800M400 0V920M40 678L760 -42M40 -42L760 678" opacity=".28" strokeWidth="1" />
        {/* 6 Nós das Joias / Illuminati no anel orbital */}
        {[0, 60, 120, 180, 240, 300].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const nx = 400 + Math.cos(rad) * 274;
          const ny = 318 + Math.sin(rad) * 274;
          return (
            <g key={deg} transform={`translate(${nx} ${ny}) rotate(45)`}>
              <rect x="-4" y="-4" width="8" height="8" fill="#0b0e16" stroke="#e4bd7c" strokeWidth="1.4" />
              <rect x="-1.5" y="-1.5" width="3" height="3" fill="#ed1d24" />
            </g>
          );
        })}
      </g>

      {/* Terra Superior em Incursão (Terra-1610 / Battleworld) */}
      <circle cx="400" cy="318" r="207" fill="url(#planet)" stroke="#f4b161" strokeWidth="2" />
      <g clipPath="url(#upperPlanetClip)">
        <rect x="190" y="108" width="420" height="420" fill="url(#battleworldHex)" />
        <circle cx="400" cy="318" r="207" fill="url(#dots)" opacity=".55" />
        {/* Fissura de Battleworld / Incursão */}
        <path
          d="M250 455 L325 412 L365 426 L418 386 L462 408 L545 360"
          fill="none"
          stroke="#ed1d24"
          strokeWidth="2.5"
          opacity=".65"
        />
        <path
          d="M250 455 L325 412 L365 426 L418 386 L462 408 L545 360"
          fill="none"
          stroke="#ffe5a3"
          strokeWidth=".9"
          opacity=".85"
        />
      </g>

      {/* Anéis internos + Emblema Monumental dos Vingadores (Hickman Era) */}
      <g stroke="#dfb573" fill="none">
        <path d="M400 72V495M255 318H545" opacity=".45" />
        <path d="M400 226L492 318L400 410L308 318Z" opacity=".55" />
        <circle cx="400" cy="318" r="96" opacity=".4" />
      </g>

      <g id="avengers-crest" transform="translate(400, 318)">
        {/* Halo vermelho sutil atrás do emblema */}
        <circle cx="0" cy="0" r="76" fill="#ed1d24" opacity=".16" />
        {/* Anel dos Vingadores */}
        <path
          d="M 52 -42 A 67 67 0 1 0 58 34"
          fill="none"
          stroke="url(#avengersGold)"
          strokeWidth="9"
          strokeLinecap="butt"
        />
        <path
          d="M 52 -42 A 67 67 0 1 0 58 34"
          fill="none"
          stroke="#ed1d24"
          strokeWidth="2"
          opacity=".85"
        />
        {/* Letra "A" icônica dos Vingadores com barra em seta */}
        <path
          d="M 12 -84 L -48 64 L -26 64 L -12 28 L 26 28 L 16 42 L 54 17 L 16 -8 L 26 6 L -3 6 L 14 -38 L 28 64 L 50 64 Z"
          fill="url(#avengersGold)"
          stroke="#070910"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {/* Filete vermelho Marvel no interior do "A" */}
        <path
          d="M 12 -66 L -36 56 M 14 -38 L 36 56"
          fill="none"
          stroke="#ed1d24"
          strokeWidth="1.6"
          opacity=".75"
        />
      </g>

      {/* Fragmentos planetários e destroços de Guerras Secretas */}
      {Array.from({ length: 130 }, (_, i) => {
        const x = rand(i) * 800,
          y = rand(i + 500) * 440 + 250;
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
              (rand(i + 45) ** 4 * 2.1 + 0.08) +
              ")"
            }
            d="M-6 0L-3 -7 5 -4 9 2 2 5Z"
            fill="#100d15"
            stroke={i % 3 === 0 ? "#ed1d24" : "#ad4d35"}
            strokeWidth=".55"
          />
        );
      })}

      {/* Terra-616 no horizonte inferior */}
      <circle cy="1435" cx="400" r="845" fill="url(#earth)" />
      <circle cy="1435" cx="400" r="845" fill="url(#dots)" opacity=".28" />

      {/* Clarão de Incursão no ponto de colisão entre os dois mundos */}
      <circle cx="400" cy="590" r="175" fill="url(#incursionCore)" />
      <path
        fill="#fff1bf"
        d="M400 508L406 584 690 590 406 596 400 672 394 596 110 590 394 584Z"
      />
      <path
        fill="#ed1d24"
        opacity=".65"
        d="M400 546L403 587 490 590 403 593 400 634 397 593 310 590 397 587Z"
      />

      {/* Micro-marcações editoriais Hickman / Marvel (fora das áreas de texto) */}
      <g
        fill="#e4bd7c"
        opacity=".48"
        fontFamily="monospace"
        fontSize="9.5"
        letterSpacing="2.4"
      >
        <text x="688" y="290" textAnchor="end">EARTH-1610</text>
        <text x="688" y="306" textAnchor="end" fill="#ed1d24" opacity=".85">INCURSION</text>
        <text x="688" y="616" textAnchor="end">{"EARTH-616 // BATTLEWORLD"}</text>
      </g>

      {/* Textura de impressão em papel HQ */}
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
          <h1 aria-label="Guerras Secretas" style={{ margin: 0 }}>
            <svg
              viewBox="0 0 460 132"
              role="img"
              aria-hidden="true"
              style={{ width: "100%", maxWidth: 420, height: "auto", display: "block", overflow: "visible" }}
            >
              <defs>
                {/* Brilho metálico dourado clássico de Guerras Secretas */}
                <linearGradient id="swGold" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#fff8dc" />
                  <stop offset=".38" stopColor="#f2cc7e" />
                  <stop offset=".62" stopColor="#b97828" />
                  <stop offset=".85" stopColor="#f5d58c" />
                  <stop offset="1" stopColor="#fff1bf" />
                </linearGradient>

                {/* Placa escura estilo Battleworld */}
                <linearGradient id="swPlate" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#1b0910" />
                  <stop offset=".55" stopColor="#0b0d16" />
                  <stop offset="1" stopColor="#260b14" />
                </linearGradient>

                {/* Retícula Ben-Day sutil */}
                <pattern id="swDots" width="5" height="5" patternUnits="userSpaceOnUse">
                  <circle cx="2" cy="2" r="1" fill="#ed1d24" opacity=".28" />
                </pattern>
              </defs>

              {/* Sombra 3D em bloco vermelho Marvel + nanquim para "GUERRAS" */}
              <text
                x="5"
                y="56"
                fontFamily="Impact, 'Arial Narrow', 'Bebas Neue', sans-serif"
                fontWeight="900"
                fontSize="58"
                letterSpacing="4.5"
                fill="#070910"
              >
                GUERRAS
              </text>
              <text
                x="3"
                y="54"
                fontFamily="Impact, 'Arial Narrow', 'Bebas Neue', sans-serif"
                fontWeight="900"
                fontSize="58"
                letterSpacing="4.5"
                fill="#ed1d24"
              >
                GUERRAS
              </text>
              <text
                x="0"
                y="51"
                fontFamily="Impact, 'Arial Narrow', 'Bebas Neue', sans-serif"
                fontWeight="900"
                fontSize="58"
                letterSpacing="4.5"
                fill="url(#swGold)"
                stroke="#070910"
                strokeWidth="2.4"
                paintOrder="stroke"
              >
                GUERRAS
              </text>

              {/* Placa chanfrada Battleworld para "SECRETAS" */}
              <g transform="translate(0, 66)">
                <polygon
                  points="10,4 450,4 458,12 458,56 446,64 4,64 4,14"
                  fill="#070910"
                  transform="translate(4, 4)"
                />
                <polygon
                  points="10,0 448,0 456,10 456,54 444,60 0,60 0,10"
                  fill="url(#swPlate)"
                  stroke="#e4bd7c"
                  strokeWidth="2"
                />
                <polygon
                  points="10,0 448,0 456,10 456,54 444,60 0,60 0,10"
                  fill="url(#swDots)"
                />
                {/* Barra lateral vermelha Marvel */}
                <polygon points="0,10 10,0 14,0 14,60 0,60" fill="#ed1d24" />
                {/* Fissura de Incursão atravessando a placa */}
                <path
                  d="M20 46 L142 36 L176 42 L265 24 L310 30 L438 14"
                  fill="none"
                  stroke="#ed1d24"
                  strokeWidth="2.2"
                  opacity=".75"
                />
                <path
                  d="M20 46 L142 36 L176 42 L265 24 L310 30 L438 14"
                  fill="none"
                  stroke="#ffe699"
                  strokeWidth=".8"
                  opacity=".85"
                />

                {/* Texto "SECRETAS" */}
                <text
                  x="232"
                  y="47"
                  textAnchor="middle"
                  fontFamily="Impact, 'Arial Narrow', 'Bebas Neue', sans-serif"
                  fontWeight="900"
                  fontSize="44"
                  letterSpacing="8"
                  fill="#ed1d24"
                  transform="translate(2.5, 2.5)"
                >
                  SECRETAS
                </text>
                <text
                  x="232"
                  y="47"
                  textAnchor="middle"
                  fontFamily="Impact, 'Arial Narrow', 'Bebas Neue', sans-serif"
                  fontWeight="900"
                  fontSize="44"
                  letterSpacing="8"
                  fill="#ffffff"
                  stroke="#070910"
                  strokeWidth="2"
                  paintOrder="stroke"
                >
                  SECRETAS
                </text>
              </g>
            </svg>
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
