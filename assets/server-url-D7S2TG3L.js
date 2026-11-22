var e = (() => {
    let e = null;
    try {
      e = new URLSearchParams(location.search);
    } catch {}
    return e?.has(`offline`) ? `` : location.origin;
  })(),
  t = `v2026.11.21.3`,
  n = `5c8232a2413b`,
  r = () => `pmp.session@${e}`;
function i() {
  try {
    let e = JSON.parse(localStorage.getItem(r()) ?? `null`);
    return e &&
      typeof e.token == `string` &&
      typeof e.user == `string` &&
      Array.isArray(e.characters)
      ? { token: e.token, user: e.user, characters: e.characters }
      : null;
  } catch {
    return null;
  }
}
function a(e) {
  try {
    e
      ? localStorage.setItem(r(), JSON.stringify(e))
      : localStorage.removeItem(r());
  } catch {}
}
export { a, i, n, e as r, t };
