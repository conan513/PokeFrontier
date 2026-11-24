export function canAccessLocalRomSource(req) {
  if (process.env.ROM_SOURCE_ALLOW_REMOTE === "1") return true;
  const address = String(req.socket?.remoteAddress ?? "").toLowerCase();
  const normalized = address.startsWith("::ffff:") ? address.slice(7) : address;
  return normalized === "::1" || normalized === "localhost" || normalized.startsWith("127.");
}