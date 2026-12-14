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

  let to = url.searchParams.get("to") ?? "";
  if (!to && url.searchParams.has("region") && url.searchParams.has("c")) to = "world";
  const account = auth(req);
  if (!account) {
    console.warn("[JOIN DEBUG] rejected unauthenticated join request", {
      target: to || "unknown",
      region: url.searchParams.get("region"),
      channel: url.searchParams.get("n"),
      event: url.searchParams.get("ev"),
    });
    const status = to === "chat" && !req.headers.authorization ? 403 : 401;
    json(res, status, { reason: "login required" });
    return true;
  }

  const pathname = TARGETS.get(to) ?? (to === "world" ? "/ws" : null);
  const params = pathname && targetQuery(to, url);
  if (!pathname || !params) {
    console.warn("[JOIN DEBUG] rejected invalid join target", {
      target: to || "unknown",
      region: url.searchParams.get("region"),
      channel: url.searchParams.get("n"),
    });
    json(res, 400, { reason: "invalid join target" });
    return true;
  }

  const token = req.headers.authorization.slice("Bearer ".length).trim();
  const protocol = req.socket.encrypted ? "https:" : "http:";
  const base = new URL(`${protocol}//${req.headers.host}`);
  const at = new URL(pathname, base);
  at.search = params.toString();
  console.info("[JOIN DEBUG] issued join ticket", {
    target: to,
    endpoint: `${at.origin}${at.pathname}`,
    region: params.get("region"),
    channel: params.get("n"),
    event: params.get("ev"),
  });
  json(res, 200, {
    at: at.href,
    ticket: issueJoinTicket(token, pathname),
  });
  return true;
}
