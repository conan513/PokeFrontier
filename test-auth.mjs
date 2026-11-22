const origin = "http://127.0.0.1:8082";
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

console.log(JSON.stringify({
  registered: register.ok,
  registerTokenReturned: typeof created.token === "string",
  loginAccepted: login.ok,
  loginTokenReturned: typeof session.token === "string",
  badPasswordRejected: badLogin.status === 401,
}, null, 2));
