import { n as e, t } from "./src-MHw_pOCf.js";
var n = !1,
  r = new Map(),
  i = new Map(),
  a = new Set();
function o(e) {
  if (e !== n) {
    n = e;
    for (let e of a) e();
  }
}
var s = () => n;
function c(a) {
  if (!n || !a) return a;
  let o = r.get(a);
  return (
    o === void 0 &&
      ((o = e(a) ? t(a) : a),
      r.size > 5e3 && (r.clear(), i.clear()),
      r.set(a, o),
      o !== a && i.set(o.toLowerCase(), a)),
    o
  );
}
var l = (e) => i.get(e.toLowerCase()) ?? e,
  u = `modulepreload`,
  ee = function (e) {
    return `/` + e;
  },
  d = {},
  f = function (e) {
    return e.pathname.endsWith(`.css`);
  },
  p = function (e, t, n) {
    if (t in e) return e[t];
    let r = n();
    if (!r) {
      e[t] = void 0;
      return;
    }
    let i = r.then(
      () => {
        e[t] = void 0;
      },
      (n) => {
        throw ((e[t] = void 0), n);
      },
    );
    return ((e[t] = i), i);
  },
  m = function (e, t, n) {
    let r = Promise.resolve();
    if (t && t.length > 0) {
      let e,
        i = document.querySelector(`meta[property=csp-nonce]`),
        a = i?.nonce || i?.getAttribute(`nonce`);
      function o(e) {
        return Promise.all(
          e.map((e) =>
            Promise.resolve(e).then(
              (e) => ({ status: `fulfilled`, value: e }),
              (e) => ({ status: `rejected`, reason: e }),
            ),
          ),
        );
      }
      function s(e) {
        return import.meta.resolve
          ? new URL(import.meta.resolve(e))
          : new URL(e, import.meta.url);
      }
      r = o(
        t
          .map((t) => {
            t = ee(t, n);
            let r = s(t),
              i = f(r);
            return p(d, r.href, () => {
              if (e === void 0) {
                e = { all: new Set(), styles: new Set() };
                let t = document.getElementsByTagName(`link`);
                for (let n = t.length - 1; n >= 0; n--) {
                  let r = t[n];
                  (e.all.add(r.href),
                    r.rel === `stylesheet` && e.styles.add(r.href));
                }
              }
              if ((i ? e.styles : e.all).has(r.href)) return;
              let t = document.createElement(`link`);
              if (
                ((t.rel = i ? `stylesheet` : u),
                i || (t.as = `script`),
                (t.crossOrigin = ``),
                (t.href = r.href),
                a && t.setAttribute(`nonce`, a),
                document.head.appendChild(t),
                i)
              )
                return new Promise((e, n) => {
                  (t.addEventListener(`load`, e),
                    t.addEventListener(`error`, () =>
                      n(Error(`Unable to preload CSS for ${r}`)),
                    ));
                });
            });
          })
          .filter((e) => e !== void 0),
      );
    }
    function i(e) {
      let t = new Event(`vite:preloadError`, { cancelable: !0 });
      if (((t.payload = e), window.dispatchEvent(t), !t.defaultPrevented))
        throw e;
    }
    return r.then((t) => {
      for (let e of t || []) e.status === `rejected` && i(e.reason);
      return e().catch(i);
    });
  },
  h = [`en`, `ja`, `zh-hans`, `zh-hant`, `ko`, `fr`, `de`, `es`, `it`, `pt-br`, `hu`],
  g = {
    en: `English`,
    ja: `日本語`,
    "zh-hans": `简体中文`,
    "zh-hant": `繁體中文`,
    ko: `한국어`,
    fr: `Français`,
    de: `Deutsch`,
    es: `Español`,
    it: `Italiano`,
    "pt-br": `Português (Brasil)`,
    hu: `Magyar`,
  };
function _(e) {
  let t = e.toLowerCase();
  if (t.startsWith(`zh`))
    return /hant|-tw|-hk|-mo/.test(t) ? `zh-hant` : `zh-hans`;
  if (t.startsWith(`pt`)) return `pt-br`;
  let n = t.split(`-`)[0];
  return h.includes(n) ? n : null;
}
function v() {
  try {
    let e = JSON.parse(localStorage.getItem(`pmp.settings`) ?? `{}`).language;
    return typeof e == `string` ? e : `auto`;
  } catch {
    return `auto`;
  }
}
function y(e) {
  if (h.includes(e)) return e;
  let t =
    typeof navigator > `u` ? [] : (navigator.languages ?? [navigator.language]);
  for (let e of t) {
    let t = _(e);
    if (t) return t;
  }
  return `en`;
}
var b = v(),
  x = () => b,
  S = y(b),
  C = {};
try {
  C = Object.assign({
    "./locales/hu.json": () => m(() => import(`./hu-BCAJxNa6.js`), []),
    "./locales/said/hu.json": () => m(() => import(`./hu-Bp3sHFrT.js`), []),
    "./locales/words/hu.json": () => m(() => import(`./hu-BFpOtcUm.js`), []),
    "./locales/hu.json": () => m(() => import(`./hu-BCAJxNa6.js`), []),
    "./locales/said/hu.json": () => m(() => import(`./hu-Bp3sHFrT.js`), []),
    "./locales/words/hu.json": () => m(() => import(`./hu-BFpOtcUm.js`), []),
    "./locales/de.json": () => m(() => import(`./de-BCAJxNa6.js`), []),
    "./locales/es.json": () => m(() => import(`./es-B6y_KvGa.js`), []),
    "./locales/fr.json": () => m(() => import(`./fr-Bb7ujeHu.js`), []),
    "./locales/it.json": () => m(() => import(`./it-C1UK1pgB.js`), []),
    "./locales/ja.json": () => m(() => import(`./ja-D6hkHxRw.js`), []),
    "./locales/ko.json": () => m(() => import(`./ko-BoM3X6JA.js`), []),
    "./locales/pt-br.json": () => m(() => import(`./pt-br-NnRawt-2.js`), []),
    "./locales/said/de.json": () => m(() => import(`./de-Bp3sHFrT.js`), []),
    "./locales/said/es.json": () => m(() => import(`./es-DDv1apr6.js`), []),
    "./locales/said/fr.json": () => m(() => import(`./fr-BSMzrOA1.js`), []),
    "./locales/said/it.json": () => m(() => import(`./it-KofYfZkN.js`), []),
    "./locales/said/ja.json": () => m(() => import(`./ja-DnKGzqG6.js`), []),
    "./locales/said/ko.json": () => m(() => import(`./ko-CQqNKeJy.js`), []),
    "./locales/said/pt-br.json": () =>
      m(() => import(`./pt-br-Kqjtadng.js`), []),
    "./locales/said/zh-hans.json": () =>
      m(() => import(`./zh-hans-DWF41tUO.js`), []),
    "./locales/said/zh-hant.json": () =>
      m(() => import(`./zh-hant-B0umlLgX.js`), []),
    "./locales/words/de.json": () => m(() => import(`./de-BFpOtcUm.js`), []),
    "./locales/words/fr.json": () => m(() => import(`./fr-Dw7XeYJ3.js`), []),
    "./locales/words/ja.json": () => m(() => import(`./ja-CLVSD5Xg.js`), []),
    "./locales/words/ko.json": () => m(() => import(`./ko-6WWcXcU0.js`), []),
    "./locales/words/zh-hans.json": () =>
      m(() => import(`./zh-hans-CHbCnZj8.js`), []),
    "./locales/words/zh-hant.json": () =>
      m(() => import(`./zh-hant-3ETdOwxK.js`), []),
    "./locales/zh-hans.json": () =>
      m(() => import(`./zh-hans-x7RjV8UE.js`), []),
    "./locales/zh-hant.json": () =>
      m(() => import(`./zh-hant-BMRq50Dw.js`), []),
  });
} catch {}
var w = async (e) => {
    let t = C[`./locales/${e}.json`];
    try {
      return t ? (await t()).default : {};
    } catch (t) {
      return (console.warn(`language file`, e, t), {});
    }
  },
  T = {},
  te = (async () => {
    (([T] = await Promise.all([w(S), F(S)])),
      typeof document < `u` && ((document.documentElement.lang = S), W()));
  })(),
  E = /^(player|trainer|nick|sender|from|text|message)$/,
  D = /^(name|names|user|by|who|owner|buyer|seller|winner|of|first|now|to)$/;
function O(e, t, n) {
  n &&
    s() &&
    (n = Object.fromEntries(
      Object.entries(n).map(([e, t]) => [
        e,
        typeof t == `string` && D.test(e)
          ? t
              .split(`, `)
              .map((e) => c(e))
              .join(`, `)
          : t,
      ]),
    ));
  let r = (e, t = (e) => e) =>
      n
        ? e.replace(/\{(\w+)\}/g, (e, r) =>
            r in n ? t(String(n[r] ?? ``), r) : e,
          )
        : e,
    i = T[e],
    a = i ? r(i, (e, t) => (E.test(t) ? e : R(e))) : r(t);
  return (
    (!n || G.size < K) && G.set(a, [e, t, n]),
    i && (k.size > 4096 && k.clear(), k.set(a, r(t))),
    a
  );
}
var k = new Map(),
  A = (e) => k.get(e) ?? e,
  j = new Map(),
  M = [],
  N = new Map(),
  P = S;
async function F(e) {
  let t = await w(`said/${e}`);
  ((j = new Map()),
    (M = []),
    N.clear(),
    L(t),
    w(`words/${e}`).then((t) => {
      e === P && (L(t), N.clear());
    }));
}
var I = /\{([^{}\s]+)\}/g;
function L(e) {
  for (let [t, n] of Object.entries(e)) {
    if (!t.includes(`{`)) {
      j.set(t, n);
      continue;
    }
    let e = [...t.matchAll(I)].map((e) => e[1]);
    M.push([
      RegExp(
        `^${t.replace(/[.*+?^$()|[\]\\]/g, `\\$&`).replace(I, `(.+?)`)}$`,
        `s`,
      ),
      e,
      n,
    ]);
  }
}
function ne(e) {
  let t = j.get(e);
  if (t) return t;
  for (let [t, n, r] of M) {
    let i = t.exec(e);
    if (i)
      return r.replace(I, (e, t) => {
        let r = n.indexOf(t);
        return r < 0 ? e : R(i[r + 1]);
      });
  }
  return e;
}
function R(e) {
  if (!j.size || !/[A-Za-z]{2}/.test(e) || e.length > 1200) return e;
  let t = N.get(e);
  if (t === void 0) {
    let n = /^(?:\[[^\]\s]{1,8}\]\s*)*/.exec(e)[0];
    ((t = n + ne(e.slice(n.length))), N.size > 8192 && N.clear(), N.set(e, t));
  }
  return (t !== e && (k.size > 4096 && k.clear(), k.set(t, e)), t);
}
var z = `#netchat, .nametag, input, textarea, script, style`,
  B = [`title`, `placeholder`, `aria-label`];
function V(e) {
  let t = e.nodeType === 3 ? e.parentElement : e;
  if (t && !t.closest(z)) {
    if (e.nodeType === 3) {
      let t = e.textContent ?? ``,
        n = t.trim(),
        r = n && R(n);
      r && r !== n && (e.textContent = t.replace(n, () => r));
    } else
      for (let e of B) {
        let n = t.getAttribute(e),
          r = n && R(n);
        r && r !== n && t.setAttribute(e, r);
      }
  }
}
function H(e) {
  let t = document.createTreeWalker(e, 5);
  for (let n = e; n; n = t.nextNode()) V(n);
}
var U = null;
function W() {
  (U?.disconnect(),
    (U = null),
    typeof MutationObserver < `u` &&
      j.size &&
      document.body &&
      ((U = new MutationObserver((e) => {
        for (let t of e)
          if (t.type === `childList`)
            for (let e of Array.from(t.addedNodes))
              e.nodeType === 1 ? H(e) : e.nodeType === 3 && V(e);
          else V(t.target);
      })),
      U.observe(document.body, {
        subtree: !0,
        childList: !0,
        characterData: !0,
        attributes: !0,
        attributeFilter: B,
      }),
      H(document.body)));
}
var G = new Map(),
  K = 4e4,
  q = [];
function J(e) {
  let t = e();
  return (q.push([t, e]), t);
}
var Y = (e) =>
  typeof e == `object` && !!e && !(typeof Node < `u` && e instanceof Node);
function X(e, t, n) {
  if (n.has(e)) return;
  n.add(e);
  let r = (e, t, r) => {
    let i = e();
    if (typeof r == `string` && typeof i == `string`) {
      if (r !== i)
        try {
          t(r);
        } catch {}
    } else Y(r) && Y(i) && X(i, r, n);
  };
  if (e instanceof Map && t instanceof Map)
    for (let [n, i] of t)
      r(
        () => e.get(n),
        (t) => e.set(n, t),
        i,
      );
  else
    for (let n of Object.keys(t))
      r(
        () => e[n],
        (t) => {
          e[n] = t;
        },
        t[n],
      );
}
function re(e) {
  let t = (e) => {
      let t = G.get(e);
      return t ? O(t[0], t[1], t[2]) : null;
    },
    n = [
      `title`,
      `aria-label`,
      `placeholder`,
      `alt`,
      `data-panel`,
      `data-move-hint`,
    ],
    r = [e, ...Array.from(e.querySelectorAll(`*`))];
  for (let e of r)
    if (e.isConnected && !e.closest(`script, style`)) {
      for (let r of n) {
        let n = e.getAttribute(r),
          i = n && t(n);
        i && e.setAttribute(r, i);
      }
      if (e.childElementCount && e.childElementCount < 12) {
        let n = e.innerHTML.trim(),
          r = n && t(n);
        if (r) {
          e.innerHTML = r;
          continue;
        }
      }
      for (let n of Array.from(e.childNodes))
        if (n.nodeType === 3) {
          let e = n.textContent ?? ``,
            r = e.trim(),
            i = r && t(r);
          i && (n.textContent = e.replace(r, i));
        }
    }
}
function ie(e) {
  let t = document.createTreeWalker(e, 4);
  for (let e = t.nextNode(); e; e = t.nextNode()) {
    let t = e.textContent ?? ``,
      n = t.trim(),
      r = n && k.get(n);
    r &&
      r !== n &&
      !e.parentElement?.closest(z) &&
      (e.textContent = t.replace(n, () => r));
  }
}
var Z = new Set();
function Q(e) {
  return (Z.add(e), () => Z.delete(e));
}
async function $(e) {
  if (e === b && y(e) === S) return;
  b = e;
  try {
    let t = JSON.parse(localStorage.getItem(`pmp.settings`) ?? `{}`);
    ((t.language = e), localStorage.setItem(`pmp.settings`, JSON.stringify(t)));
  } catch {}
  let t = y(e);
  if (t !== S) {
    ((P = t),
      ([T] = await Promise.all([w(t), F(t)])),
      (S = t),
      (document.documentElement.lang = t));
    for (let [e, t] of q) X(e, t(), new WeakSet());
    (re(document.body), ie(document.body), W());
  }
  for (let e of Z)
    try {
      e();
    } catch (e) {
      console.warn(`language change`, e);
    }
}
function ae(e = `lang-pick`) {
  let t = document.createElement(`label`),
    n = document.createElement(`select`);
  ((t.className = e),
    t.append(
      Object.assign(document.createElement(`span`), {
        textContent: `🌐`,
        ariaHidden: `true`,
      }),
      n,
    ));
  let r = () => {
    ((t.title = O(`settings.language`, `Language`)),
      n.setAttribute(`aria-label`, O(`settings.language`, `Language`)),
      n.replaceChildren(
        ...[
          [`auto`, `${O(`settings.language.auto`, `Auto`)} (${g[S]})`],
          ...h.map((e) => [e, g[e]]),
        ].map(([e, t]) => new Option(t, e)),
      ),
      (n.value = b));
  };
  r();
  let i = Q(() => {
    t.isConnected ? r() : i();
  });
  return (
    n.addEventListener(`change`, () => {
      ((n.disabled = !0),
        $(n.value).finally(() => {
          n.disabled = !1;
        }));
    }),
    t
  );
}
export {
  x as a,
  R as c,
  te as d,
  J as f,
  c as g,
  l as h,
  A as i,
  $ as l,
  o as m,
  h as n,
  ae as o,
  m as p,
  g as r,
  Q as s,
  S as t,
  O as u,
};
