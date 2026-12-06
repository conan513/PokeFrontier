import { auth, json } from "../utils.js";

const PAYMENT_PATHS = new Map([
  ["/api/credits", new Set(["GET"])],
  ["/api/credits/pass", new Set(["POST"])],
  ["/api/credits/piece", new Set(["POST"])],
  ["/api/afdian/credits", new Set(["POST"])],
  ["/api/stripe/codes", new Set(["GET"])],
  ["/api/stripe/credits", new Set(["POST"])],
  ["/api/stripe/manage", new Set(["POST"])],
  ["/api/stripe/redeem", new Set(["POST"])],
]);

export function handleProviderRoutes(req, res, url) {
  const methods = PAYMENT_PATHS.get(url.pathname);
  if (!methods?.has(req.method)) return false;

  if (!auth(req)) {
    json(res, 401, { ok: false, error: "login_required", reason: "login required" });
    return true;
  }

  json(res, 503, {
    ok: false,
    error: "payments_unavailable",
    text: "Credit purchases and subscriptions are not configured on this server.",
    reason: "Payment provider integration is not configured.",
  });
  return true;
}
