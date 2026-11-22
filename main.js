const __vite__mapDeps = (
  i,
  m = __vite__mapDeps,
  d = m.f ||
    (m.f = [
      "assets/uitext-ei1BbD5N.js",
      "assets/uitext-Bb_9_dbJ.js",
      "assets/i18n-CZk-z1vk.js",
      "assets/src-MHw_pOCf.js",
      "assets/landing-HkF5GQn3.js",
      "assets/landing-BEsPKKdM.js",
      "assets/status-badge-BhmS4q11.js",
      "assets/server-url-D7S2TG3L.js",
      "assets/esc-mMJvz6AN.js",
      "assets/stale-2fqKJW-q.js",
      "assets/landing-CvrwYwsw.css",
      "assets/landing-DcAIVeKZ.css",
    ]),
) => i.map((i) => d[i]);
import { n as e } from "./aspect-DRAqWgaR.js";
import { d as t, p as n, s as r, u as i } from "./i18n-CZk-z1vk.js";
/* empty css                */ ((function () {
  let e = document.createElement(`link`).relList;
  if (e && e.supports && e.supports(`modulepreload`)) return;
  for (let e of document.querySelectorAll(`link[rel="modulepreload"]`)) n(e);
  new MutationObserver((e) => {
    for (let t of e)
      if (t.type === `childList`)
        for (let e of t.addedNodes)
          e.tagName === `LINK` && e.rel === `modulepreload` && n(e);
  }).observe(document, { childList: !0, subtree: !0 });
  function t(e) {
    let t = {};
    return (
      e.integrity && (t.integrity = e.integrity),
      e.referrerPolicy && (t.referrerPolicy = e.referrerPolicy),
      (t.credentials =
        e.crossOrigin === `use-credentials`
          ? `include`
          : e.crossOrigin === `anonymous`
            ? `omit`
            : `same-origin`),
      t
    );
  }
  function n(e) {
    if (e.ep) return;
    e.ep = !0;
    let n = t(e);
    fetch(e.href, n);
  }
})(),
  e() && (await new Promise(() => {})),
  await t);
var { UI: a } = await n(
    async () => {
      let { UI: e } = await import(`./uitext-ei1BbD5N.js`);
      return { UI: e };
    },
    __vite__mapDeps([0, 1, 2, 3]),
  ),
  o = () => [
    [
      `#aimhint`,
      i(`boot.aimHint`, `Click to throw · Esc or right click to cancel`),
    ],
    [`#btn-menu b`, a.menu],
    [`#quick [data-win="bag"]`, a.bag],
    [`#btn-all`, a.all],
    [`#btn-follow`, a.follow],
    [`#btn-hold`, a.hold],
    [`#btn-back`, a.backOff],
    [`#btn-ride`, a.ride],
    [`#btn-fly`, i(`boot.fly`, `Fly`)],
    [`#btn-tele`, i(`boot.teleport`, `Teleport`)],
    [`#btn-out`, a.recall],
    [`#btn-talk`, a.talk],
    [`#btn-party`, a.party],
    [`#btn-ball b`, i(`boot.ball`, `BALL`)],
    [`#btn-dodge`, a.dodge],
  ],
  s = () => {
    for (let [e, t] of o()) {
      let n = document.querySelector(e);
      n && !n.firstElementChild
        ? (n.textContent = t)
        : n?.firstChild?.nodeType === 3 && (n.firstChild.textContent = t);
    }
    (document.documentElement.style.setProperty(
      `--t-party-stats`,
      JSON.stringify(i(`boot.partyStats`, `Party stats`)),
    ),
      document.documentElement.style.setProperty(
        `--t-all`,
        JSON.stringify(a.every),
      ));
  };
(s(),
  r(s),
  await n(
    () => import(`./landing-HkF5GQn3.js`),
    __vite__mapDeps([4, 5, 3, 6, 2, 7, 8, 9, 10, 11]),
  ));
