const origin = process.env.BASE_URL || "http://127.0.0.1:8090";
const username = `auth_${Math.random().toString(36).slice(2, 8)}`;
const password = "StrongPass123!";

const register = await fetch(`${origin}/api/register`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ username, password }),
});
const created = await register.json();
const login = await fetch(`${origin}/api/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ username, password }),
});
const session = await login.json();
const badLogin = await fetch(`${origin}/api/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ username, password: "wrong-password" }),
});
const allowedRegistrationChecks = [];
for (let index = 0; index < 4; index++) {
  const response = await fetch(`${origin}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "invalid name", password }),
  });
  allowedRegistrationChecks.push(response.status);
}
const limitedRegistration = await fetch(`${origin}/api/register`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ username: "invalid name", password }),
});
const privilegeAttempt = await fetch(`${origin}/api/mod/ban`, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    authorization: `Bearer ${created.token}`,
  },
  body: JSON.stringify({ user: username, reason: "authorization test" }),
});

console.log(JSON.stringify({
  registered: register.ok,
  registerTokenReturned: typeof created.token === "string",
  loginAccepted: login.ok,
  loginTokenReturned: typeof session.token === "string",
  badPasswordRejected: badLogin.status === 401,
  registrationAttemptsLimited: allowedRegistrationChecks.every(status => status === 400) && limitedRegistration.status === 429,
  adminNameDoesNotGrantPrivilege: privilegeAttempt.status === 403,
}, null, 2));

if (!register.ok || !login.ok || badLogin.status !== 401 || limitedRegistration.status !== 429 || privilegeAttempt.status !== 403) {
  process.exitCode = 1;
}
