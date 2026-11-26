import crypto from "node:crypto";
import { users, characters, saves, tokens, loginAttempts, saveMap, letters } from "../state.js";
import { json, auth, allowAccountCreation, getUserRoles } from "../utils.js";

function buildPublicChar(c) {
  const { user, ...base } = c;
  const saveRecord = saves.get(`${c.id}:MAIN`) ?? saves.get(c.id);
  if (!saveRecord) return base;
  const data = saveRecord.data && typeof saveRecord.data === "object" ? saveRecord.data : {};
  const progress = data.progress && typeof data.progress === "object" ? data.progress : {};
  const party = Array.isArray(data.party) ? data.party : [];
  const team = party
    .map((m) => (typeof m === "number" ? m : Number(m?.dex ?? m?.species ?? m?.id)))
    .filter((n) => Number.isFinite(n) && n > 0)
    .slice(0, 6);
  const badges = Array.isArray(progress.badges) ? progress.badges.length : 0;
  const caught = Array.isArray(progress.caught) ? progress.caught.length : 0;
  const level = Number(data.trainerLevel);
  return {
    ...base,
    region: typeof data.region === "string" && data.region ? data.region : base.region,
    ...(saveRecord.savedAt ? { savedAt: saveRecord.savedAt } : {}),
    ...(data.look || base.look ? { look: data.look ?? base.look } : {}),
    ...(team.length ? { team } : {}),
    ...(Number.isFinite(level) && level > 0 ? { level } : {}),
    badges,
    caught,
  };
}

export async function handleAuthRoutes(req, res, url, body) {
  if (url.pathname === "/api/register" && req.method === "POST") {
    if (!allowAccountCreation(req, res)) return;
    const username = String(body?.username ?? "").trim();
    const password = String(body?.password ?? "");
    if (!/^[-_a-zA-Z0-9]{3,24}$/.test(username)) {
      json(res, 400, { reason: "3–24 letters, numbers, hyphens or underscores" });
      return;
    }
    if (password.length < 6) {
      json(res, 400, { reason: "Password must be at least 6 characters" });
      return;
    }
    if (users.has(username.toLowerCase())) {
      json(res, 409, { reason: "Username is already in use" });
      return;
    }
    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = crypto.scryptSync(password, salt, 64).toString("hex") + `:${salt}`;
    const user = { username, passwordHash };
    users.set(username.toLowerCase(), user);
    saveMap("users", users);
    const token = crypto.randomBytes(24).toString("hex");
    tokens.set(token, { username });
    json(res, 200, { token, user: username, characters: [] });
    return;
  }

  if (url.pathname === "/api/convert" && req.method === "POST") {
    if (!allowAccountCreation(req, res)) return;
    const tokenHeader = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7).trim()
      : null;
    const guestToken = tokenHeader || body?.token || "";
    const session = tokens.get(guestToken);
    const username = String(body?.username ?? "").trim();
    const password = String(body?.password ?? "");

    if (!/^[-_a-zA-Z0-9]{3,24}$/.test(username)) {
      json(res, 400, { reason: "3–24 letters, numbers, hyphens or underscores" });
      return;
    }
    if (password.length < 6) {
      json(res, 400, { reason: "Password must be at least 6 characters" });
      return;
    }
    if (users.has(username.toLowerCase())) {
      json(res, 409, { reason: "Username is already in use" });
      return;
    }

    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = crypto.scryptSync(password, salt, 64).toString("hex") + `:${salt}`;
    const user = { username, passwordHash };
    users.set(username.toLowerCase(), user);
    saveMap("users", users);

    const oldUsername = session?.username;
    const userChars = [];
    if (oldUsername) {
      for (const [cId, char] of characters.entries()) {
        if (char.user === oldUsername) {
          char.user = username;
          characters.set(cId, char);
          userChars.push(buildPublicChar(char));
        }
      }
      saveMap("characters", characters);
    }

    const newToken = crypto.randomBytes(24).toString("hex");
    tokens.set(newToken, { username });
    json(res, 200, { ok: true, token: newToken, user: username, characters: userChars });
    return;
  }

  if (url.pathname === "/api/login" && req.method === "POST") {
    const username = String(body?.username ?? "").trim().toLowerCase();
    const user = users.get(username);
    const password = String(body?.password ?? "");

    const ip = req.socket.remoteAddress || "local";
    const attempts = loginAttempts.get(ip) || { count: 0, resetAt: Date.now() + 60000 };
    if (Date.now() > attempts.resetAt) { attempts.count = 0; attempts.resetAt = Date.now() + 60000; }
    if (attempts.count >= 15) {
      json(res, 429, { reason: "Too many failed attempts. Try again in a minute." });
      return;
    }

    if (user?.banned || (user?.bannedUntil && user.bannedUntil > Date.now())) {
      json(res, 403, { reason: "Account is suspended" + (user.banReason ? `: ${user.banReason}` : ".") });
      return;
    }

    let passwordValid = false;
    if (user?.passwordHash?.includes(`:`)) {
      const [stored, salt] = user.passwordHash.split(`:`);
      passwordValid = crypto.timingSafeEqual(Buffer.from(stored, "hex"), crypto.scryptSync(password, salt, 64));
    } else if (user?.passwordHash) {
      const legacy = crypto.createHash("sha256").update(password).digest("hex");
      passwordValid = crypto.timingSafeEqual(Buffer.from(user.passwordHash, "hex"), Buffer.from(legacy, "hex"));
      if (passwordValid) {
        const salt = crypto.randomBytes(16).toString("hex");
        user.passwordHash = crypto.scryptSync(password, salt, 64).toString("hex") + `:${salt}`;
        users.set(username, user);
        saveMap("users", users);
      }
    }
    if (!user || !passwordValid) {
      attempts.count++;
      loginAttempts.set(ip, attempts);
      json(res, 401, { reason: "Incorrect username or password" });
      return;
    }
    loginAttempts.delete(ip);
    const token = crypto.randomBytes(24).toString("hex");
    tokens.set(token, { username: user.username });
    const chars = [...characters.values()].filter((c) => c.user === user.username).map(buildPublicChar);
    json(res, 200, { token, user: user.username, characters: chars });
    return;
  }

  if (url.pathname === "/api/logout" && req.method === "POST") {
    const value = req.headers.authorization ?? "";
    if (value.startsWith("Bearer ")) tokens.delete(value.slice(7));
    json(res, 200, {});
    return;
  }

  if (url.pathname === "/api/me" && req.method === "GET") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const userRoles = getUserRoles(account.username);
    const userRecord = users.get(account.username.toLowerCase());
    const chars = [...characters.values()].filter((c) => c.user === account.username).map(buildPublicChar);
    json(res, 200, {
      user: account.username,
      characters: chars,
      mod: userRoles.includes("mod") || userRoles.includes("admin"),
      roles: userRoles,
      ...(userRecord?.flair ? { flair: userRecord.flair } : {}),
      ...(userRecord?.country ? { country: userRecord.country } : {}),
      ...(userRecord?.patreon ? { patreon: userRecord.patreon } : {}),
    });
    return;
  }

  if (url.pathname === "/api/characters" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const name = String(body?.name ?? "").trim();
    if (!/^.{1,24}$/.test(name)) { json(res, 400, { reason: "Name must be 1–24 characters" }); return; }
    const id = crypto.randomBytes(8).toString("hex");
    const char = { id, name, region: "world-kanto", user: account.username };
    characters.set(id, char);
    saveMap("characters", characters);
    const { user, ...publicChar } = char;
    json(res, 200, publicChar);
    return;
  }

  if (url.pathname.startsWith("/api/characters/") && req.method === "DELETE") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const id = url.pathname.split("/").pop();
    const char = characters.get(id);
    if (!char || char.user !== account.username) { json(res, 404, { reason: "character not found" }); return; }
    characters.delete(id);
    saveMap("characters", characters);
    json(res, 200, {});
    return;
  }

  if (url.pathname.startsWith("/api/characters/") && req.method === "PATCH") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const id = url.pathname.split("/").pop();
    const char = characters.get(id);
    if (!char || char.user !== account.username) { json(res, 404, { reason: "character not found" }); return; }
    const newName = String(body?.name ?? "").trim();
    if (!/^.{1,24}$/.test(newName)) { json(res, 400, { reason: "Name must be 1–24 characters" }); return; }
    char.name = newName;
    characters.set(id, char);
    saveMap("characters", characters);
    json(res, 200, { ok: true, name: newName });
    return;
  }


  return res.writableEnded;
}
