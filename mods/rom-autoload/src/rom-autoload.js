(() => {
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let started = false;
  window.__pmpRomAutoloadRequired = true;
  window.__pmpRomAutoloadDone = false;

  const GATE_CSS = `
    #gate .actions,#gate .steps,#gate .extras,#gate .notes,#gate .help,#gate .meter,#gate .status,#gate .launcher-offer,#gate .homescreen,#gate .private{display:none!important}
    #gate .stage{padding:max(16px,env(safe-area-inset-top)) 16px max(24px,env(safe-area-inset-bottom))}
    #gate .box{width:min(460px,100%);gap:16px}
    #gate .card{padding:clamp(22px,4.5vw,30px);border-radius:24px;text-align:center;gap:18px}
    #gate .card header h2{font-size:clamp(21px,5vw,26px);letter-spacing:-.01em}
    #gate .card header p{font-size:14.5px;line-height:1.5;color:#d6e2fa;margin-top:8px}
    #gate .pf-gate-loader{display:grid;gap:12px;text-align:left;background:#0a1328b3;border:1px solid #ffffff1f;border-radius:16px;padding:16px 18px}
    #gate .pf-gate-loader.is-error{border-color:#e56b6f99;background:#26121db3}
    #gate .pf-gate-top{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:14px;font-weight:700;color:#f3f6ff}
    #gate .pf-gate-phase{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #gate .pf-gate-pct{font:800 14px/1 var(--dv-font);color:var(--gold,#ffcb05);font-variant-numeric:tabular-nums;flex:none}
    #gate .pf-gate-bar{height:10px;border-radius:999px;background:#ffffff1a;overflow:hidden;position:relative}
    #gate .pf-gate-bar i{display:block;height:100%;width:0%;border-radius:999px;background:linear-gradient(90deg,#3a8de0,#5be27f 65%,var(--gold,#ffcb05));transition:width .25s ease-out}
    #gate .pf-gate-sub{font-size:12.5px;color:#b4c5e4;line-height:1.4;margin:0}
    #gate .pf-gate-retry{justify-self:center;margin-top:4px;min-height:42px;padding:10px 20px;border-radius:999px;background:var(--gold,#ffcb05);color:#141d38;font:800 14px/1 var(--dv-font);border:0;cursor:pointer;box-shadow:0 4px 14px #00000040}
    #gate .legal{text-align:center;font-size:12px;color:#e8f0ffcc;text-shadow:0 1px 4px #0a163099;margin:0}
    @media (max-width:520px){
      #gate .mark{font-size:clamp(38px,11vw,54px)}
      #gate .card{padding:20px 18px;border-radius:20px}
      #gate .pf-gate-loader{padding:14px}
    }
  `;

  function ensureGateStyles() {
    let style = document.getElementById("pf-gate-style");
    if (!style) {
      style = document.createElement("style");
      style.id = "pf-gate-style";
      style.textContent = GATE_CSS;
      (document.head ?? document.documentElement).append(style);
    }
  }
  ensureGateStyles();

  const TEXTS = {
    hu: {
      title: "Üdvözlünk a világban!",
      lede: "Előkészítjük a játékot a böngésződben — az első betöltés eltarthat egy kis ideig.",
      connecting: "Csatlakozás a szerverhez…",
      world: "Világ és textúrák előkészítése…",
      pokemon: "Pokémonok és hangok betöltése…",
      finishing: "Utolsó simítások…",
      ready: "Kész! Indul a kaland…",
      sub: "Minden automatikusan történik, nincs teendőd.",
      retry: "Újrapróbálás",
      errLoad: "Nem sikerült betölteni a játékadatokat.",
    },
    en: {
      title: "Preparing the world",
      lede: "Setting up game assets in your browser — the first load may take a moment.",
      connecting: "Connecting to server…",
      world: "Preparing world & textures…",
      pokemon: "Loading Pokémon & audio…",
      finishing: "Finalizing setup…",
      ready: "Ready! Starting your adventure…",
      sub: "Everything loads automatically, sit tight.",
      retry: "Try again",
      errLoad: "Could not load game assets.",
    },
  };

  function isHu() {
    const lang = document.documentElement.lang || localStorage.getItem("pmp.lang") || navigator.language || "en";
    return /^hu\b/i.test(lang);
  }

  function t(key) {
    return (isHu() ? TEXTS.hu : TEXTS.en)[key] ?? TEXTS.en[key] ?? key;
  }

  function finishAutoload() {
    window.__pmpRomAutoloadDone = true;
    window.dispatchEvent(new Event("pmp-rom-autoload-done"));
  }

  function applyFriendlyHeader(gate) {
    const h2 = gate.querySelector(".card header h2");
    const p = gate.querySelector(".card header p");
    if (h2 && h2.textContent !== t("title")) h2.textContent = t("title");
    if (p && p.textContent !== t("lede")) p.textContent = t("lede");
  }

  function ensureLoaderUI(gate) {
    let box = gate.querySelector(".pf-gate-loader");
    if (!box) {
      box = document.createElement("div");
      box.className = "pf-gate-loader";
      box.setAttribute("role", "status");
      box.setAttribute("aria-live", "polite");
      box.innerHTML =
        `<div class="pf-gate-top"><span class="pf-gate-phase"></span><span class="pf-gate-pct">0%</span></div>` +
        `<div class="pf-gate-bar"><i></i></div>` +
        `<p class="pf-gate-sub"></p>`;
      gate.querySelector(".card header")?.after(box);
    }
    return box;
  }

  function showStatus(gate, phaseText, percent = 0, errorMessage = "") {
    applyFriendlyHeader(gate);
    const box = ensureLoaderUI(gate);
    const clamped = Math.max(0, Math.min(100, Math.round(percent)));
    box.classList.toggle("is-error", Boolean(errorMessage));
    const phaseEl = box.querySelector(".pf-gate-phase");
    const pctEl = box.querySelector(".pf-gate-pct");
    const barFill = box.querySelector(".pf-gate-bar i");
    const subEl = box.querySelector(".pf-gate-sub");
    if (phaseEl) phaseEl.textContent = phaseText;
    if (pctEl) pctEl.textContent = `${clamped}%`;
    if (barFill) barFill.style.width = `${clamped}%`;
    if (subEl) subEl.textContent = errorMessage || t("sub");

    let retryBtn = box.querySelector(".pf-gate-retry");
    if (errorMessage) {
      if (!retryBtn) {
        retryBtn = document.createElement("button");
        retryBtn.type = "button";
        retryBtn.className = "pf-gate-retry";
        retryBtn.onclick = () => {
          retryBtn.remove();
          started = false;
          void start(gate);
        };
        box.append(retryBtn);
      }
      retryBtn.textContent = t("retry");
    } else {
      retryBtn?.remove();
    }
  }

  function phaseForPercent(percent) {
    if (percent >= 100) return t("ready");
    if (percent >= 85) return t("finishing");
    if (percent >= 50) return t("pokemon");
    if (percent >= 12) return t("world");
    return t("connecting");
  }

  function gateInput(gate) {
    return [...gate.querySelectorAll('input[type="file"]')]
      .find((input) => !input.webkitdirectory) ?? null;
  }

  function gateState(gate) {
    return [...gate.querySelectorAll(".steps li")]
      .map((item) => `${item.className}:${item.querySelector("em")?.textContent ?? ""}`)
      .join("|");
  }

  async function waitForGateState(gate) {
    const startedAt = Date.now();
    let previous = "";
    let stable = 0;
    while (Date.now() - startedAt < 15_000) {
      const rows = [...gate.querySelectorAll(".steps li")];
      const initialized = rows.length > 0 && rows.every((row) =>
        ["ok", "missing", "optional", "active", "queued"].some((state) => row.classList.contains(state)),
      );
      const working = gate.classList.contains("working") || rows.some((row) =>
        row.classList.contains("active") || row.classList.contains("queued"),
      );
      const state = gateState(gate);
      if (initialized && !working && state === previous) stable++;
      else stable = 0;
      if (stable >= 3) return rows;
      previous = state;
      await delay(200);
    }
    return [...gate.querySelectorAll(".steps li")];
  }

  function requireOptionalRows(gate) {
    const mainRows = [...gate.querySelectorAll(".steps:not(.extra) li")];
    const extraRows = [...gate.querySelectorAll(".steps.extra li")];
    if (!mainRows.length || !extraRows.length) return;
    for (const row of extraRows) {
      if (row.classList.contains("optional")) {
        row.classList.remove("optional");
        row.classList.add("missing");
      }
    }
  }

  async function waitForImport(gate, before) {
    const startedAt = Date.now();
    let sawActivity = false;
    let previous = gateState(gate);
    let stable = 0;
    while (Date.now() - startedAt < 15 * 60 * 1000) {
      const state = gateState(gate);
      const working = gate.classList.contains("working");
      if (working || state !== before) sawActivity = true;
      if (sawActivity && !working && state === previous) stable++;
      else stable = 0;
      if (stable >= 5) return;
      if (!sawActivity && Date.now() - startedAt > 2_000 && !working) return;
      previous = state;
      await delay(350);
    }
    throw new Error(t("errLoad"));
  }

  function dispatchFile(gate, file) {
    const input = gateInput(gate);
    if (!input) throw new Error(t("errLoad"));
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function gamePriority(name) {
    if (/soulsilver|heartgold/i.test(name)) return 0;
    if (/diamond|platinum|pearl/i.test(name)) return 1;
    if (/black|white/i.test(name)) return 2;
    if (/ranger/i.test(name)) return 3;
    if (/emerald/i.test(name)) return 4;
    return 5;
  }

  async function fetchBlobWithProgress(item, onChunk) {
    const res = await fetch(item.url, { cache: "default" });
    if (!res.ok) throw new Error(t("errLoad"));
    const total = Number(res.headers.get("content-length")) || item.size || 0;
    if (!res.body) {
      const blob = await res.blob();
      onChunk(total || blob.size);
      return new File([blob], item.name, { type: "application/octet-stream" });
    }
    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      onChunk(received);
    }
    return new File(chunks, item.name, { type: "application/octet-stream" });
  }

  async function loadLocalGames(gate) {
    showStatus(gate, t("connecting"), 3);
    const rows = await waitForGateState(gate);
    if (rows.length && rows.every((row) => row.classList.contains("ok"))) {
      showStatus(gate, t("ready"), 100);
      return;
    }

    const response = await fetch("/api/local-roms", { cache: "no-store" });
    if (!response.ok) throw new Error(t("errLoad"));
    const data = await response.json();
    const files = Array.isArray(data.files)
      ? data.files.filter((item) => item && typeof item.name === "string" && typeof item.url === "string" && item.size > 0)
      : [];
    files.sort((left, right) => gamePriority(left.name) - gamePriority(right.name));
    if (!files.length) throw new Error(t("errLoad"));

    const totalBytes = files.reduce((sum, item) => sum + (item.size || 1), 0);
    const downloadedBytes = new Array(files.length).fill(0);
    let parsedCount = 0;

    const updateProgress = () => {
      const dlRatio = downloadedBytes.reduce((a, b) => a + b, 0) / totalBytes;
      const parseRatio = parsedCount / files.length;
      const pct = Math.min(99, Math.max(5, dlRatio * 55 + parseRatio * 44));
      showStatus(gate, phaseForPercent(pct), pct);
    };

    const startDownload = (index) =>
      index < files.length
        ? fetchBlobWithProgress(files[index], (bytes) => {
            downloadedBytes[index] = Math.min(files[index].size || bytes, bytes);
            updateProgress();
          })
        : null;

    let nextDownload = startDownload(0);
    for (let index = 0; index < files.length; index++) {
      const currentPromise = nextDownload;
      nextDownload = startDownload(index + 1);
      const file = await currentPromise;
      const before = gateState(gate);
      dispatchFile(gate, file);
      await waitForImport(gate, before);
      parsedCount = index + 1;
      updateProgress();
    }

    const finalRows = [...gate.querySelectorAll(".steps li")];
    const ready = finalRows.filter((item) => item.classList.contains("ok")).length;
    if (ready !== finalRows.length) {
      throw new Error(t("errLoad"));
    }
    showStatus(gate, t("ready"), 100);
  }

  async function start(gate) {
    if (started || !gate) return;
    started = true;
    applyFriendlyHeader(gate);
    ensureLoaderUI(gate);
    try {
      await loadLocalGames(gate);
    } catch (error) {
      console.error("Game asset auto-load failed", error);
      showStatus(gate, t("errLoad"), 0, t("errLoad"));
    } finally {
      finishAutoload();
    }
  }

  const observer = new MutationObserver(() => {
    const gate = document.querySelector("#gate");
    if (gate) {
      requireOptionalRows(gate);
      applyFriendlyHeader(gate);
      void start(gate);
    }
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"], childList: true, characterData: true, subtree: true });
  const gate = document.querySelector("#gate");
  if (gate) {
    requireOptionalRows(gate);
    applyFriendlyHeader(gate);
    void start(gate);
  }
})();
