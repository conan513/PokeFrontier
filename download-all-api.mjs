#!/usr/bin/env node
/** 
 * Download ALL accessible API endpoints from pokem.onl
 * Based on reverse-engineered protocol from client-side code
 * 
 * This script tries all publicly accessible endpoints and
 * handles authentication-required ones gracefully.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = "https://pokem.onl";
const HEADERS = { "User-Agent": "Mozilla/5.0" };

// Simple cache directory
const cacheDir = path.join(__dirname, "api-cache-all");
fs.mkdirSync(cacheDir, { recursive: true });

// All publicly accessible API endpoints from protocol-http_paths.txt
// and reverse-engineered client knowledge
const PUBLIC_ENDPOINTS = [
  // Stats and info
  "/api/stats",
  "/api/status",
  "/api/ping",
  "/api/ping?server=local",
  "/api/ping?server=pokem.onl",
  
  // Events and world
  "/api/events",
  "/api/world/edits",
  "/api/world-events",
  "/api/channels",
  "/api/map/players",  // will likely fail without auth
  
  // Characters and accounts
  "/api/me",
  "/api/login",
  "/api/register",
  "/api/logout",
  "/api/characters",
  "/api/characters/",

  // Party and social
  "/api/parties",        // will likely fail without auth
  "/api/friends",
  "/api/mail",
  "/api/letter",
  "/api/letters",
  "/api/presence",

  // World and editing
  "/api/save",
  "/api/safety",
  "/api/stalls",
  "/api/stall",
  "/api/plaza",
  "/api/plaza/card",
  "/api/plaza/gift",
  "/api/plaza/send",

  // RP and chat
  "/api/rp",
  "/api/rp/buy",
  "/api/rp/referrer",
  "/api/rp/told",
  "/api/rp",

  // Guild and groups
  "/api/guild",
  "/api/leaders",

  // Workshop and economy
  "/api/workshop/draft",
  "/api/workshop/draft?kind=any",
  "/api/workshop/submit",
  "/api/workshop/mine",
  "/api/workshop/review",
  "/api/workshop/review/one",
  "/api/workshop/decide",

  // Match and ladder
  "/api/match",
  "/api/ladder",
  "/api/ladder?char=",
  "/api/ladder?format=",
  "/api/tale",
  "/api/tales",

  // Tourneys
  "/api/tourneys",
  "/api/tourney",

  // Moderation and staff
  "/api/report",
  "/api/mod/ban",

  // Media and sprites
  "/api/sprites/",
  "/api/sprites/",
  
  // Other
  "/api/card",
  "/api/tale",
  "/api/convert",
  "/api/silph",
  "/api/grace",
];

// Endpoints that likely need auth (we'll handle these gracefully)
const AUTH_ENDPOINTS = [
  "/api/me",
  "/api/parties",
  "/api/map/players",
  "/api/friends",
  "/api/mail",
  "/api/letter",
  "/api/letters",
  "/api/presence",
  "/api/save",
  "/api/workshop/draft",
  "/api/workshop/submit",
  "/api/workshop/mine",
  "/api/workshop/review",
  "/api/tale",
  "/api/tales",
  "/api/card",
];

let successCount = 0;
let errorCount = 0;
let skippedCount = 0;

async function downloadEndpoint(endpoint) {
  let url;
  
  // Handle sprite endpoints with ID
  if (endpoint.startsWith("/api/sprites/")) {
    const idMatch = endpoint.match(/\/api\/sprites\/(\d+)(?:\/shiny)?$/);
    if (idMatch) {
      const dexId = idMatch[1];
      const isShiny = idMatch[2] === "/shiny";
      url = new URL(`${BASE}/api/sprites/${dexId}`);
      if (isShiny) url.searchParams.set("shiny", "1");
    } else {
      // Generic sprite endpoint
      url = new URL(endpoint, BASE);
    }
  } else {
    url = new URL(endpoint, BASE);
  }

  console.log(`\n[${successCount + errorCount + skippedCount + 1}/${PUBLIC_ENDPOINTS.length + AUTH_ENDPOINTS.length}] ${url.href}`);
  
  try {
    const res = await fetch(url, { headers: HEADERS });
    
    // Determine filename
    let filename;
    const contentType = res.headers.get("content-type") || "";
    
    // Check if it's a sprite request
    if (url.pathname.includes("/sprites/")) {
      const spriteMatch = url.pathname.match(/\/sprites\/(\d+)(?:\/shiny)?$/);
      if (spriteMatch) {
        const dexId = spriteMatch[1];
        filename = path.join(cacheDir, `${dexId}${url.searchParams.has("shiny") ? "-shiny" : ""}.bin`);
      } else {
        filename = path.join(cacheDir, `${url.pathname.replace(/\//g, "_")}.bin`);
      }
    } else {
      // For JSON responses
      let data;
      if (contentType.includes("application/json") || url.pathname.endsWith(".json")) {
        data = await res.json();
        filename = path.join(cacheDir, `${url.pathname.replace(/\//g, "_").replace(/_/g, "-")}.json`);
      } else {
        const text = await res.text();
        filename = path.join(cacheDir, `${url.pathname.replace(/\//g, "_").replace(/_/g, "-")}.txt`);
        // Save first 500 chars preview in console
        console.log(`   Response (first 200 chars): ${text.substring(0, 200)}`);
      }
      
      if (data) {
        fs.writeFileSync(filename, JSON.stringify(data, null, 2));
        console.log(`   ↳ JSON saved (ok: ${data.ok !== undefined ? data.ok : "unknown"})`);
      } else {
        fs.writeFileSync(filename, text);
        console.log(`   ↳ Text saved (${text.length} chars)`);
      }
    }
    
    if (!filename && res.ok) {
      // Default: save as JSON if ok
      const data = await res.json();
      filename = path.join(cacheDir, `${url.pathname.replace(/\//g, "_").replace(/_/g, "-")}.json`);
      fs.writeFileSync(filename, JSON.stringify(data, null, 2));
    }
    
    if (res.ok) {
      successCount++;
      console.log(`   ✓ Downloaded: ${path.basename(filename)}`);
      return true;
    } else {
      errorCount++;
      const errorText = await res.text().catch(() => "unknown error");
      console.log(`   ✗ Error ${res.status}: ${errorText.substring(0, 100)}`);
      return false;
    }
    
  } catch (err) {
    errorCount++;
    console.log(`   ✗ Network error: ${err.message}`);
    return false;
  }
}

// Main execution
console.log("=" .repeat(60));
console.log("DOWNLOADING ALL ACCESSIBLE API ENDPOINTS");
console.log("pokem.onl - Reverse engineered protocol");
console.log("=" .repeat(60));

console.log("\n--- PUBLIC ENDPOINTS (no auth required) ---");
for (const endpoint of PUBLIC_ENDPOINTS) {
  await downloadEndpoint(endpoint);
}

// Wait a bit then try auth endpoints
console.log("\n--- AUTH-REQUIRED ENDPOINTS (may fail) ---");
for (const endpoint of AUTH_ENDPOINTS) {
  // Skip if it's a sprite endpoint already handled
  if (endpoint.startsWith("/api/sprites/")) continue;
  await downloadEndpoint(endpoint);
}

console.log("\n" + "=".repeat(60));
console.log(`RESULTS:`);
console.log(`  ✓ Successful: ${successCount}`);
console.log(`  ✗ Errors: ${errorCount}`);
console.log(`  ⚠ Skipped: ${skippedCount}`);
console.log("=" .repeat(60));

// List downloaded files
console.log("\n--- Downloaded files ---");
const downloadedFiles = fs.readdirSync(cacheDir);
for (const file of downloadedFiles.sort()) {
  const filePath = path.join(cacheDir, file);
  const stat = fs.statSync(filePath);
  const size = stat.size < 1024 ? `${stat.size} bytes` : stat.size < 1024 * 1024 ? `${(stat.size / 1024).toFixed(1)} KB` : `${(stat.size / (1024 * 1024)).toFixed(1)} MB`;
  console.log(`  ${file} (${size})`);
}