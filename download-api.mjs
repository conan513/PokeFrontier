#!/usr/bin/env node
/** 
 * Download script for pokem.onl API endpoints
 * Based on reverse-engineered protocol from client-side code
 * 
 * Usage: node download-api.mjs <endpoint> [params]
 * 
 * Examples:
 *   node download-api.mjs /api/stats
 *   node download-api.mjs /api/ping?server=local
 *   node download-api.mjs /api/parties
 *   node download-api.mjs /api/events
 *   node download-api.mjs /api/sprites/1
 *   node download-api.mjs /api/map/players
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = "https://pokem.onl";
const HEADERS = { "User-Agent": "Mozilla/5.0" };

// Simple cache directory
const cacheDir = path.join(__dirname, "api-cache");
fs.mkdirSync(cacheDir, { recursive: true });

// Parse command line arguments
const args = process.argv.slice(2);
if (args.length < 1) {
  console.error("Usage: node download-api.mjs <endpoint> [params]");
  console.error("Endpoints:");
  console.error("  /api/stats          - Server statistics");
  console.error("  /api/ping           - Server ping");
  console.error("  /api/ping?server=x  - Ping with server name");
  console.error("  /api/events         - Events list");
  console.error("  /api/parties        - Active parties");
  console.error("  /api/world/edits    - World edits");
  console.error("  /api/sprites/<id>   - Pokemon sprite (id required)");
  console.error("  /api/map/players    - Player positions");
  process.exit(1);
}

const endpoint = args[0];
const params = args.slice(1).join(" ");

// Build URL
let url;
try {
  if (endpoint.startsWith("/api/sprites/")) {
    // /api/sprites/<id> or /api/sprites/<id>/shiny
    const idMatch = endpoint.match(/^\/api\/sprites\/(\d+)(?:\/shiny)?$/);
    if (!idMatch) {
      console.error("Invalid sprite endpoint format. Use: /api/sprites/<id> [/shiny]");
      process.exit(1);
    }
    const dexId = idMatch[1];
    const isShiny = idMatch[2] === "/shiny";
    url = new URL(`${BASE}/api/sprites/${dexId}`);
    if (isShiny) url.searchParams.set("shiny", "1");
  } else {
    url = new URL(endpoint, BASE);
  }
} catch (e) {
  console.error("Error building URL:", e.message);
  process.exit(1);
}

// Special handling for ping with query params
if (endpoint.includes("/api/ping")) {
  url = new URL(`${BASE}/api/ping`);
  if (params.includes("server")) {
    url.searchParams.set("server", params.split("=")[1] || "local");
  }
}

// Special handling for world/edits with region
if (endpoint.includes("/api/world/edits")) {
  url = new URL(`${BASE}/api/world/edits`);
  if (params) {
    url.searchParams.set("region", params);
  }
}

// Special handling for map/players
if (endpoint.includes("/api/map/players")) {
  url = new URL(`${BASE}/api/map/players`);
}

// Fetch the data
console.log(`Fetching: ${url.href}...`);
try {
  const res = await fetch(url, { headers: HEADERS });

  if (!res.ok) {
    console.error(`HTTP error: ${res.status} ${res.statusText}`);
    // Try to read error body
    const errorText = await res.text();
    console.error("Response body:", errorText.substring(0, 500));
    process.exit(1);
  }

  // Determine file type and name
  const contentType = res.headers.get("content-type") || "";
  const filename = getFilename(url, contentType, endpoint);

  console.log(`Saving to: ${filename}`);

  // Handle different content types
  if (contentType.includes("application/json")) {
    const data = await res.json();
    fs.writeFileSync(filename, JSON.stringify(data, null, 2));
    console.log(`✓ Downloaded JSON (${data?.ok ? "ok" : "error"})`);
  } else if (contentType.includes("application/octet-stream") || url.pathname.includes("/sprites/")) {
    const buf = Buffer.from(await res.arrayBuffer());
    fs.writeFileSync(filename, buf);
    console.log(`✓ Downloaded ${buf.length} bytes`);
  } else {
    const text = await res.text();
    fs.writeFileSync(filename, text);
    console.log(`✓ Downloaded ${text.length} chars`);
  }

  console.log(`Saved: ${filename}`);

} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}

// Helper function to determine filename
function getFilename(url, contentType, endpoint) {
  const pathname = url.pathname;
  
  // Sprite files - check endpoint for /shiny
  const spriteMatch = endpoint.match(/\/api\/sprites\/(\d+)(?:\/shiny)?$/);
  if (spriteMatch) {
    const dexId = spriteMatch[1];
    const isShiny = endpoint.includes("/shiny");
    return path.join(cacheDir, `${dexId}${isShiny ? "-shiny" : ""}.bin`);
  }
  
  // Map files pattern
  const mapMatch = pathname.match(/\/maps\/([^/]+(?:\.[^/]+)?)$/);
  if (mapMatch) {
    const name = mapMatch[1].replace(/\./g, "_");
    return path.join(cacheDir, `map_${name}.png`);
  }
  
  // Default: use endpoint with hash
  let name = endpoint.replace(/^\//, "").replace(/[^a-zA-Z0-9]/g, "_");
  if (!name || name.match(/^_+$/)) {
    name = "api-response";
  }
  return path.join(cacheDir, `${name}.json`);
}