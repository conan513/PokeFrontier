var e = `pmp.settings`,
  t = {
    "21:9": 21 / 9,
    "16:9": 16 / 9,
    "4:3": 4 / 3,
    "1:1": 1,
    "4:5": 4 / 5,
    "9:16": 9 / 16,
  },
  n = `aspect-frame`;
function r(e, t, n) {
  let r = (e) => Math.max(2, Math.floor(e / 2) * 2);
  return t / n > e
    ? { w: r(Math.min(t, n * e)), h: r(n) }
    : { w: r(t), h: r(Math.min(n, t / e)) };
}
function i() {
  try {
    return typeof frameElement < `u` && frameElement?.id === n;
  } catch {
    return !1;
  }
}
function a() {
  (i() ? parent : window).location.reload();
}
function o() {
  try {
    let e = JSON.parse(localStorage.getItem(`pmp.settings`) ?? `{}`)?.aspect;
    return typeof e == `string` && e in t ? e : `auto`;
  } catch {
    return `auto`;
  }
}
function s() {
  if (i() || o() === `auto`) return !1;
  let e = document.createElement(`iframe`);
  ((e.id = n),
    (e.src = location.href),
    (e.title = document.title),
    (e.allow = `autoplay; fullscreen; gamepad; clipboard-write; web-share; screen-wake-lock; display-capture`),
    (e.style.cssText = `border:0;display:block;background:#000`),
    (document.documentElement.style.cssText = `height:100%;background:#000`),
    (document.body.style.cssText = `margin:0;height:100%;overflow:hidden;background:#000;display:grid;place-items:center`),
    document.body.replaceChildren(e));
  let a = () => {
      let n = o();
      if (n === `auto`) return;
      let i = r(t[n], innerWidth, innerHeight);
      ((e.style.width = `${i.w}px`), (e.style.height = `${i.h}px`));
    },
    s = () => e.contentWindow?.focus();
  return (
    a(),
    addEventListener(`resize`, a),
    addEventListener(`storage`, (e) => {
      e.key === `pmp.settings` && a();
    }),
    addEventListener(`focus`, s),
    addEventListener(`pointerdown`, s),
    e.addEventListener(`load`, s),
    !0
  );
}
export { a as i, s as n, i as r, e as t };
