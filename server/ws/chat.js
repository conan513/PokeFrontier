import { WebSocket } from "ws";
import { rooms, mutedUsers, saveMap, users, characters, guilds, guildInvites } from "../state.js";
import { getUserRoles, getStaffBadge, isStaff, setWeather, hasBlockedUser } from "../utils.js";
import { roomFor, findActiveParty } from "../rooms.js";

function processChat(ctx, message) {

  const type = message.t;
  if (type !== "chat" && type !== "emote") return false;

  const { ws, char, account, id, charId, channel, eventId } = ctx;
  const room = ctx.room;
  let currentRegion = ctx.currentRegion;

      if (type === "chat") {
        const rawText = String(message.text || message.m || "").trim();
        if (!rawText) return;

        if (mutedUsers.has(account.username.toLowerCase()) && mutedUsers.get(account.username.toLowerCase()) > Date.now()) {
          const leftSec = Math.ceil((mutedUsers.get(account.username.toLowerCase()) - Date.now()) / 1000);
          ws.send(JSON.stringify({ t: "sys", text: `You are currently muted (${leftSec}s remaining).` }));
          return;
        }

        const senderRoles = getUserRoles(account.username);
        const senderBadge = getStaffBadge(senderRoles);

        const whisperMatch = rawText.match(/^\/(?:w|whisper)\s+@?(\S+)\s+(.+)$/i);
        if (whisperMatch) {
          const targetQuery = whisperMatch[1].toLowerCase();
          const whisperText = whisperMatch[2];
          let target = null;
          for (const [, r] of rooms) {
            for (const [, p] of r) {
              if (p.char?.name?.toLowerCase() === targetQuery || p.char?.user?.toLowerCase() === targetQuery) {
                target = p;
                break;
              }
            }
            if (target) break;
          }
          if (target && target.ws.readyState === WebSocket.OPEN) {
            if (hasBlockedUser(target.char?.user, account.username)) {
              ws.send(JSON.stringify({ t: "sys", text: "This player does not accept messages from you." }));
              return;
            }
            const whisperPayload = JSON.stringify({
              t: "chat",
              from: id,
              name: char.name,
              user: account.username,
              text: whisperText,
              w: 1,
              to: target.char.name,
              ...(senderBadge ? { st: senderBadge } : {}),
            });
            target.ws.send(whisperPayload);
            ws.send(whisperPayload);
          } else {
            ws.send(JSON.stringify({
              t: "sys",
              text: `Player "${whisperMatch[1]}" is not online.`,
            }));
          }
          return;
        }

        if (rawText.startsWith("/")) {
          const parts = rawText.slice(1).split(/\s+/);
          const cmd = parts[0].toLowerCase();
          const args = parts.slice(1);

          if (cmd === "heal") {
            ws.send(JSON.stringify({ t: "staff", op: "heal" }));
            ws.send(JSON.stringify({ t: "sys", text: "Your team has been healed." }));
            ws.send(JSON.stringify({ t: "y", a: 1 }));
            return;
          }

          if (cmd === "p" || cmd === "party") {
            const party = findActiveParty(id);
            const partyText = args.join(" ").trim();
            if (!partyText) { ws.send(JSON.stringify({ t: "sys", text: "Usage: /p <message>" })); return; }
            if (party) {
              const partyPayload = JSON.stringify({
                t: "chat",
                from: id,
                name: char.name,
                user: account.username,
                text: partyText,
                ch: "p",
                ...(senderBadge ? { st: senderBadge } : {}),
              });
              for (const m of party.members) {
                if (m.ws.readyState === WebSocket.OPEN) m.ws.send(partyPayload);
              }
            } else {
              ws.send(JSON.stringify({ t: "sys", text: "You are not in a party." }));
            }
            return;
          }

          if (cmd === "g" || cmd === "global") {
            const globalText = args.join(" ").trim();
            if (!globalText) { ws.send(JSON.stringify({ t: "sys", text: "Usage: /g <message>" })); return; }
            const globalPayload = JSON.stringify({
              t: "chat",
              from: id,
              name: char.name,
              user: account.username,
              text: globalText,
              ch: "g",
              ...(senderBadge ? { st: senderBadge } : {}),
            });
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.ws.readyState === WebSocket.OPEN) p.ws.send(globalPayload);
              }
            }
            return;
          }

          if (cmd === "guild") {
            const sub = (args[0] ?? "").toLowerCase();
            const targetArg = args.slice(1).join(" ").trim();

            if (sub === "create") {
              const guildName = targetArg;
              if (!guildName) {
                ws.send(JSON.stringify({ t: "sys", text: "Usage: /guild create <name>" }));
                return;
              }
              if (guildName.length < 2 || guildName.length > 20) {
                ws.send(JSON.stringify({ t: "sys", text: "Guild name must be 2-20 characters long." }));
                return;
              }
              const currentG = guilds.get(char.id);
              if (currentG && (typeof currentG.guild === "object" ? currentG.guild?.name : currentG.guild)) {
                ws.send(JSON.stringify({ t: "sys", text: "You are in a guild already." }));
                return;
              }
              for (const [, g] of guilds.entries()) {
                const existingName = typeof g.guild === "object" ? g.guild?.name : g.guild;
                if (existingName && existingName.toLowerCase() === guildName.toLowerCase()) {
                  ws.send(JSON.stringify({ t: "sys", text: "That guild name is already taken." }));
                  return;
                }
              }
              guilds.set(char.id, { guild: guildName, role: "Leader", leader: true, updatedAt: Date.now() });
              saveMap("guilds", guilds);
              ws.send(JSON.stringify({ t: "sys", text: `You founded the guild "${guildName}".` }));
              return;
            }

            if (sub === "invite") {
              const targetName = targetArg;
              if (!targetName) {
                ws.send(JSON.stringify({ t: "sys", text: "Usage: /guild invite <trainer>" }));
                return;
              }
              const currentG = guilds.get(char.id);
              const guildName = typeof currentG?.guild === "object" ? currentG?.guild?.name : currentG?.guild;
              if (!guildName) {
                ws.send(JSON.stringify({ t: "sys", text: "You are not in a guild." }));
                return;
              }
              let targetPlayer = null;
              for (const [, r] of rooms) {
                for (const [, p] of r) {
                  if (p.char?.name?.toLowerCase() === targetName.toLowerCase() || p.char?.user?.toLowerCase() === targetName.toLowerCase()) {
                    targetPlayer = p;
                    break;
                  }
                }
                if (targetPlayer) break;
              }
              let targetCharId = null;
              let targetDisplayName = targetName;
              if (targetPlayer) {
                targetCharId = targetPlayer.char.id;
                targetDisplayName = targetPlayer.char.name;
              } else {
                for (const [cId, c] of characters.entries()) {
                  if (c.name?.toLowerCase() === targetName.toLowerCase() || c.user?.toLowerCase() === targetName.toLowerCase()) {
                    targetCharId = cId;
                    targetDisplayName = c.name;
                    break;
                  }
                }
              }
              if (!targetCharId) {
                ws.send(JSON.stringify({ t: "sys", text: `Trainer "${targetName}" not found.` }));
                return;
              }
              if (hasBlockedUser(characters.get(targetCharId)?.user, account.username)) {
                ws.send(JSON.stringify({ t: "sys", text: "This player does not accept requests from you." }));
                return;
              }
              const targetG = guilds.get(targetCharId);
              const targetGName = typeof targetG?.guild === "object" ? targetG?.guild?.name : targetG?.guild;
              if (targetGName) {
                if (targetGName.toLowerCase() === guildName.toLowerCase()) {
                  ws.send(JSON.stringify({ t: "sys", text: `${targetDisplayName} is in your guild already.` }));
                } else {
                  ws.send(JSON.stringify({ t: "sys", text: `${targetDisplayName} is in another guild.` }));
                }
                return;
              }
              const invList = guildInvites.get(targetCharId) ?? [];
              if (!invList.some(inv => inv.name.toLowerCase() === guildName.toLowerCase())) {
                invList.push({ name: guildName, by: char.name });
                guildInvites.set(targetCharId, invList);
                saveMap("guild-invites", guildInvites);
              }
              ws.send(JSON.stringify({ t: "sys", text: `Invited ${targetDisplayName} to ${guildName}.` }));
              if (targetPlayer && targetPlayer.ws.readyState === WebSocket.OPEN) {
                targetPlayer.ws.send(JSON.stringify({ t: "sys", text: `${char.name} invited you to join ${guildName}.` }));
              }
              return;
            }

            if (sub === "join") {
              const guildName = targetArg;
              if (!guildName) {
                ws.send(JSON.stringify({ t: "sys", text: "Usage: /guild join <guild>" }));
                return;
              }
              const currentG = guilds.get(char.id);
              const curGName = typeof currentG?.guild === "object" ? currentG?.guild?.name : currentG?.guild;
              if (curGName) {
                ws.send(JSON.stringify({ t: "sys", text: "You are in a guild already." }));
                return;
              }
              const invList = guildInvites.get(char.id) ?? [];
              const invIdx = invList.findIndex(inv => inv.name.toLowerCase() === guildName.toLowerCase());
              if (invIdx === -1) {
                ws.send(JSON.stringify({ t: "sys", text: `You do not have an invite to "${guildName}".` }));
                return;
              }
              const realGuildName = invList[invIdx].name;
              invList.splice(invIdx, 1);
              guildInvites.set(char.id, invList);
              saveMap("guild-invites", guildInvites);

              guilds.set(char.id, { guild: realGuildName, role: "Member", leader: false, updatedAt: Date.now() });
              saveMap("guilds", guilds);

              ws.send(JSON.stringify({ t: "sys", text: `You joined ${realGuildName}.` }));
              for (const [, r] of rooms) {
                for (const [, p] of r) {
                  if (p.char?.id !== char.id && guilds.get(p.char?.id)?.guild?.toLowerCase() === realGuildName.toLowerCase()) {
                    if (p.ws.readyState === WebSocket.OPEN) {
                      p.ws.send(JSON.stringify({ t: "sys", text: `${char.name} joined the guild.` }));
                    }
                  }
                }
              }
              return;
            }

            if (sub === "leave") {
              const currentG = guilds.get(char.id);
              const guildName = typeof currentG?.guild === "object" ? currentG?.guild?.name : currentG?.guild;
              if (!guildName) {
                ws.send(JSON.stringify({ t: "sys", text: "You are not in a guild." }));
                return;
              }
              const wasLeader = currentG.leader === true || currentG.role === "Leader";
              guilds.delete(char.id);
              if (wasLeader) {
                for (const [cId, g] of guilds.entries()) {
                  if (g.guild && g.guild.toLowerCase() === guildName.toLowerCase()) {
                    g.role = "Leader";
                    g.leader = true;
                    guilds.set(cId, g);
                    break;
                  }
                }
              }
              saveMap("guilds", guilds);
              ws.send(JSON.stringify({ t: "sys", text: `You left ${guildName}.` }));
              for (const [, r] of rooms) {
                for (const [, p] of r) {
                  if (guilds.get(p.char?.id)?.guild?.toLowerCase() === guildName.toLowerCase()) {
                    if (p.ws.readyState === WebSocket.OPEN) {
                      p.ws.send(JSON.stringify({ t: "sys", text: `${char.name} left the guild.` }));
                    }
                  }
                }
              }
              return;
            }

            // Otherwise, guild chat!
            const currentG = guilds.get(char.id);
            const guildName = typeof currentG?.guild === "object" ? currentG?.guild?.name : currentG?.guild;
            if (!guildName) {
              ws.send(JSON.stringify({ t: "sys", text: "You are not in a guild." }));
              return;
            }
            const chatText = args.join(" ").trim();
            if (!chatText) {
              ws.send(JSON.stringify({ t: "sys", text: "Guild commands: /guild create <name>, /guild invite <player>, /guild join <guild>, /guild leave, or /guild <message>" }));
              return;
            }
            const guildChatPayload = JSON.stringify({
              t: "chat",
              from: id,
              name: char.name,
              user: account.username,
              text: chatText,
              ch: "u",
              ...(senderBadge ? { st: senderBadge } : {}),
            });
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                const pG = guilds.get(p.char?.id);
                const pGName = typeof pG?.guild === "object" ? pG?.guild?.name : pG?.guild;
                if (pGName && pGName.toLowerCase() === guildName.toLowerCase()) {
                  if (p.ws.readyState === WebSocket.OPEN) {
                    p.ws.send(guildChatPayload);
                  }
                }
              }
            }
            return;
          }

          if (!isStaff(account)) {
            ws.send(JSON.stringify({ t: "sys", text: "You do not have permission to use staff commands." }));
            return;
          }

          if (cmd === "announce" || cmd === "broadcast") {
            const notice = args.join(" ");
            if (!notice) { ws.send(JSON.stringify({ t: "sys", text: "Usage: /announce <message>" })); return; }
            const sysPayload = JSON.stringify({ t: "sys", text: `[ANNOUNCEMENT] ${notice}` });
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.ws.readyState === WebSocket.OPEN) p.ws.send(sysPayload);
              }
            }
            return;
          }

          if (cmd === "kick") {
            const targetQuery = (args[0] ?? "").toLowerCase();
            const reason = args.slice(1).join(" ") || "Kicked by staff";
            let targetPlayer = null;
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.name?.toLowerCase() === targetQuery || p.char?.user?.toLowerCase() === targetQuery) {
                  targetPlayer = p;
                  break;
                }
              }
              if (targetPlayer) break;
            }
            if (!targetPlayer) {
              ws.send(JSON.stringify({ t: "sys", text: `Player "${args[0]}" not found.` }));
              return;
            }
            targetPlayer.ws.send(JSON.stringify({ t: "sys", text: `You were kicked: ${reason}` }));
            targetPlayer.ws.close();
            ws.send(JSON.stringify({ t: "sys", text: `Kicked ${targetPlayer.char.name}.` }));
            return;
          }

          if (cmd === "ban") {
            const targetQuery = (args[0] ?? "").toLowerCase();
            const days = parseInt(args[1], 10) || 0;
            const reason = args.slice(days > 0 ? 2 : 1).join(" ") || "Banned by staff";
            const u = users.get(targetQuery);
            if (!u) {
              ws.send(JSON.stringify({ t: "sys", text: `User "${args[0]}" not found in database.` }));
              return;
            }
            u.banned = true;
            u.bannedUntil = days > 0 ? Date.now() + days * 86400000 : null;
            u.banReason = reason;
            users.set(targetQuery, u);
            saveMap("users", users);

            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.user?.toLowerCase() === targetQuery) {
                  p.ws.send(JSON.stringify({ t: "sys", text: `You have been banned: ${reason}` }));
                  p.ws.close();
                }
              }
            }
            ws.send(JSON.stringify({ t: "sys", text: `Banned @${targetQuery} (${days > 0 ? `${days}d` : "permanent"}).` }));
            return;
          }

          if (cmd === "mute") {
            const targetQuery = (args[0] ?? "").toLowerCase();
            const min = parseInt(args[1], 10) || 10;
            mutedUsers.set(targetQuery, Date.now() + min * 60000);
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.user?.toLowerCase() === targetQuery || p.char?.name?.toLowerCase() === targetQuery) {
                  p.ws.send(JSON.stringify({ t: "sys", text: `You have been muted for ${min} minutes by ${char.name}.` }));
                }
              }
            }
            ws.send(JSON.stringify({ t: "sys", text: `Muted ${targetQuery} for ${min} minutes.` }));
            return;
          }

          if (cmd === "unmute") {
            const targetQuery = (args[0] ?? "").toLowerCase();
            mutedUsers.delete(targetQuery);
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.user?.toLowerCase() === targetQuery || p.char?.name?.toLowerCase() === targetQuery) {
                  p.ws.send(JSON.stringify({ t: "sys", text: "You have been unmuted." }));
                }
              }
            }
            ws.send(JSON.stringify({ t: "sys", text: `Unmuted ${targetQuery}.` }));
            return;
          }

          if (cmd === "tp" || cmd === "goto") {
            const targetQuery = (args[0] ?? "").toLowerCase();
            let targetPlayer = null;
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.name?.toLowerCase() === targetQuery || p.char?.user?.toLowerCase() === targetQuery) {
                  targetPlayer = p;
                  break;
                }
              }
              if (targetPlayer) break;
            }
            if (!targetPlayer) {
              ws.send(JSON.stringify({ t: "sys", text: `Player "${args[0]}" not found.` }));
              return;
            }
            ws.send(JSON.stringify({
              t: "staff",
              op: "go",
              place: targetPlayer.region,
              x: (targetPlayer.lastFrame?.a?.[0] ?? 0) + 1,
              z: targetPlayer.lastFrame?.a?.[1] ?? 0,
              n: targetPlayer.channel ?? 1,
            }));
            ws.send(JSON.stringify({ t: "sys", text: `Teleporting to ${targetPlayer.char.name}...` }));
            return;
          }

          if (cmd === "summon" || cmd === "bring") {
            const targetQuery = (args[0] ?? "").toLowerCase();
            let targetPlayer = null;
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.name?.toLowerCase() === targetQuery || p.char?.user?.toLowerCase() === targetQuery) {
                  targetPlayer = p;
                  break;
                }
              }
              if (targetPlayer) break;
            }
            if (!targetPlayer) {
              ws.send(JSON.stringify({ t: "sys", text: `Player "${args[0]}" not found.` }));
              return;
            }
            const me = room.get(id);
            const myX = me?.lastFrame?.a?.[0] ?? 0;
            const myZ = me?.lastFrame?.a?.[1] ?? 0;
            targetPlayer.ws.send(JSON.stringify({
              t: "staff",
              op: "go",
              place: currentRegion,
              x: myX + 1,
              z: myZ,
              n: channel,
              by: char.name,
            }));
            ws.send(JSON.stringify({ t: "sys", text: `Summoned ${targetPlayer.char.name} to you.` }));
            return;
          }

          if (cmd === "heal") {
            ws.send(JSON.stringify({ t: "staff", op: "heal" }));
            ws.send(JSON.stringify({ t: "sys", text: "Team healed." }));
            return;
          }

          if (cmd === "hide") {
            const me = room.get(id);
            if (me) {
              me.hidden = !me.hidden;
              ws.send(JSON.stringify({ t: "staff", on: me.hidden }));
            }
            return;
          }

          if (cmd === "weather") {
            const sky = args[0] || "clear";
            setWeather(currentRegion, sky);
            ws.send(JSON.stringify({ t: "sys", text: `Weather in ${currentRegion} set to ${sky}.` }));
            return;
          }

          if (cmd === "role") {
            const targetUser = (args[0] ?? "").toLowerCase();
            const newRoles = args.slice(1);
            const u = users.get(targetUser);
            if (!u) {
              ws.send(JSON.stringify({ t: "sys", text: `User "${args[0]}" not found.` }));
              return;
            }
            u.roles = newRoles;
            users.set(targetUser, u);
            saveMap("users", users);
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                if (p.char?.user?.toLowerCase() === targetUser) {
                  p.ws.send(JSON.stringify({ t: "staff", op: "roles", roles: newRoles, by: char.name }));
                }
              }
            }
            ws.send(JSON.stringify({ t: "sys", text: `Set roles for @${targetUser} to: ${newRoles.join(", ")}` }));
            return;
          }
        }

        if (message.ch === "p") {
          const party = findActiveParty(id);
          if (party) {
            const partyPayload = JSON.stringify({
              t: "chat",
              from: id,
              name: char.name,
              user: account.username,
              text: rawText,
              ch: "p",
              ...(senderBadge ? { st: senderBadge } : {}),
            });
            for (const m of party.members) {
              if (m.ws.readyState === WebSocket.OPEN) m.ws.send(partyPayload);
            }
          }
          return;
        }

        if (message.ch === "u") {
          const currentG = guilds.get(char.id);
          const guildName = typeof currentG?.guild === "object" ? currentG?.guild?.name : currentG?.guild;
          if (guildName) {
            const guildPayload = JSON.stringify({
              t: "chat",
              from: id,
              name: char.name,
              user: account.username,
              text: rawText,
              ch: "u",
              ...(senderBadge ? { st: senderBadge } : {}),
            });
            for (const [, r] of rooms) {
              for (const [, p] of r) {
                const pG = guilds.get(p.char?.id);
                const pGName = typeof pG?.guild === "object" ? pG?.guild?.name : pG?.guild;
                if (pGName && pGName.toLowerCase() === guildName.toLowerCase()) {
                  if (p.ws.readyState === WebSocket.OPEN) p.ws.send(guildPayload);
                }
              }
            }
          } else {
            ws.send(JSON.stringify({ t: "sys", text: "You are not in a guild." }));
          }
          return;
        }

        const chatPayload = JSON.stringify({
          t: "chat",
          from: id,
          name: char.name,
          user: account.username,
          text: rawText,
          ch: message.ch || "g",
          ...(senderBadge ? { st: senderBadge } : {}),
        });
        for (const [, other] of room) {
          if (other.ws.readyState === WebSocket.OPEN) other.ws.send(chatPayload);
        }
        return;
      }

      if (type === "emote") {
        const emotePayload = JSON.stringify({
          t: "emote",
          id,
          from: id,
          name: char.name,
          e: message.e || message.emote || "",
        });
        for (const [, other] of room) {
          if (other.ws.readyState === WebSocket.OPEN) other.ws.send(emotePayload);
        }
        return;
      }
}

export function handleChat(ctx, message) {
  const type = message.t;
  if (!(type === "chat" || type === "emote")) return false;
  processChat(ctx, message);
  return true;
}
