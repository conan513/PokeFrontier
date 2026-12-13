import crypto from "node:crypto";
import {
  users, characters, deletedCharacters, emailTokens, saves, tokens, loginAttempts, saveMap, letters,
} from "../state.js";
import { json, auth, allowAccountCreation, getUserRoles, extractBadgeIds } from "../utils.js";

const DELETED_CHARACTER_TTL = 30 * 24 * 60 * 60_000;
const EMAIL_TOKEN_TTL = 30 * 60_000;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return crypto.scryptSync(password, salt, 64).toString("hex") + `:${salt}`;
}

function passwordMatches(user, password) {
  const stored = user?.passwordHash;
  if (typeof stored !== "string") return false;
  if (stored.includes(":")) {
    const [hash, salt] = stored.split(":");
    if (!/^[a-f\d]{128}$/i.test(hash) || !/^[a-f\d]{32}$/i.test(salt)) return false;
    return crypto.timingSafeEqual(Buffer.from(hash, "hex"), crypto.scryptSync(password, salt, 64));
  }
  if (!/^[a-f\d]{64}$/i.test(stored)) return false;
  return crypto.timingSafeEqual(
    Buffer.from(stored, "hex"),
    crypto.createHash("sha256").update(password).digest(),
  );
}

function mailConfiguration() {
  const endpoint = process.env.EMAIL_DELIVERY_URL;
  const token = process.env.EMAIL_DELIVERY_TOKEN;
  const publicUrl = process.env.PUBLIC_BASE_URL;
  if (!endpoint || !token || !publicUrl) return null;
  try {
    const endpointUrl = new URL(endpoint);
    const publicBaseUrl = new URL(publicUrl);
    if (!["http:", "https:"].includes(endpointUrl.protocol)
      || !["http:", "https:"].includes(publicBaseUrl.protocol)) return null;
    return { endpointUrl, token, publicBaseUrl };
  } catch {
    return null;
  }
}

function digestToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function createEmailToken(kind, username, email) {
  const token = crypto.randomBytes(32).toString("base64url");
  emailTokens.set(digestToken(token), {
    kind,
    username,
    email,
    expiresAt: Date.now() + EMAIL_TOKEN_TTL,
  });
  saveMap("email-tokens", emailTokens);
  return token;
}

function consumeEmailToken(token, kind) {
  if (typeof token !== "string" || !token) return null;
  const digest = digestToken(token);
  const record = emailTokens.get(digest);
  if (!record || record.kind !== kind || record.expiresAt <= Date.now()) {
    if (record) {
      emailTokens.delete(digest);
      saveMap("email-tokens", emailTokens);
    }
    return null;
  }
  emailTokens.delete(digest);
  saveMap("email-tokens", emailTokens);
  return record;
}

async function sendEmailLink(kind, username, email, language = "en") {
  const config = mailConfiguration();
  if (!config) return false;
  const token = createEmailToken(kind, username, email);
  const link = new URL("/", config.publicBaseUrl);
  link.searchParams.set(kind === "verify" ? "verify" : "reset", token);
  const subject = kind === "verify" ? "Verify your Pokéfrontier email" : "Reset your Pokéfrontier password";
  const text = kind === "verify"
    ? `Confirm your email address (${language}): ${link.href}`
    : `Choose a new password (${language}): ${link.href}`;
  try {
    const response = await fetch(config.endpointUrl, {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ to: email, subject, text }),
    });
    if (!response.ok) throw new Error(`Email delivery failed with status ${response.status}`);
  } catch (error) {
    emailTokens.delete(digestToken(token));
    saveMap("email-tokens", emailTokens);
    throw error;
  }
  return true;
}

function listDeletedCharacters(username) {
  const now = Date.now();
  let changed = false;
  const deleted = [];
  for (const [id, record] of deletedCharacters) {
    if (!record || record.until <= now) {
      deletedCharacters.delete(id);
      changed = true;
      continue;
    }
    if (record.user?.toLowerCase() === username.toLowerCase()) {
      deleted.push({ ...buildPublicChar(record), until: record.until });
    }
  }
  if (changed) saveMap("deleted-characters", deletedCharacters);
  return deleted.sort((a, b) => b.until - a.until);
}

function buildPublicChar(c) {
  const base = { ...c };
  delete base.user;
  delete base.deletedAt;
  delete base.until;
  const saveRecord = saves.get(`${c.id}:MAIN`) ?? saves.get(c.id);
  if (!saveRecord) return base;
  const data = saveRecord.data && typeof saveRecord.data === "object" ? saveRecord.data : {};
  const progress = data.progress && typeof data.progress === "object" ? data.progress : {};
  const party = Array.isArray(data.party) ? data.party : [];
  const team = party
    .map((mon) => {
      if (typeof mon === "number") return mon;
      if (Array.isArray(mon)) return Number(mon[0]);
      return Number(mon?.national ?? mon?.dex ?? mon?.species ?? mon?.id);
    })
    .filter((n) => Number.isFinite(n) && n > 0)
    .slice(0, 6);
  const badges = extractBadgeIds(progress).length;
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
    saveMap("tokens", tokens);
    json(res, 200, { token, user: username, characters: [], deleted: [] });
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
      for (const [cId, char] of deletedCharacters) {
        if (char.user === oldUsername) {
          char.user = username;
          deletedCharacters.set(cId, char);
        }
      }
      saveMap("deleted-characters", deletedCharacters);
    }

    const newToken = crypto.randomBytes(24).toString("hex");
    tokens.set(newToken, { username });
    saveMap("tokens", tokens);
    json(res, 200, {
      ok: true,
      token: newToken,
      user: username,
      characters: userChars,
      deleted: listDeletedCharacters(username),
    });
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

    const passwordValid = passwordMatches(user, password);
    if (passwordValid && !user.passwordHash.includes(":")) {
      user.passwordHash = hashPassword(password);
      users.set(username, user);
      saveMap("users", users);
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
    saveMap("tokens", tokens);
    const chars = [...characters.values()].filter((c) => c.user === user.username).map(buildPublicChar);
    json(res, 200, {
      token,
      user: user.username,
      characters: chars,
      deleted: listDeletedCharacters(user.username),
    });
    return;
  }

  if (url.pathname === "/api/logout" && req.method === "POST") {
    const value = req.headers.authorization ?? "";
    if (value.startsWith("Bearer ") && tokens.delete(value.slice(7))) {
      saveMap("tokens", tokens);
    }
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
      name: chars[0]?.name ?? account.username,
      characters: chars,
      deleted: listDeletedCharacters(account.username),
      mod: userRoles.includes("mod") || userRoles.includes("admin"),
      roles: userRoles,
      ...(userRecord?.flair ? { flair: userRecord.flair } : {}),
      ...(userRecord?.country ? { country: userRecord.country } : {}),
      ...(userRecord?.patreon ? { patreon: userRecord.patreon } : {}),
    });
    return;
  }

  if (url.pathname === "/api/rules/agree" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const version = Number.isInteger(body?.version) && body.version > 0 ? body.version : 1;
    const key = account.username.toLowerCase();
    const userRecord = users.get(key);
    if (userRecord) {
      userRecord.rulesVersion = version;
      userRecord.rulesAgreedAt = Date.now();
      users.set(key, userRecord);
      saveMap("users", users);
    }
    json(res, 200, { ok: true, version });
    return;
  }

  if (url.pathname === "/api/newgame" && req.method === "GET") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const count = [...characters.values()].filter((char) => char.user === account.username).length;
    if (count >= 6) {
      json(res, 403, { ok: false, text: "This account already has the maximum of six characters." });
      return;
    }
    json(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/characters" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if ([...characters.values()].filter((char) => char.user === account.username).length >= 6) {
      json(res, 403, { ok: false, text: "This account already has the maximum of six characters." });
      return;
    }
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

  const restoreMatch = url.pathname.match(/^\/api\/characters\/([^/]+)\/restore$/);
  if (restoreMatch && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const id = decodeURIComponent(restoreMatch[1]);
    const deleted = deletedCharacters.get(id);
    if (!deleted || deleted.user !== account.username || deleted.until <= Date.now()) {
      if (deleted?.until <= Date.now()) {
        deletedCharacters.delete(id);
        saveMap("deleted-characters", deletedCharacters);
      }
      json(res, 404, { reason: "deleted character not found" });
      return;
    }
    if ([...characters.values()].filter((char) => char.user === account.username).length >= 6) {
      json(res, 403, { reason: "This account already has the maximum of six characters." });
      return;
    }
    const { deletedAt: _deletedAt, until: _until, ...character } = deleted;
    characters.set(id, character);
    deletedCharacters.delete(id);
    saveMap("characters", characters);
    saveMap("deleted-characters", deletedCharacters);
    json(res, 200, { ok: true, character: buildPublicChar(character) });
    return;
  }

  if (/^\/api\/characters\/[^/]+$/.test(url.pathname) && req.method === "DELETE") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const id = url.pathname.split("/").pop();
    const char = characters.get(id);
    if (!char || char.user !== account.username) { json(res, 404, { reason: "character not found" }); return; }
    const now = Date.now();
    deletedCharacters.set(id, { ...char, deletedAt: now, until: now + DELETED_CHARACTER_TTL });
    characters.delete(id);
    saveMap("characters", characters);
    saveMap("deleted-characters", deletedCharacters);
    json(res, 200, { ok: true, until: now + DELETED_CHARACTER_TTL });
    return;
  }

  if (/^\/api\/characters\/[^/]+$/.test(url.pathname) && req.method === "PATCH") {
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

  if (url.pathname === "/api/email" && req.method === "GET") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    const user = users.get(account.username.toLowerCase());
    json(res, 200, {
      ok: true,
      email: typeof user?.email === "string" ? user.email : null,
      verified: user?.emailVerified === true,
    });
    return;
  }

  if (url.pathname === "/api/email" && req.method === "POST") {
    const account = auth(req);
    if (!account) { json(res, 401, { reason: "login required" }); return; }
    if (!mailConfiguration()) {
      json(res, 503, { ok: false, error: "email_unavailable", reason: "Email delivery is not configured on this server." });
      return;
    }
    const email = String(body?.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      json(res, 400, { reason: "A valid email address is required." });
      return;
    }
    const userKey = account.username.toLowerCase();
    const user = users.get(userKey);
    if (!user) { json(res, 401, { reason: "login required" }); return; }
    if (user.emailVerified && !passwordMatches(user, String(body?.password ?? ""))) {
      json(res, 401, { reason: "Current password is required to change a verified email." });
      return;
    }
    const alreadyUsed = [...users.entries()]
      .some(([key, other]) => key !== userKey && other.email?.toLowerCase() === email);
    if (alreadyUsed) { json(res, 409, { reason: "That email address is already in use." }); return; }

    await sendEmailLink("verify", account.username, email, String(body?.lang ?? "en").slice(0, 16));
    user.email = email;
    user.emailVerified = false;
    users.set(userKey, user);
    saveMap("users", users);
    json(res, 200, { ok: true, email, verified: false, sent: true });
    return;
  }

  if (url.pathname === "/api/email/verify" && req.method === "POST") {
    const record = consumeEmailToken(body?.token, "verify");
    const user = record && users.get(record.username.toLowerCase());
    if (!user || user.email !== record.email) {
      json(res, 400, { reason: "This email link is invalid or has expired." });
      return;
    }
    user.emailVerified = true;
    users.set(record.username.toLowerCase(), user);
    saveMap("users", users);
    json(res, 200, { ok: true });
    return;
  }

  if (url.pathname === "/api/reset/request" && req.method === "POST") {
    if (!mailConfiguration()) {
      json(res, 503, { ok: false, error: "email_unavailable", reason: "Email delivery is not configured on this server." });
      return;
    }
    const username = String(body?.name ?? "").trim().toLowerCase();
    const user = users.get(username);
    if (user?.email && user.emailVerified) {
      await sendEmailLink("reset", user.username, user.email, String(body?.lang ?? "en").slice(0, 16));
    }
    json(res, 200, { ok: true, sent: !!(user?.email && user.emailVerified) });
    return;
  }

  if (url.pathname === "/api/reset" && req.method === "POST") {
    const record = consumeEmailToken(body?.token, "reset");
    const user = record && users.get(record.username.toLowerCase());
    if (!user || !user.emailVerified || user.email !== record.email) {
      json(res, 400, { reason: "This password-reset link is invalid or has expired." });
      return;
    }
    const password = String(body?.password ?? "");
    if (password.length < 6 || password.length > 128) {
      json(res, 400, { reason: "Password must be between 6 and 128 characters." });
      return;
    }
    user.passwordHash = hashPassword(password);
    users.set(record.username.toLowerCase(), user);
    saveMap("users", users);
    let revokedTokens = false;
    for (const [token, session] of tokens) {
      if (session.username.toLowerCase() === record.username.toLowerCase()) {
        tokens.delete(token);
        revokedTokens = true;
      }
    }
    if (revokedTokens) saveMap("tokens", tokens);
    json(res, 200, { ok: true });
    return;
  }


  return res.writableEnded;
}
