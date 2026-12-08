import { auth, json } from "../utils.js";
import { issueJoinTicket } from "../join-tickets.js";

const TARGETS = new Map([
  ["chat", "/api/chat/socket"],
  ["line", "/api/line"],
  ["presence", "/api/presence"],
]);

function targetQuery(to, url) {
  const params = new URLSearchParams();
  if (to === "world") {
    for (const name of ["region", "n", "c", "ev", "watch", "seam"]) {
      const value = url.searchParams.get(name);
      if (value !== null) params.set(name, value);
    }
  } else if (to === "chat") {
    const langs = (url.searchParams.get("langs") ?? "")
      .split(",")
      .filter((language) => /^[a-z]{2}(?:-[a-z]{2,8})?$/i.test(language))
      .slice(0, 20);
    if (langs.length) params.set("langs", langs.join(","));
  } else if (to === "line") {
    const server = url.searchParams.get("server") || process.env.SERVER_ID || "local";
    params.set("server", server.slice(0, 40));
  } else if (to === "presence") {
    const character = url.searchParams.get("c") ?? "";
    if (!/^[\w-]{1,80}$/.test(character)) return null;
    params.set("c", character);
  }
  return params;
}

export function handleJoinRoute(req, res, url) {
  if (url.pathname !== "/api/join" || req.method !== "GET") return false;

  const account = auth(req);
  if (!account) {
    json(res, 401, { reason: "login required" });
    return true;
  }

  let to = url.searchParams.get("to") ?? "";
  if (!to && url.searchParams.has("region") && url.searchParams.has("c")) to = "world";
  const pathname = TARGETS.get(to) ?? (to === "world" ? "/ws" : null);
  const params = pathname && targetQuery(to, url);
  if (!pathname || !params) {
    json(res, 400, { reason: "invalid join target" });
    return true;
  }

  const token = req.headers.authorization.slice("Bearer ".length).trim();
  const protocol = req.socket.encrypted ? "https:" : "http:";
  const base = new URL(`${protocol}//${req.headers.host}`);
  const at = new URL(pathname, base);
  at.search = params.toString();
  json(res, 200, {
    at: at.href,
    ticket: issueJoinTicket(token, pathname),
  });
  return true;
}
