
import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState
} from "@whiskeysockets/baileys";

import pino from "pino";
import qrcode from "qrcode-terminal";

const PREFIX = ".";
const cooldowns = new Map();

async function startBot() {
  const { state, saveCreds } =
    await useMultiFileAuthState("./auth_info");

  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: "silent" }),
    browser: ["DAVE-BOT", "Chrome", "1.0.0"]
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log("SCAN THIS QR CODE:");
      qrcode.generate(qr, { small: true });
    }

    if (connection === "open") {
      console.log("🏴‍☠️ DAVE-BOT CONNECTED!");
    }

    if (connection === "close") {
      const code =
        lastDisconnect?.error?.output?.statusCode;

      if (code !== DisconnectReason.loggedOut) {
        startBot();
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages }) => {
    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;

      const jid = msg.key.remoteJid;

      const text = (
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        ""
      ).trim();

      if (!text.startsWith(PREFIX)) continue;

      const [command, ...args] =
        text.slice(1).split(/\s+/);

      const send = async (message) =>
        sock.sendMessage(jid, { text: message });

      try {
        if (command === "menu") {
          await send(`
🏴‍☠️ D A V E - B O T
⚓ PIRATE ANIME EDITION

⚔️ GENERAL
.menu
.ping
.owner
.runtime

👥 GROUP
.groupinfo
.admins
.members
.tagall

🛡️ SECURITY
.antispam
.antilink
.antiflood
.warn

🎨 MEDIA
.sticker
.toimg
.vv

👑 OWNER
.settings
.setprefix

🏴‍☠️ DAVE-BOT
Your WhatsApp Assistant
          `);
        }

        else if (command === "ping") {
          await send("🏴‍☠️ PONG! DAVE-BOT IS ONLINE!");
        }

        else if (command === "owner") {
          await send("👑 DAVE-BOT OWNER");
        }

        else if (command === "groupinfo") {
          if (!jid.endsWith("@g.us")) {
            await send("Group only command.");
            continue;
          }

          const group = await sock.groupMetadata(jid);

          await send(
            `🏴‍☠️ GROUP INFORMATION\n\n` +
            `Name: ${group.subject}\n` +
            `Members: ${group.participants.length}\n` +
            `Created: ${group.creation || "Unknown"}`
          );
        }

        else if (command === "admins") {
          if (!jid.endsWith("@g.us")) continue;

          const group = await sock.groupMetadata(jid);
          const admins = group.participants.filter(
            p => p.admin
          );

          await send(
            "👑 GROUP ADMINS\n\n" +
            admins.map(p => "@" + p.id.split("@")[0]).join("\n")
          );
        }

        else if (command === "members") {
          if (!jid.endsWith("@g.us")) continue;

          const group = await sock.groupMetadata(jid);

          await send(
            `👥 Total members: ${group.participants.length}`
          );
        }

        else if (command === "tagall") {
          if (!jid.endsWith("@g.us")) continue;

          const last = cooldowns.get(jid) || 0;

          if (Date.now() - last < 60000) {
            await send("⏳ Please wait before using tagall again.");
            continue;
          }

          const group = await sock.groupMetadata(jid);
          const sender = msg.key.participant;

          const admin = group.participants.some(
            p => p.id === sender && p.admin
          );

          if (!admin) {
            await send("⛔ Admins only!");
            continue;
          }

          cooldowns.set(jid, Date.now());

          const mentions = group.participants.map(p => p.id);

          await sock.sendMessage(jid, {
            text: "🏴‍☠️ ATTENTION CREW!\n" +
              (args.join(" ") || "Please read this announcement."),
            mentions
          });
        }

        else {
          await send("❓ Unknown command. Type .menu");
        }

      } catch (error) {
        console.error(error);
        await send("⚠️ Command error.");
      }
    }
  });
}

startBot().catch(console.error);

