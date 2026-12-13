import crypto from "node:crypto";
import { WebSocket } from "ws";
import { economy, stalls, gymState, itemSaleData, gameCornerData, wardrobeData, activeDigHits, regionDigSites, saveMap, charWardrobes, saves } from "../state.js";
import { getActiveDigSites, getDigSiteKind, pickDigLoot } from "../dig.js";

function processEconomy(ctx, message) {

  const type = message.t;
  if (!["mart", "corner", "wardrobe", "tour", "dig"].includes(type)) return false;

  const { ws, char, account, id, charId } = ctx;
  const room = ctx.room;
  const currentRegion = ctx.currentRegion;

      if (type === "mart") {
        const op = message.op;
        const askField = message.ask !== undefined ? { ask: message.ask } : {};
        if (op === "visit") {
          ws.send(JSON.stringify({
            t: "mart",
            ok: true,
            op: "seen",
            mart: message.mart ?? "",
            rev: message.rev ?? Date.now(),
            ...(message.floor !== undefined ? { floor: message.floor } : {}),
            ...(message.slot !== undefined ? { slot: message.slot } : {}),
            ...askField,
          }));
          return;
        }

        const saveKey = `${charId}:MAIN`;
        const save = saves.get(saveKey);
        const persistMartSave = (moneyDelta, itemsDelta) => {
          if (!save?.data) return message.rev ?? Date.now();
          const data = structuredClone(save.data);
          data.progress = data.progress && typeof data.progress === "object" ? data.progress : {};
          const bag = data.bag && typeof data.bag === "object" && !Array.isArray(data.bag)
            ? data.bag
            : (data.items && typeof data.items === "object" && !Array.isArray(data.items) ? data.items : (data.bag = {}));
          data.progress.money = Number(data.progress.money ?? 0) + moneyDelta;
          for (const [itemId, qtyDelta] of Object.entries(itemsDelta)) {
            const next = Number(bag[itemId] ?? 0) + Number(qtyDelta);
            if (next <= 0) delete bag[itemId];
            else bag[itemId] = next;
          }
          const nextRev = (save.rev ?? 0) + 1;
          saves.set(saveKey, { ...save, data, rev: nextRev, savedAt: Date.now() });
          saveMap("saves", saves);
          return nextRev;
        };
        const getSavedBag = () => {
          if (!save?.data) return null;
          return save.data.bag && typeof save.data.bag === "object" && !Array.isArray(save.data.bag)
            ? save.data.bag
            : (save.data.items && typeof save.data.items === "object" && !Array.isArray(save.data.items) ? save.data.items : {});
        };

        if (op === "buy") {
          const qty = Math.max(1, Math.floor(Number(message.n ?? message.count ?? 1)));
          const itemInfo = itemSaleData[message.item];
          const unitPrice = itemInfo?.price ?? 100;
          const totalPrice = unitPrice * qty;
          if (save?.data) {
            const money = Number(save.data.progress?.money ?? 0);
            if (!Number.isFinite(money) || money < totalPrice) {
              ws.send(JSON.stringify({ t: "mart", ok: false, op: "no", why: "money", text: "You do not have enough money.", ...askField }));
              return;
            }
          }
          const itemsDelta = { [message.item]: qty };
          const rev = persistMartSave(-totalPrice, itemsDelta);
          const settleId = "st_mart_buy_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "bought " + (itemInfo?.name ?? message.item),
            delta: { money: -totalPrice, items: itemsDelta },
            rev,
            quiet: true,
          }));
          ws.send(JSON.stringify({
            t: "mart",
            ok: true,
            op: "bought",
            mart: message.mart ?? "",
            item: message.item,
            n: qty,
            count: qty,
            money: totalPrice,
            rev,
            gifts: Array.isArray(message.gifts) ? message.gifts : [],
            ...(message.stamp ? { stamp: message.stamp } : {}),
            ...(message.bonus ? { bonus: message.bonus } : {}),
            ...askField,
          }));
          return;
        }

        if (op === "sell") {
          const qty = Math.max(1, Math.floor(Number(message.n ?? message.count ?? 1)));
          const savedBag = getSavedBag();
          if (savedBag && Number(savedBag[message.item] ?? 0) < qty) {
            ws.send(JSON.stringify({ t: "mart", ok: false, op: "no", why: "moved", text: "You do not have enough of that item.", ...askField }));
            return;
          }
          const itemInfo = itemSaleData[message.item];
          const unitPrice = itemInfo?.price ? Math.floor(itemInfo.price / 2) : 50;
          const totalMoney = Number.isFinite(Number(message.money)) ? Number(message.money) : (unitPrice * qty);
          const itemsDelta = { [message.item]: -qty };
          const rev = persistMartSave(totalMoney, itemsDelta);
          const settleId = "st_mart_sell_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "sold " + (itemInfo?.name ?? message.item),
            delta: { money: totalMoney, items: itemsDelta },
            rev,
            quiet: true,
          }));
          ws.send(JSON.stringify({
            t: "mart",
            ok: true,
            op: "sold",
            mart: message.mart ?? "",
            item: message.item,
            n: qty,
            count: qty,
            money: totalMoney,
            rev,
            ...askField,
          }));
          return;
        }

        if (op === "cart") {
          const rawLines = Array.isArray(message.lines) ? message.lines : [];
          let cartTotal = 0;
          const itemsAdded = {};
          const formattedLines = rawLines.map((line) => {
            let it, count;
            if (Array.isArray(line)) {
              it = String(line[0]);
              count = Number(line[1] ?? 1);
            } else if (line && typeof line === "object") {
              it = String(line.item);
              count = Number(line.n ?? 1);
            } else {
              it = String(line);
              count = 1;
            }
            count = Math.max(1, Math.floor(count));
            const unitPrice = itemSaleData[it]?.price ?? 100;
            cartTotal += unitPrice * count;
            itemsAdded[it] = (itemsAdded[it] ?? 0) + count;
            return [it, count];
          });
          if (save?.data) {
            const money = Number(save.data.progress?.money ?? 0);
            if (!Number.isFinite(money) || money < cartTotal) {
              ws.send(JSON.stringify({ t: "mart", ok: false, op: "no", why: "money", text: "You do not have enough money.", ...askField }));
              return;
            }
          }
          const rev = persistMartSave(-cartTotal, itemsAdded);
          const settleId = "st_mart_cart_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "cart purchase",
            delta: { money: -cartTotal, items: itemsAdded },
            rev,
            quiet: true,
          }));
          ws.send(JSON.stringify({
            t: "mart",
            ok: true,
            op: "paid",
            mart: message.mart ?? "",
            lines: formattedLines,
            rev,
            gifts: Array.isArray(message.gifts) ? message.gifts : [],
            stamp: message.stamp ?? null,
            ...askField,
          }));
          return;
        }

        if (!["visit", "buy", "sell", "cart"].includes(op)) {
          console.warn(`[WS MART UNHANDLED OP] op='${op}' from ${char?.name || id}:`, JSON.stringify(message));
        }
        ws.send(JSON.stringify({
          t: "mart",
          ok: true,
          money: Number.isFinite(Number(message.money)) ? Number(message.money) : 0,
          rev: message.rev ?? Date.now(),
          ...message,
          ...askField,
        }));
        return;
      }

      if (type === "corner") {
        const op = message.op;
        const rev = message.rev ?? Date.now();
        if (op === "pack") {
          const k = Math.max(1, Number(message.k ?? 1));
          const coins = 50 * k;
          const cost = 1000 * k;
          const settleId = "st_gc_pack_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "coins from clerk",
            delta: { money: -cost, items: { coins } },
            rev,
            quiet: true,
          }));
          ws.send(JSON.stringify({
            t: "corner",
            ok: true,
            op: "packed",
            k,
            rev,
          }));
          return;
        }
        if (op === "prize") {
          const shelfKey = String(message.shelf || "celadon");
          const shelfData = gameCornerData?.shelves?.[shelfKey] || gameCornerData?.shelves?.celadon;
          const key = String(message.key || "f0");
          let prize = null;
          if (key.startsWith("f")) {
            const idx = parseInt(key.slice(1), 10);
            prize = shelfData?.fixed?.[idx];
          } else if (key.startsWith("r")) {
            const m = /^r(\d+)(?:\.(\d+))?$/.exec(key);
            if (m) {
              const rIdx = parseInt(m[1], 10);
              const iIdx = parseInt(m[2] ?? "0", 10);
              prize = shelfData?.rotating?.[rIdx]?.pool?.[iIdx];
            }
          }
          const coinsCost = prize?.coins ?? 500;
          const delta = { items: { coins: -coinsCost } };
          if (prize?.item) {
            delta.items[prize.item] = 1;
          } else if (prize?.national) {
            delta.give = [{
              national: prize.national,
              level: prize.level || 5,
              uid: "mon_" + crypto.randomBytes(4).toString("hex"),
            }];
          }
          const settleId = "st_gc_prize_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "prize traded",
            delta,
            rev,
            quiet: true,
          }));
          ws.send(JSON.stringify({
            t: "corner",
            ok: true,
            op: "prized",
            shelf: message.shelf,
            key: message.key,
            rev,
          }));
          return;
        }
        if (op === "spin") {
          const bet = Math.max(1, Number(message.bet || 1));
          const stops = [
            Math.floor(Math.random() * 20),
            Math.floor(Math.random() * 20),
            Math.floor(Math.random() * 20),
          ];
          const won = (stops[0] === stops[1] && stops[1] === stops[2]) ? (bet * 300) : 0;
          const netCoins = won - bet;
          if (netCoins !== 0) {
            const settleId = "st_gc_spin_" + crypto.randomBytes(6).toString("hex");
            ws.send(JSON.stringify({
              t: "settled",
              id: settleId,
              why: "slots",
              delta: { items: { coins: netCoins } },
              rev,
              quiet: true,
            }));
          }
          ws.send(JSON.stringify({
            t: "corner",
            ok: true,
            op: "spun",
            stops,
            won,
            rev,
          }));
          return;
        }
        if (op === "board") {
          const sums = Array.from({ length: 10 }, () => [5 + Math.floor(Math.random() * 4), 1]);
          ws.send(JSON.stringify({
            t: "corner",
            ok: true,
            op: "dealt",
            level: Number(message.level || 1),
            sums,
            rev,
          }));
          return;
        }
        if (op === "turn") {
          const i = Number(message.i ?? 0);
          const v = Math.random() < 0.2 ? 0 : (Math.random() < 0.6 ? 1 : 2);
          const over = v === 0 ? "boom" : "";
          ws.send(JSON.stringify({
            t: "corner",
            ok: true,
            op: "turned",
            i,
            v,
            coins: v > 0 ? (v * 2) : 0,
            level: 1,
            over,
            rev,
          }));
          return;
        }
        if (op === "quit") {
          const coinsWon = Number(message.coins ?? 0);
          if (coinsWon > 0) {
            const settleId = "st_gc_flip_" + crypto.randomBytes(6).toString("hex");
            ws.send(JSON.stringify({
              t: "settled",
              id: settleId,
              why: "voltorb flip",
              delta: { items: { coins: coinsWon } },
              rev,
              quiet: true,
            }));
          }
          ws.send(JSON.stringify({
            t: "corner",
            ok: true,
            op: "quitted",
            paid: coinsWon,
            rev,
          }));
          return;
        }
        if (!["pack", "prize", "spin", "board", "turn", "quit"].includes(op)) {
          console.warn(`[WS CORNER UNHANDLED OP] op='${op}' from ${char?.name || id}:`, JSON.stringify(message));
        }
        ws.send(JSON.stringify({ t: "corner", ok: true, ...message }));
        return;
      }


      if (type === "wardrobe") {
        const charWardrobe = charWardrobes.get(charId) || { pieces: ["starter"], dyes: {}, current: {} };
        const op = message.op;
        if (op === "buy") {
          const item = String(message.item || message.piece || "cap");
          if (!charWardrobe.pieces.includes(item)) charWardrobe.pieces.push(item);
          charWardrobes.set(charId, charWardrobe);
          saveMap("char-wardrobes", charWardrobes);

          let price = 10000;
          if (item.startsWith("dye_")) {
            const col = item.replace("dye_", "");
            const dyeObj = wardrobeData?.dyes?.find((d) => d.colour === col);
            price = dyeObj?.price ?? 3500;
          } else {
            const pieceObj = wardrobeData?.pieces?.find((p) => p.item === item);
            if (pieceObj?.price) {
              price = pieceObj.price;
            } else if (item.startsWith("wear.hat.")) {
              const parts = item.split(".");
              const hatId = parseInt(parts[2], 10);
              const hatObj = wardrobeData?.hats?.find((h) => h.id === hatId);
              if (hatObj?.price) price = hatObj.price;
            }
          }

          const settleId = "st_wardrobe_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "bought " + item,
            delta: { money: -price, ...(item.startsWith("dye_") ? { items: { [item]: 1 } } : {}) },
            rev: Date.now(),
            quiet: true,
          }));
          ws.send(JSON.stringify({ t: "wardrobe", op: "bought", item, piece: item, ok: true }));
          return;
        }
        if (op === "dye") {
          const piece = String(message.piece || "cap");
          const colour = String(message.colour || message.item || "red");
          charWardrobe.dyes[piece] = colour;
          charWardrobes.set(charId, charWardrobe);
          saveMap("char-wardrobes", charWardrobes);
          ws.send(JSON.stringify({ t: "wardrobe", op: "dyed", item: colour, piece, ok: true }));
          return;
        }
        if (op === "mix") {
          const item = String(message.item || "redDye");
          const settleId = "st_mix_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "wardrobe:mix",
            delta: { items: { [item]: 1 } },
            rev: Date.now(),
            quiet: true,
          }));
          ws.send(JSON.stringify({ t: "wardrobe", op: "mixed", item, ok: true }));
          return;
        }
        if (!["buy", "dye", "mix"].includes(op)) {
          console.warn(`[WS WARDROBE UNHANDLED OP] op='${op}' from ${char?.name || id}:`, JSON.stringify(message));
        }
        ws.send(JSON.stringify({ t: "wardrobe", ok: true, ...message }));
        return;
      }


      if (type === "tour") {
        if (message.op === "offer") {
          ws.send(JSON.stringify({
            t: "tour",
            op: "offer",
            seller: message.seller || "bus_1",
            stop: message.stop || 0,
            item: message.item || "ticket",
            price: 500,
            mine: false,
          }));
          return;
        }
        if (message.op === "buy" || message.op === "sold") {
          const settleId = "st_tour_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            why: "bus ticket",
            delta: { money: -500 },
            rev: Date.now(),
            quiet: true,
          }));
          ws.send(JSON.stringify({ t: "tour", ok: true, op: "sold", seller: message.seller || "bus_1", me: true }));
          return;
        }
        if (!["offer", "buy", "sold"].includes(message.op)) {
          console.warn(`[WS TOUR UNHANDLED OP] op='${message.op}' from ${char?.name || id}:`, JSON.stringify(message));
        }
        ws.send(JSON.stringify({ t: "tour", ok: true, ...message }));
        return;
      }

      if (type === "dig") {
        const op = message.op;
        const siteId = message.id || message.k || "site_default";
        const hitKey = `${currentRegion}:${siteId}`;
        let regSites = regionDigSites.get(currentRegion);
        if (!regSites) {
          regSites = new Map();
          regionDigSites.set(currentRegion, regSites);
        }

        if (op === "start") {
          regSites.set(siteId, { backAt: 0, by: id });
          activeDigHits.set(hitKey, { hits: 0, by: id });
          const sitePacket = JSON.stringify({
            t: "dig",
            op: "site",
            s: [siteId, 0, id],
            name: char?.name || "Player",
          });
          ws.send(sitePacket);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(sitePacket);
            }
          }
          return;
        }

        if (op === "hit") {
          const existingSite = regSites.get(siteId);
          if (existingSite && existingSite.backAt > Date.now()) {
            ws.send(JSON.stringify({ t: "dig", op: "no", id: siteId, text: "That spot is depleted." }));
            return;
          }
          const state = activeDigHits.get(hitKey) || { hits: 0, by: id };
          state.hits++;
          activeDigHits.set(hitKey, state);
          const totalHits = 3;

          const hitPacket = JSON.stringify({
            t: "dig",
            op: "hit",
            id: siteId,
            n: state.hits,
            of: totalHits,
            by: id,
          });
          ws.send(hitPacket);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(hitPacket);
            }
          }

          if (state.hits >= totalHits) {
            const loot = pickDigLoot(siteId);

            ws.send(JSON.stringify({
              t: "dig",
              op: "found",
              id: siteId,
              item: loot.item,
              n: loot.count,
            }));

            const settleId = "st_dig_" + crypto.randomBytes(6).toString("hex");
            ws.send(JSON.stringify({
              t: "settled",
              id: settleId,
              delta: { items: { [loot.item]: loot.count } },
              rev: Date.now(),
              why: loot.kind,
              quiet: true,
            }));

            const eco = economy.get(charId);
            if (eco && Array.isArray(eco.inventory)) {
              const existing = eco.inventory.find(i => (typeof i === "object" ? i.item === loot.item : i === loot.item));
              if (existing && typeof existing === "object") {
                existing.n = (existing.n || 1) + loot.count;
              } else {
                eco.inventory.push({ item: loot.item, n: loot.count });
              }
              saveMap("economy", economy);
            }

            const respawnMs = 300000;
            regSites.set(siteId, { backAt: Date.now() + respawnMs, by: null });
            activeDigHits.delete(hitKey);

            const crumblePacket = JSON.stringify({
              t: "dig",
              op: "site",
              s: [siteId, respawnMs, null],
            });
            ws.send(crumblePacket);
            for (const [otherId, other] of room) {
              if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
                other.ws.send(crumblePacket);
              }
            }
          }
          return;
        }

        if (op === "stop") {
          regSites.delete(siteId);
          activeDigHits.delete(hitKey);
          const stopPacket = JSON.stringify({
            t: "dig",
            op: "site",
            s: [siteId, 0, null],
          });
          ws.send(stopPacket);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(stopPacket);
            }
          }
          return;
        }

        if (op === "smash") {
          const loot = pickDigLoot(siteId.startsWith("k") ? siteId : ("k" + siteId));
          ws.send(JSON.stringify({
            t: "dig",
            op: "found",
            id: siteId,
            item: loot.item,
            n: loot.count,
          }));
          const settleId = "st_smash_" + crypto.randomBytes(6).toString("hex");
          ws.send(JSON.stringify({
            t: "settled",
            id: settleId,
            delta: { items: { [loot.item]: loot.count } },
            rev: Date.now(),
            why: "smash",
            quiet: true,
          }));

          const eco = economy.get(charId);
          if (eco && Array.isArray(eco.inventory)) {
            const existing = eco.inventory.find(i => (typeof i === "object" ? i.item === loot.item : i === loot.item));
            if (existing && typeof existing === "object") {
              existing.n = (existing.n || 1) + loot.count;
            } else {
              eco.inventory.push({ item: loot.item, n: loot.count });
            }
            saveMap("economy", economy);
          }

          const respawnMs = 300000;
          regSites.set(siteId, { backAt: Date.now() + respawnMs, by: null });
          activeDigHits.delete(siteId);
          const crumblePacket = JSON.stringify({
            t: "dig",
            op: "site",
            s: [siteId, respawnMs, null],
          });
          ws.send(crumblePacket);
          for (const [otherId, other] of room) {
            if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
              other.ws.send(crumblePacket);
            }
          }
          return;
        }

        ws.send(JSON.stringify({ t: "dig", ok: true, id, ...message }));
        for (const [otherId, other] of room) {
          if (otherId !== id && other.ws.readyState === WebSocket.OPEN) {
            other.ws.send(JSON.stringify({ t: "dig", id, ...message }));
          }
        }
        return;
      }
}

export function handleEconomy(ctx, message) {
  const type = message.t;
  if (!(type === "mart" || type === "corner" || type === "wardrobe" || type === "tour" || type === "dig")) return false;
  processEconomy(ctx, message);
  return true;
}
