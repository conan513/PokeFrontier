(() => {
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  let started = false;
  window.__pmpRomAutoloadRequired = true;
  window.__pmpRomAutoloadDone = false;

  function finishAutoload() {
    window.__pmpRomAutoloadDone = true;
    window.dispatchEvent(new Event("pmp-rom-autoload-done"));
  }

  function showStatus(gate, text, percent = 0, error = false) {
    let panel = gate.querySelector(".local-rom-autoload");
    if (!panel) {
      panel = document.createElement("p");
      panel.className = "local-rom-autoload";
      panel.setAttribute("role", "status");
      panel.setAttribute("aria-live", "polite");
      panel.style.cssText = "margin:12px 0 0;padding:10px 12px;border-radius:8px;background:#172b3a;color:#e8f4f2;font:600 13px/1.45 system-ui,sans-serif;text-align:center";
      gate.querySelector(".card header")?.append(panel);
    }
    panel.textContent = text;
    panel.style.border = error ? "1px solid #d97777" : "1px solid #47756b";
    panel.dataset.progress = String(Math.max(0, Math.min(100, percent)));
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

  function setText(element, text) {
    if (element && element.textContent !== text) element.textContent = text;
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
      const state = row.querySelector("em");
      if (row.classList.contains("missing")) setText(state, "Required");
    }
    const ready = [...mainRows, ...extraRows].filter((row) => row.classList.contains("ok")).length;
    const working = gate.classList.contains("working") || [...mainRows, ...extraRows].some((row) => row.classList.contains("active") || row.classList.contains("queued"));
    setText(gate.querySelector(".extras > summary"), `Required extras · ${extraRows.filter((row) => row.classList.contains("ok")).length}/${extraRows.length} ready`);
    setText(gate.querySelector(".status"), `Required game sources · ${ready}/${mainRows.length + extraRows.length} ready${working ? " · Reading files…" : ""}`);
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
      await delay(500);
    }
    throw new Error("The Gate did not finish reading a ROM in time.");
  }

  function dispatchFile(gate, file) {
    const input = gateInput(gate);
    if (!input) throw new Error("The Gate file input is not available yet.");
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

  async function loadLocalGames(gate) {
    const rows = await waitForGateState(gate);
    if (rows.length && rows.every((row) => row.classList.contains("ok"))) {
      showStatus(gate, "All required game files are already loaded.", 100);
      return;
    }

    const response = await fetch("/api/local-roms", { cache: "no-store" });
    if (!response.ok) throw new Error(`Local ROM list returned HTTP ${response.status}.`);
    const data = await response.json();
    const files = Array.isArray(data.files)
      ? data.files.filter((item) => item && typeof item.name === "string" && typeof item.url === "string" && item.size > 0)
      : [];
    files.sort((left, right) => gamePriority(left.name) - gamePriority(right.name));
    if (!files.length) throw new Error("No supported ROM files were found in roms-source/.");

    for (let index = 0; index < files.length; index++) {
      const item = files[index];
      showStatus(gate, `Loading your game files ${index + 1}/${files.length}: ${item.name}`, index / files.length * 100);
      const fileResponse = await fetch(item.url, { cache: "no-store" });
      if (!fileResponse.ok) throw new Error(`${item.name}: download returned HTTP ${fileResponse.status}.`);
      const file = new File([await fileResponse.blob()], item.name, { type: "application/octet-stream" });
      const before = gateState(gate);
      dispatchFile(gate, file);
      await waitForImport(gate, before);
    }

    const finalRows = [...gate.querySelectorAll(".steps li")];
    const ready = finalRows.filter((item) => item.classList.contains("ok")).length;
    if (ready !== finalRows.length) {
      throw new Error(`Only ${ready} of ${finalRows.length} required game sources are ready. Check the Gate messages.`);
    }
    showStatus(gate, `All ${files.length} local game files are loaded.`, 100);
    setTimeout(() => gate.querySelector(".local-rom-autoload")?.remove(), 5000);
  }

  async function start(gate) {
    if (started || !gate) return;
    started = true;
    if (new URLSearchParams(location.search).has("manual-roms")) {
      showStatus(gate, "Automatic local ROM loading is paused for this session.", 0);
      finishAutoload();
      return;
    }
    try {
      await loadLocalGames(gate);
    } catch (error) {
      console.error("Private ROM auto-load failed", error);
      showStatus(gate, `${error.message} Choose the files manually to continue.`, 0, true);
    } finally {
      finishAutoload();
    }
  }

  const observer = new MutationObserver(() => {
    const gate = document.querySelector("#gate");
    if (gate) {
      requireOptionalRows(gate);
      void start(gate);
    }
  });
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"], childList: true, characterData: true, subtree: true });
  const gate = document.querySelector("#gate");
  if (gate) {
    requireOptionalRows(gate);
    void start(gate);
  }
})();