/**
 * Co-op Party Alpha Hunt HUD
 * Intercepts {t:"coop"} WebSocket messages and shows a shared HP bar.
 * Also updates globalThis.__lgcPartySize from party:state messages for XP boost.
 */
(() => {
  'use strict';

  // ── Party size tracker (read by names.js XP patch) ──────────────────────
  globalThis.__lgcPartySize = 1;

  // ── Active hunt state ────────────────────────────────────────────────────
  let activeHunt = null;
  let hudEl = null;

  // ── HUD helpers ──────────────────────────────────────────────────────────
  function pct(hp, max) { return max > 0 ? Math.max(0, Math.min(1, hp / max)) : 0; }

  function ensureHud() {
    if (hudEl) return hudEl;
    hudEl = document.createElement('div');
    hudEl.id = 'lgc-coop-hud';
    hudEl.style.cssText = [
      'position:fixed', 'bottom:80px', 'left:50%', 'transform:translateX(-50%)',
      'z-index:9999', 'background:rgba(0,0,0,.78)', 'color:#fff',
      'border-radius:10px', 'padding:8px 16px', 'min-width:220px',
      'font:14px/1.4 system-ui,sans-serif', 'pointer-events:auto',
      'box-shadow:0 2px 12px rgba(0,0,0,.5)', 'display:none',
    ].join(';');
    document.body.appendChild(hudEl);
    return hudEl;
  }

  function renderHud() {
    const hud = ensureHud();
    if (!activeHunt) { hud.style.display = 'none'; return; }
    const p = pct(activeHunt.hp, activeHunt.maxHp);
    const barColor = p > 0.5 ? '#4caf50' : p > 0.25 ? '#ff9800' : '#f44336';
    hud.style.display = '';
    hud.innerHTML = `
      <div style="font-weight:700;margin-bottom:4px">⚔️ Co-op Hunt: ${escHtml(activeHunt.name)}</div>
      <div style="background:#333;border-radius:4px;height:12px;overflow:hidden;margin-bottom:4px">
        <div style="width:${(p * 100).toFixed(1)}%;height:100%;background:${barColor};transition:width .3s"></div>
      </div>
      <div style="font-size:12px;opacity:.8">${activeHunt.hp}/${activeHunt.maxHp} HP${activeHunt.lastBy ? ` · last hit by <b>${escHtml(activeHunt.lastBy)}</b>` : ''}</div>
      <div style="margin-top:6px;display:flex;gap:6px">
        <button data-coop="hit" style="flex:1;padding:4px 8px;border:none;border-radius:6px;background:#2196f3;color:#fff;cursor:pointer;font:inherit">Attack (10 dmg)</button>
        <button data-coop="cancel" style="padding:4px 8px;border:none;border-radius:6px;background:#555;color:#fff;cursor:pointer;font:inherit">✕</button>
      </div>`;

    // Wire buttons (replace each time we render to avoid stale closures)
    hud.querySelector('[data-coop="hit"]').onclick = () => sendCoop({ op: 'hit', id: activeHunt.id, dmg: 10 });
    hud.querySelector('[data-coop="cancel"]').onclick = () => sendCoop({ op: 'cancel', id: activeHunt.id });
  }

  function escHtml(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function showToast(text, color = '#333') {
    const t = document.createElement('div');
    t.style.cssText = [
      'position:fixed', 'bottom:140px', 'left:50%', 'transform:translateX(-50%)',
      'z-index:10000', `background:${color}`, 'color:#fff',
      'border-radius:8px', 'padding:8px 18px', 'font:14px system-ui,sans-serif',
      'box-shadow:0 2px 8px rgba(0,0,0,.4)', 'pointer-events:none',
      'animation:lgc-fadein .3s',
    ].join(';');
    t.textContent = text;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }

  // Inject keyframe for toast animation
  if (!document.getElementById('lgc-coop-style')) {
    const st = document.createElement('style');
    st.id = 'lgc-coop-style';
    st.textContent = '@keyframes lgc-fadein{from{opacity:0;transform:translateX(-50%) translateY(8px)}to{opacity:1;transform:translateX(-50%)}}';
    document.head.appendChild(st);
  }

  // ── WebSocket interception ───────────────────────────────────────────────
  // We patch WebSocket.prototype.send to intercept outgoing messages,
  // and use a MutationObserver-safe approach for incoming messages.
  function sendCoop(msg) {
    // Find the game's active WS connection via __lgcWs
    const ws = globalThis.__lgcWs;
    if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ t: 'coop', ...msg }));
    } else {
      showToast('Not connected to server.', '#c62828');
    }
  }

  function handleCoopMessage(msg) {
    try {
      const data = typeof msg === 'string' ? JSON.parse(msg) : msg;
      if (!data || typeof data !== 'object') return;

      // Track party size for XP boost
      if (data.t === 'party' && data.op === 'state') {
        globalThis.__lgcPartySize = Array.isArray(data.members) ? Math.max(1, data.members.length) : 1;
      }

      if (data.t !== 'coop') return;

      switch (data.op) {
        case 'hunt':
          activeHunt = { id: data.id, national: data.national, name: data.name, hp: data.hp, maxHp: data.maxHp, lastBy: data.by };
          showToast(`⚔️ ${escHtml(data.name)} appeared! Join the hunt!`, '#1565c0');
          renderHud();
          break;
        case 'hp':
          if (activeHunt && activeHunt.id === data.id) {
            activeHunt.hp = data.hp;
            activeHunt.lastBy = data.by;
            renderHud();
          }
          break;
        case 'loot': {
          activeHunt = null;
          renderHud();
          const items = Object.entries(data.items ?? {}).map(([k, v]) => `${k} ×${v}`).join(', ');
          showToast(`🏆 ${escHtml(data.name)} defeated! Loot: ${items || 'nothing'}`, '#2e7d32');
          break;
        }
        case 'cancel':
          if (activeHunt && activeHunt.id === data.id) {
            activeHunt = null;
            renderHud();
            showToast('Co-op hunt cancelled.', '#555');
          }
          break;
        case 'err':
          showToast(`⚠️ ${escHtml(data.text)}`, '#c62828');
          break;
      }
    } catch { }
  }

  // Patch WebSocket to capture the game's connection and intercept messages.
  // We only need addEventListener — no need to intercept the onmessage setter,
  // which would cause double-firing if the game also uses addEventListener.
  const OrigWS = window.WebSocket;
  if (!OrigWS) return;
  window.WebSocket = function (...args) {
    const ws = new OrigWS(...args);
    // Keep a reference to the most recent game WS (heuristic: ws URL contains /ws)
    if (args[0] && String(args[0]).includes('/ws')) {
      globalThis.__lgcWs = ws;
      ws.addEventListener('message', (e) => handleCoopMessage(e.data));
    }
    return ws;
  };
  Object.setPrototypeOf(window.WebSocket, OrigWS);
  Object.defineProperty(window.WebSocket, 'prototype', { value: OrigWS.prototype, writable: false });
  // CONNECTING/OPEN/CLOSING/CLOSED are already inherited via setPrototypeOf — no Object.assign needed

  // ── Chat command: /hunt <national> ──────────────────────────────────────
  // Monitor the in-game chat input for /hunt command
  function monitorChat() {
    const chatInput = document.querySelector('input[type="text"][placeholder*="chat" i], #chat-input, .chat-input');
    if (!chatInput || chatInput.dataset.lgcCoop) return;
    chatInput.dataset.lgcCoop = '1';
    chatInput.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      const val = chatInput.value.trim();
      if (!val.startsWith('/hunt')) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      const parts = val.split(/\s+/);
      const national = parseInt(parts[1], 10) || 0;
      const name = parts.slice(2).join(' ') || `Pokémon #${national}`;
      chatInput.value = '';
      sendCoop({ op: 'start', national, name });
    });
  }

  new MutationObserver(monitorChat).observe(document.documentElement, { childList: true, subtree: true });
  monitorChat();

})();
