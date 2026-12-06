import fs from "node:fs";
import path from "node:path";

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function hasWorkshopArtwork(baseRoot) {
  try {
    const file = path.join(baseRoot, "maintenance", "workshop.jpg");
    return fs.existsSync(file) && fs.statSync(file).size > 0;
  } catch {
    return false;
  }
}

export function renderMaintenancePage(state = {}, baseRoot = process.cwd()) {
  const initialJson = JSON.stringify({
    active: state.active !== false,
    reason: state.reason || "A kliens és a szerver éppen frissül. Kis türelmet!",
    reasonEn: state.reasonEn || "Client and server are currently updating. Back in a moment!",
    step: state.step || "",
    progress: Number.isFinite(Number(state.progress)) ? Number(state.progress) : null,
    startedAt: state.startedAt || Date.now(),
  }).replaceAll("<", "\\u003c");

  const hasArt = hasWorkshopArtwork(baseRoot);
  const stepText = escapeHtml(state.step || "Kliens fájlok és modok összerakása...");

  return `<!doctype html>
<html lang="hu">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>Pokemon Forever · Karbantartás</title>
  <meta name="theme-color" content="#1b2850" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
  <style>
    :root {
      --bg-deep: #111936;
      --bg-mid: #1b2850;
      --card: rgba(20, 30, 62, 0.88);
      --border: rgba(255, 214, 102, 0.28);
      --gold: #ffd447;
      --amber: #ff9f43;
      --cyan: #5ce1e6;
      --mint: #6ef3a5;
      --text: #f7f4eb;
      --muted: #b6c2e2;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      min-height: 100%;
      font-family: "M PLUS Rounded 1c", "Nunito", "Segoe UI", system-ui, -apple-system, sans-serif;
      color: var(--text);
      background:
        radial-gradient(circle at 18% 18%, rgba(255, 212, 71, 0.14), transparent 36%),
        radial-gradient(circle at 82% 20%, rgba(92, 225, 230, 0.14), transparent 38%),
        radial-gradient(circle at 50% 100%, rgba(255, 159, 67, 0.12), transparent 50%),
        linear-gradient(160deg, var(--bg-deep) 0%, var(--bg-mid) 55%, #162144 100%);
      display: grid;
      place-items: center;
      padding: 20px;
      overflow-x: hidden;
    }
    .shell {
      width: min(860px, 100%);
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 26px;
      box-shadow: 0 24px 70px rgba(4, 9, 24, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.08);
      backdrop-filter: blur(12px);
      overflow: hidden;
      position: relative;
    }
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 16px 24px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      background: rgba(11, 17, 38, 0.45);
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 800;
      letter-spacing: 0.02em;
      font-size: 1.05rem;
    }
    .pokeball-dot {
      width: 24px;
      height: 24px;
      border-radius: 50%;
      background: linear-gradient(#ff595e 0 46%, #18203a 46% 54%, #f7f4eb 54% 100%);
      border: 2px solid #f7f4eb;
      position: relative;
      animation: spinSlow 6s linear infinite;
      flex: none;
    }
    .pokeball-dot::after {
      content: "";
      position: absolute;
      inset: 6px;
      border-radius: 50%;
      background: #f7f4eb;
      border: 2px solid #18203a;
    }
    .controls {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 700;
      background: rgba(255, 212, 71, 0.14);
      border: 1px solid rgba(255, 212, 71, 0.35);
      color: var(--gold);
    }
    .pulse {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--gold);
      box-shadow: 0 0 10px var(--gold);
      animation: pulse 1.4s ease-in-out infinite;
    }
    .lang-btn {
      appearance: none;
      border: 1px solid rgba(255, 255, 255, 0.18);
      background: rgba(255, 255, 255, 0.06);
      color: var(--text);
      border-radius: 999px;
      padding: 5px 11px;
      font-size: 0.78rem;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    .lang-btn:hover {
      background: rgba(255, 255, 255, 0.14);
      border-color: rgba(255, 212, 71, 0.5);
    }
    .stage {
      position: relative;
      margin: 18px 22px 0;
      border-radius: 20px;
      overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.1);
      background: radial-gradient(circle at 50% 45%, #24366e 0%, #141d3f 85%);
      aspect-ratio: 16 / 9;
      display: grid;
      place-items: center;
    }
    .stage img.hero {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .svg-fallback {
      width: 100%;
      height: 100%;
      display: block;
    }
    .spark-layer {
      pointer-events: none;
      position: absolute;
      inset: 0;
      overflow: hidden;
    }
    .spark {
      position: absolute;
      font-size: 1.15rem;
      opacity: 0;
      animation: floatSpark 2.6s ease-in-out infinite;
      filter: drop-shadow(0 2px 6px rgba(255, 212, 71, 0.7));
    }
    .spark.s1 { left: 26%; top: 28%; animation-delay: 0s; }
    .spark.s2 { left: 49%; top: 20%; animation-delay: 0.7s; }
    .spark.s3 { left: 71%; top: 27%; animation-delay: 1.4s; }
    .spark.s4 { left: 38%; top: 62%; animation-delay: 1.9s; }
    .hammer-badge {
      position: absolute;
      bottom: 12px;
      left: 14px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      border-radius: 999px;
      background: rgba(12, 18, 40, 0.78);
      border: 1px solid rgba(255, 212, 71, 0.35);
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--gold);
      backdrop-filter: blur(6px);
    }
    .hammer-icon {
      display: inline-block;
      transform-origin: 75% 80%;
      animation: hammerTap 0.75s ease-in-out infinite;
    }
    .body {
      padding: 20px 26px 26px;
      text-align: center;
    }
    h1 {
      margin: 0 0 8px;
      font-size: clamp(1.35rem, 2.8vw, 1.85rem);
      font-weight: 900;
      letter-spacing: -0.01em;
      color: #fff;
    }
    .subtitle {
      margin: 0 auto 18px;
      max-width: 60ch;
      color: var(--muted);
      font-size: 0.98rem;
      line-height: 1.5;
    }
    .status-card {
      background: rgba(11, 17, 38, 0.55);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 16px;
      padding: 14px 18px;
      display: grid;
      gap: 10px;
      text-align: left;
    }
    .status-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px 16px;
      font-size: 0.9rem;
    }
    .step-label {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      font-weight: 700;
      color: var(--text);
    }
    .gear {
      display: inline-block;
      animation: spinSlow 4s linear infinite;
      color: var(--cyan);
    }
    .meta {
      font-size: 0.82rem;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
    }
    .bar {
      height: 10px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      overflow: hidden;
      position: relative;
    }
    .bar > i {
      display: block;
      height: 100%;
      width: 45%;
      border-radius: 999px;
      background: linear-gradient(90deg, var(--gold), var(--amber), var(--cyan));
      transition: width 0.35s ease;
    }
    .bar.indeterminate > i {
      width: 38%;
      animation: slideBar 1.7s ease-in-out infinite;
    }
    .footer-row {
      margin-top: 14px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 0.82rem;
      color: var(--muted);
    }
    .retry-btn {
      appearance: none;
      border: 1px solid rgba(255, 212, 71, 0.45);
      background: linear-gradient(135deg, rgba(255, 212, 71, 0.2), rgba(255, 159, 67, 0.16));
      color: var(--gold);
      border-radius: 999px;
      padding: 6px 14px;
      font-size: 0.82rem;
      font-weight: 800;
      cursor: pointer;
    }
    .retry-btn:hover {
      background: linear-gradient(135deg, rgba(255, 212, 71, 0.32), rgba(255, 159, 67, 0.28));
    }
    .done-banner {
      display: none;
      margin-top: 12px;
      padding: 10px 14px;
      border-radius: 12px;
      background: rgba(110, 243, 165, 0.14);
      border: 1px solid rgba(110, 243, 165, 0.45);
      color: var(--mint);
      font-weight: 800;
      font-size: 0.92rem;
    }
    .done-banner.show { display: block; }
    .svg-hammer { transform-origin: 245px 255px; animation: hammerTap 0.72s ease-in-out infinite; }
    .svg-wrench { transform-origin: 455px 265px; animation: wrenchRock 1.2s ease-in-out infinite; }
    .svg-wand { transform-origin: 650px 255px; animation: hammerTap 1.05s ease-in-out infinite reverse; }
    @keyframes hammerTap {
      0%, 100% { transform: rotate(-18deg); }
      45% { transform: rotate(16deg); }
      60% { transform: rotate(8deg); }
    }
    @keyframes wrenchRock {
      0%, 100% { transform: rotate(-10deg); }
      50% { transform: rotate(14deg); }
    }
    @keyframes floatSpark {
      0% { opacity: 0; transform: translateY(8px) scale(0.7); }
      35% { opacity: 1; transform: translateY(-4px) scale(1.1); }
      100% { opacity: 0; transform: translateY(-18px) scale(0.8); }
    }
    @keyframes pulse {
      0%, 100% { opacity: 1; transform: scale(1); }
      50% { opacity: 0.45; transform: scale(0.8); }
    }
    @keyframes spinSlow {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }
    @keyframes slideBar {
      0% { transform: translateX(-110%); }
      100% { transform: translateX(310%); }
    }
  </style>
</head>
<body>
  <main class="shell" role="main">
    <header class="topbar">
      <div class="brand">
        <span class="pokeball-dot" aria-hidden="true"></span>
        <span>Pokemon Forever</span>
      </div>
      <div class="controls">
        <span class="pill"><span class="pulse"></span><span id="badge-text">KARBANTARTÁS</span></span>
        <button class="lang-btn" id="lang-toggle" type="button">EN</button>
      </div>
    </header>

    <section class="stage" aria-label="Pokémon műhely karbantartás közben">
      ${hasArt ? `<img class="hero" id="workshop-img" src="/maintenance/workshop.jpg" alt="Cuki Pokémon szerelők kalapálják a szervert és a klienst" onerror="this.hidden=true;document.getElementById('fallback-svg').hidden=false;" />` : ""}
      <svg id="fallback-svg" class="svg-fallback" viewBox="0 0 900 506" xmlns="http://www.w3.org/2000/svg"${hasArt ? " hidden" : ""}>
        <defs>
          <linearGradient id="bgG" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#19264e"/>
            <stop offset="100%" stop-color="#111936"/>
          </linearGradient>
          <linearGradient id="rackG" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#36539c"/>
            <stop offset="100%" stop-color="#22356b"/>
          </linearGradient>
        </defs>
        <rect width="900" height="506" fill="url(#bgG)"/>
        <rect x="0" y="388" width="900" height="118" fill="#182246"/>
        <path d="M240 330 Q450 390 660 320" fill="none" stroke="#ffd447" stroke-width="8" stroke-dasharray="18 10" stroke-linecap="round"/>
        <!-- Server Rack -->
        <rect x="115" y="135" width="165" height="255" rx="18" fill="url(#rackG)" stroke="#6890f0" stroke-width="4"/>
        <rect x="135" y="162" width="125" height="36" rx="8" fill="#152042"/>
        <rect x="135" y="212" width="125" height="36" rx="8" fill="#152042"/>
        <rect x="135" y="262" width="125" height="36" rx="8" fill="#152042"/>
        <circle cx="155" cy="180" r="6" fill="#6ef3a5"/><circle cx="176" cy="180" r="6" fill="#ffd447"/>
        <circle cx="155" cy="230" r="6" fill="#5ce1e6"/><circle cx="176" cy="230" r="6" fill="#6ef3a5"/>
        <circle cx="155" cy="280" r="6" fill="#ff9f43"/><circle cx="176" cy="280" r="6" fill="#5ce1e6"/>
        <text x="197" y="346" text-anchor="middle" fill="#ffd447" font-size="20" font-weight="800" font-family="sans-serif">SERVER</text>
        <!-- Client Monitor -->
        <rect x="615" y="155" width="185" height="145" rx="18" fill="#2a4382" stroke="#5ce1e6" stroke-width="4"/>
        <rect x="633" y="173" width="149" height="96" rx="10" fill="#101a38"/>
        <text x="707" y="228" text-anchor="middle" fill="#5ce1e6" font-size="22" font-weight="800" font-family="sans-serif">CLIENT</text>
        <rect x="687" y="300" width="40" height="38" rx="6" fill="#324c8f"/>
        <rect x="647" y="334" width="120" height="18" rx="9" fill="#4462ad"/>
        <!-- Yellow Electric Helper -->
        <g transform="translate(260,295)">
          <ellipse cx="45" cy="88" rx="38" ry="12" fill="rgba(0,0,0,0.3)"/>
          <ellipse cx="45" cy="52" rx="34" ry="38" fill="#ffd447"/>
          <path d="M18 16 L8 -14 L32 8 Z" fill="#ffd447"/><path d="M8 -14 L14 -3 L22 -4 Z" fill="#20253b"/>
          <path d="M72 16 L82 -14 L58 8 Z" fill="#ffd447"/><path d="M82 -14 L76 -3 L68 -4 Z" fill="#20253b"/>
          <path d="M18 14 Q45 -6 72 14 Z" fill="#ff9f43" stroke="#fff3c4" stroke-width="3"/>
          <circle cx="33" cy="40" r="5" fill="#18203a"/><circle cx="57" cy="40" r="5" fill="#18203a"/>
          <circle cx="24" cy="50" r="6" fill="#ff595e"/><circle cx="66" cy="50" r="6" fill="#ff595e"/>
          <path d="M40 50 Q45 55 50 50" fill="none" stroke="#18203a" stroke-width="3" stroke-linecap="round"/>
        </g>
        <g class="svg-hammer">
          <rect x="234" y="205" width="12" height="58" rx="5" fill="#b97a45"/>
          <rect x="212" y="185" width="54" height="28" rx="8" fill="#ff7b54" stroke="#ffe1b5" stroke-width="3"/>
        </g>
        <!-- Blue Turtle Helper -->
        <g transform="translate(410,305)">
          <ellipse cx="45" cy="82" rx="38" ry="11" fill="rgba(0,0,0,0.3)"/>
          <circle cx="45" cy="45" r="35" fill="#5ce1e6"/>
          <path d="M16 20 Q45 0 74 20 Z" fill="#ffd447" stroke="#fff3c4" stroke-width="3"/>
          <circle cx="33" cy="42" r="5" fill="#18203a"/><circle cx="57" cy="42" r="5" fill="#18203a"/>
          <path d="M38 54 Q45 60 52 54" fill="none" stroke="#18203a" stroke-width="3" stroke-linecap="round"/>
        </g>
        <g class="svg-wrench">
          <rect x="448" y="218" width="14" height="54" rx="6" fill="#d9e4ff"/>
          <circle cx="455" cy="214" r="16" fill="#d9e4ff"/><circle cx="455" cy="208" r="7" fill="#172348"/>
        </g>
        <!-- Green Bulb Helper -->
        <g transform="translate(548,302)">
          <ellipse cx="45" cy="82" rx="38" ry="11" fill="rgba(0,0,0,0.3)"/>
          <ellipse cx="45" cy="52" rx="36" ry="30" fill="#6ef3a5"/>
          <path d="M26 26 Q45 -8 64 26 Z" fill="#32b872"/>
          <path d="M18 24 Q45 6 72 24 Z" fill="#ffd447" stroke="#fff3c4" stroke-width="3"/>
          <circle cx="33" cy="48" r="5" fill="#18203a"/><circle cx="57" cy="48" r="5" fill="#18203a"/>
        </g>
        <g class="svg-wand">
          <rect x="642" y="215" width="10" height="52" rx="5" fill="#d9e4ff"/>
          <circle cx="647" cy="212" r="8" fill="#5ce1e6"/>
        </g>
      </svg>

      <div class="spark-layer" aria-hidden="true">
        <span class="spark s1">✦</span>
        <span class="spark s2">⚙</span>
        <span class="spark s3">⚡</span>
        <span class="spark s4">🔨</span>
      </div>
      <div class="hammer-badge">
        <span class="hammer-icon" aria-hidden="true">🔨</span>
        <span id="workshop-pill">Szerver &amp; kliens összekalapálása…</span>
      </div>
    </section>

    <section class="body">
      <h1 id="title">Éppen kalapáljuk össze a szervert és a klienst!</h1>
      <p class="subtitle" id="subtitle">${escapeHtml(state.reason || "A kliens és a szerver éppen frissül. Kis türelmet!")}</p>

      <div class="status-card">
        <div class="status-row">
          <span class="step-label"><span class="gear" aria-hidden="true">⚙</span><span id="step-text">${stepText}</span></span>
          <span class="meta" id="elapsed-text">Eltelt idő: 0:00</span>
        </div>
        <div class="bar indeterminate" id="progress-bar"><i></i></div>
      </div>

      <div class="done-banner" id="done-banner"></div>

      <div class="footer-row">
        <span id="poll-note">Automatikus újraellenőrzés 4 másodpercenként…</span>
        <button class="retry-btn" id="retry-btn" type="button">Újratöltés most</button>
      </div>
    </section>
  </main>

  <script>
    const INITIAL = ${initialJson};
    const COPY = {
      hu: {
        badge: "KARBANTARTÁS",
        pill: "Szerver & kliens összekalapálása…",
        title: "Éppen kalapáljuk össze a szervert és a klienst!",
        defaultReason: "A kliens és a szerver frissítése zajlik, ezért átmenetileg ez az oldal véd a hibás betöltéstől.",
        defaultStep: "Kliens csomagok és modok újraépítése...",
        elapsed: "Eltelt idő",
        poll: "Automatikus újraellenőrzés 4 másodpercenként…",
        retry: "Újratöltés most",
        done: "A frissítés elkészült! Visszairányítás a játékba…",
        toggle: "EN",
      },
      en: {
        badge: "MAINTENANCE",
        pill: "Hammering server & client together…",
        title: "Our Poké-crew is hammering the server & client together!",
        defaultReason: "The client and server are currently updating so you don't load half-updated files.",
        defaultStep: "Rebuilding client bundles and mod overlays...",
        elapsed: "Elapsed",
        poll: "Checking automatically every 4 seconds…",
        retry: "Reload now",
        done: "Update complete! Returning to the game…",
        toggle: "HU",
      },
    };

    let lang = (localStorage.getItem("pf_maint_lang") || (navigator.language || "").toLowerCase().startsWith("en") ? "en" : "hu");
    if (!localStorage.getItem("pf_maint_lang")) {
      lang = (navigator.language || "").toLowerCase().startsWith("en") ? "en" : "hu";
    } else {
      lang = localStorage.getItem("pf_maint_lang") === "en" ? "en" : "hu";
    }
    let currentState = INITIAL;

    function fmtElapsed(ms) {
      const total = Math.max(0, Math.floor(ms / 1000));
      const m = Math.floor(total / 60);
      const s = String(total % 60).padStart(2, "0");
      return m + ":" + s;
    }

    function applyCopy() {
      const c = COPY[lang];
      document.documentElement.lang = lang;
      document.getElementById("badge-text").textContent = c.badge;
      document.getElementById("workshop-pill").textContent = c.pill;
      document.getElementById("title").textContent = c.title;
      document.getElementById("subtitle").textContent = (lang === "en" ? currentState.reasonEn : currentState.reason) || c.defaultReason;
      document.getElementById("step-text").textContent = currentState.step || c.defaultStep;
      document.getElementById("poll-note").textContent = c.poll;
      document.getElementById("retry-btn").textContent = c.retry;
      document.getElementById("lang-toggle").textContent = c.toggle;

      const bar = document.getElementById("progress-bar");
      const fill = bar.firstElementChild;
      if (typeof currentState.progress === "number" && Number.isFinite(currentState.progress)) {
        bar.classList.remove("indeterminate");
        fill.style.width = Math.max(4, Math.min(100, currentState.progress)) + "%";
      } else {
        bar.classList.add("indeterminate");
        fill.style.width = "";
      }
      document.getElementById("elapsed-text").textContent = c.elapsed + ": " + fmtElapsed(Date.now() - (currentState.startedAt || Date.now()));
    }

    document.getElementById("lang-toggle").addEventListener("click", () => {
      lang = lang === "hu" ? "en" : "hu";
      localStorage.setItem("pf_maint_lang", lang);
      applyCopy();
    });
    document.getElementById("retry-btn").addEventListener("click", () => location.reload());

    async function checkStatus() {
      try {
        const res = await fetch("/api/maintenance?t=" + Date.now(), { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!data.active) {
          const banner = document.getElementById("done-banner");
          banner.textContent = COPY[lang].done;
          banner.classList.add("show");
          const bar = document.getElementById("progress-bar");
          bar.classList.remove("indeterminate");
          bar.firstElementChild.style.width = "100%";
          setTimeout(() => location.replace("/"), 900);
          return;
        }
        currentState = { ...currentState, ...data };
        applyCopy();
      } catch {
        // Server restarting briefly during deploy; keep retrying.
      }
    }

    applyCopy();
    setInterval(() => {
      document.getElementById("elapsed-text").textContent =
        COPY[lang].elapsed + ": " + fmtElapsed(Date.now() - (currentState.startedAt || Date.now()));
    }, 1000);
    setInterval(checkStatus, 4000);
    setTimeout(checkStatus, 1500);
  </script>
</body>
</html>`;
}
