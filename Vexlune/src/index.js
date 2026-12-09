require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const crypto = require("node:crypto");
const {
  Client, GatewayIntentBits, Partials, Events, AuditLogEvent, EmbedBuilder, ActionRowBuilder,
  ButtonBuilder, ButtonStyle, PermissionsBitField, ChannelType, AttachmentBuilder,
  ModalBuilder, TextInputBuilder, TextInputStyle
} = require("discord.js");
const { joinVoiceChannel, getVoiceConnection } = require("@discordjs/voice");
const sharp = require("sharp");
const { GIFEncoder, quantize, applyPalette } = require("gifenc");

const configPath = path.join(__dirname, "..", "config.json");
function readConfig() {
  return JSON.parse(fs.readFileSync(configPath, "utf8"));
}
function saveConfig(data) {
  fs.writeFileSync(configPath, JSON.stringify(data, null, 2), "utf8");
}

function getGuildConfig(guildId) {
  const config = readConfig();
  if (!config.guilds) config.guilds = {};
  if (!config.guilds[guildId]) config.guilds[guildId] = {};
  return config.guilds[guildId];
}

function updateGuildConfig(guildId, updates) {
  const config = readConfig();
  if (!config.guilds) config.guilds = {};
  config.guilds[guildId] = {
    ...(config.guilds[guildId] || {}),
    ...updates
  };
  saveConfig(config);
  return config.guilds[guildId];
}
function saveFeatureData(guildId, key, value) {
  return updateGuildConfig(guildId, { [key]: value });
}

function parseVexDuration(input) {
  const match = String(input).trim().match(/^(\d+)\s*(dakika|saat|gün|m|h|d)$/i);
  if (!match) return null;
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const seconds = amount * ({ dakika: 60, m: 60, saat: 3600, h: 3600, gün: 86400, d: 86400 })[unit];
  return seconds >= 60 && seconds <= 2592000 ? seconds : null;
}

function hasTicketStaffRole(member, guildId) {
  const roleIds = getGuildConfig(guildId).staffRoleIds || [];
  return member.roles.cache.some(role => roleIds.includes(role.id));
}

function buildTicketEmbed(ownerId, claimantId = null) {
  return new EmbedBuilder()
    .setColor(0x6d28d9)
    .setAuthor({ name: "💜 VEXLUNE • DESTEK MERKEZİ" })
    .setTitle("🎫 Destek Talebi")
    .setDescription(
      "Merhaba! Destek talebin başarıyla oluşturuldu.\n\n" +
      "📝 **Nasıl yardımcı olabiliriz?**\n" +
      "Sorununu veya talebini aşağıya ayrıntılı şekilde yaz. Destek ekibimiz en kısa sürede seninle ilgilenecek.\n\n" +
      "🔔 Lütfen yetkilinin yanıtını beklerken bu kanalı takip et."
    )
    .addFields(
      { name: "👤 Ticket Sahibi", value: `<@${ownerId}>`, inline: true },
      { name: "🛡️ İlgilenen Yetkili", value: claimantId ? `<@${claimantId}>` : "Henüz atanmadı", inline: true },
      { name: "📊 Talep Durumu", value: claimantId ? "🟢 Sahiplenildi" : "🟡 Yetkili bekleniyor", inline: false }
    )
    .setFooter({ text: "VEXLUNE • Güvenilir Destek Sistemi" })
    .setTimestamp();
}


function escapeXml(value) {
  return String(value || "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;"
  })[c]);
}

async function fetchImage(url) {
  if (!url || !url.startsWith("https://")) return null;
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) return null;
  const data = Buffer.from(await response.arrayBuffer());
  if (!data.length || data.length > 5 * 1024 * 1024) return null;
  return sharp(data).resize(256, 256, { fit: "cover" }).png().toBuffer();
}


async function buildWelcomeImage(member, type, settings = {}, count = 0) {
  const width = 1200, height = 675;
  const isWelcome = type === "welcome";
  const username = escapeXml(member.user.username.slice(0, 25));
  const title = isWelcome ? "Hoş Geldin" : "Güle Güle";
  const number = `#${count}`;

  let background = sharp({
    create: {
      width, height, channels: 4,
      background: { r: 9, g: 7, b: 19, alpha: 1 }
    }
  });

  const svg = Buffer.from(`
  <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="frame" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#a78bfa"/>
        <stop offset=".5" stop-color="#7c3aed"/>
        <stop offset="1" stop-color="#38bdf8"/>
      </linearGradient>
      <radialGradient id="glow">
        <stop offset="0" stop-color="#7c3aed" stop-opacity=".27"/>
        <stop offset="1" stop-color="#090713" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#080611" stop-opacity=".12"/>
        <stop offset="1" stop-color="#080611" stop-opacity=".8"/>
      </linearGradient>
    </defs>

    <rect width="1200" height="675" fill="url(#shade)"/>
    <ellipse cx="600" cy="270" rx="390" ry="330" fill="url(#glow)"/>

    <path d="M25 55 Q25 25 55 25 H1145 Q1175 25 1175 55 V620 Q1175 650 1145 650 H55 Q25 650 25 620 Z"
      fill="none" stroke="url(#frame)" stroke-width="2" opacity=".9"/>

    <path d="M25 95 V55 Q25 25 55 25 H190 M1010 25 H1145 Q1175 25 1175 55 V95"
      fill="none" stroke="#c4b5fd" stroke-width="3"/>

    <path d="M25 580 V620 Q25 650 55 650 H190 M1010 650 H1145 Q1175 650 1175 620 V580"
      fill="none" stroke="#8b5cf6" stroke-width="3"/>

    <path d="M780 25 L1120 650 M880 25 L1175 570"
      stroke="#a78bfa" stroke-width="1" opacity=".12"/>

    <path d="M25 130 L25 300 M1175 130 L1175 300"
      stroke="#a78bfa" stroke-width="2" opacity=".5"/>

    <g fill="#a78bfa" opacity=".55">
      <circle cx="55" cy="490" r="2"/><circle cx="80" cy="490" r="2"/>
      <circle cx="105" cy="490" r="2"/><circle cx="55" cy="515" r="2"/>
      <circle cx="80" cy="515" r="2"/><circle cx="105" cy="515" r="2"/>
      <circle cx="1095" cy="490" r="2"/><circle cx="1120" cy="490" r="2"/>
      <circle cx="1145" cy="490" r="2"/><circle cx="1095" cy="515" r="2"/>
      <circle cx="1120" cy="515" r="2"/><circle cx="1145" cy="515" r="2"/>
    </g>

    <g fill="#c4b5fd">
      <path d="M190 25 h35 l-12 10 h-35z"/>
      <path d="M230 25 h35 l-12 10 h-35z"/>
      <path d="M935 640 h35 l-12 10 h-35z"/>
      <path d="M975 640 h35 l-12 10 h-35z"/>
    </g>

    <text x="600" y="78" fill="#c4b5fd" font-family="Arial"
      font-size="19" font-weight="bold" text-anchor="middle" letter-spacing="4">VEXLUNE</text>

    <circle cx="600" cy="225" r="128" fill="#8b5cf6" opacity=".10"/>
    <circle cx="600" cy="225" r="116" fill="none"
      stroke="url(#frame)" stroke-width="3"/>
    <circle cx="600" cy="225" r="124" fill="none"
      stroke="#a78bfa" stroke-width="1" opacity=".45"/>

    <text x="600" y="405" fill="#ffffff" text-anchor="middle"
      font-family="Arial" font-size="48" font-weight="bold"
      stroke="#080611" stroke-width="7" paint-order="stroke">${username}</text>

    <text x="600" y="470" fill="#c4b5fd" text-anchor="middle"
      font-family="Arial" font-size="38" font-weight="bold"
      letter-spacing="3">${isWelcome ? "HOŞ GELDİN!" : "GÜLE GÜLE!"}</text>
  </svg>`);

  const layers = [{ input: svg }];

  let memberImage = null;

  try {
    memberImage = await fetchImage(
      member.user.displayAvatarURL({ extension: "png", size: 256 })
    );
  } catch (error) {
    console.error("Üye avatarı alınamadı:", error.message);
  }

  const circleMask = size => Buffer.from(
    `<svg width="${size}" height="${size}"><circle cx="${size/2}" cy="${size/2}" r="${size/2}" fill="white"/></svg>`
  );

  if (memberImage) {
    const image = await sharp(memberImage)
      .resize(220, 220)
      .composite([{ input: circleMask(220), blend: "dest-in" }])
      .png().toBuffer();

    layers.push({ input: image, left: 490, top: 115 });
  }

  return background.composite(layers).png().toBuffer();
}

async function sendLog(guild, text) {
  try {
    const id = getGuildConfig(guild.id).logChannelId;
    const channel = id ? await guild.channels.fetch(id).catch(() => null) : null;
    if (channel?.isTextBased()) await channel.send({ embeds: [
      new EmbedBuilder().setColor(0x8b5cf6).setDescription(text).setTimestamp()
    ]});
  } catch (e) { console.error("Log gönderilemedi:", e.message); }
}

async function sendWarningLog(guild, text) {
  try {
    const id = getGuildConfig(guild.id).warningLogChannelId;
    const channel = id ? await guild.channels.fetch(id).catch(() => null) : null;
    if (channel?.isTextBased()) await channel.send({ embeds: [
      new EmbedBuilder().setColor(0x8b5cf6).setDescription(text).setTimestamp()
    ]});
  } catch (e) { console.error("Uyarı logu gönderilemedi:", e.message); }
}

async function processDueGiveaways(client) {
  const config = readConfig();
  for (const [guildId, settings] of Object.entries(config.guilds || {})) {
    for (const [id, giveaway] of Object.entries(settings.giveaways || {})) {
      if (giveaway.ended || Date.now() < giveaway.endsAt) continue;
      try {
        const guild = await client.guilds.fetch(guildId);
        const channel = await guild.channels.fetch(giveaway.channelId);
        const participants = [...new Set(giveaway.participants || [])];
        for (let i = participants.length - 1; i > 0; i--) {
          const j = crypto.randomInt(i + 1);
          [participants[i], participants[j]] = [participants[j], participants[i]];
        }
        const winners = participants.slice(0, giveaway.winnerCount);
        const text = winners.length ? winners.map(x => "<@" + x + ">").join(", ") : "Katılımcı olmadı.";
        if (channel?.isTextBased()) {
          const msg = await channel.messages.fetch(giveaway.messageId).catch(() => null);
          if (msg) {
            const embed = EmbedBuilder.from(msg.embeds[0]).setColor(0x6d28d9).setDescription((msg.embeds[0].description || "") + "\n\n🏆 Kazananlar: " + text);
            const rows = msg.components.map(r => new ActionRowBuilder().addComponents(r.components.map(b => ButtonBuilder.from(b).setDisabled(true))));
            await msg.edit({ embeds: [embed], components: rows });
          }
          await channel.send({ content: "🎉 Çekiliş sonucu: " + text, allowedMentions: { users: winners } });
        }
        giveaway.ended = true;
        saveFeatureData(guildId, "giveaways", settings.giveaways);
      } catch (e) { console.error("Çekiliş sonuçlandırma hatası:", e.message); }
    }
  }
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildModeration
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember]
});

const spamMap = new Map();

client.once(Events.ClientReady, c => {
  console.log(`${c.user.tag} olarak giriş yapıldı.`);
  c.user.setActivity("VEXLUNE • /yardim");
  processDueGiveaways(c);
  setInterval(() => processDueGiveaways(c), 30000);
});

client.on(Events.MessageCreate, async message => {
  if (!message.guild || message.author.bot) return;

  // Basit anti-spam: kısa sürede çok mesajı tespit eder; otomatik ceza uygulamaz.
  const now = Date.now();
  const recent = (spamMap.get(message.author.id) || []).filter(t => now - t < 7000);
  recent.push(now);
  spamMap.set(message.author.id, recent);
  if (recent.length >= 6) {
    await sendLog(message.guild, `⚠️ **Spam uyarısı:** ${message.author.tag} kısa sürede çok mesaj gönderdi.`);
    spamMap.set(message.author.id, []);
  }

  let guildConfig = getGuildConfig(message.guild.id);
  if (!Array.isArray(guildConfig.autoReplies)) {
    guildConfig = updateGuildConfig(message.guild.id, {
      autoReplies: readConfig().autoReplies || [],
      autoReplyMulti: false
    });
  }

  const content = message.content.toLocaleLowerCase("tr-TR");
  const matches = guildConfig.autoReplies.filter(item => {
    const trigger = String(item.trigger).trim().toLocaleLowerCase("tr-TR");
    if (!trigger) return false;
    const escaped = trigger.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^\\p{L}\\p{N}_])${escaped}(?=$|[^\\p{L}\\p{N}_])`, "u").test(content);
  });
  const selectedReplies = guildConfig.autoReplyMulti === true
    ? matches
    : matches.slice(0, 1);

  const displayName = message.member?.displayName ||
    message.author.globalName || message.author.username;

  for (const item of selectedReplies) {
    const response = String(item.response)
      .replace(/\[User\]/g, `<@${message.author.id}>`)
      .replace(/\[Kullanıcı\]/g, displayName);

    await message.reply({
      content: response,
      allowedMentions: {
        users: [message.author.id],
        repliedUser: false
      }
    }).catch(error => console.error("Otomatik cevap gönderilemedi:", error.message));
  }
});

client.on(Events.MessageDelete, async message => {
  if (!message.guild) return;
  let deletedBy = "Tespit edilemedi";
  try {
    if (message.author) {
      const logs = await message.guild.fetchAuditLogs({ type: AuditLogEvent.MessageDelete, limit: 5 });
      const entry = logs.entries.find(e =>
        e.target?.id === message.author.id &&
        e.extra?.channel?.id === message.channelId &&
        Date.now() - e.createdTimestamp < 10000
      );
      if (entry?.executor) deletedBy = "<@" + entry.executor.id + ">";
    }
  } catch (error) {
    console.error("Mesaj silen kişi bulunamadı:", error.message);
  }
  const author = message.author ? message.author.tag + " (" + message.author.id + ")" : "Önbellekte yok";
  const content = (message.content || "Mesaj içeriği önbellekte yok").slice(0, 1500);
  const photos = [...message.attachments.values()].map(a => a.url);
  let logText = "🗑️ **MESAJ SİLİNDİ**\n📍 Kanal: <#" + message.channelId + ">\n👤 Mesaj sahibi: " + author + "\n🛡️ Silen kişi: " + deletedBy + "\n\n📝 **Mesaj içeriği:**\n" + content;
  if (photos.length) logText += "\n\n📷 **Ekler:**\n" + photos.join("\n");
  await sendLog(message.guild, logText);
});
client.on(Events.MessageUpdate, async (oldMessage, newMessage) => {
  if (!newMessage.guild || oldMessage.partial || newMessage.partial) return;
  if (oldMessage.content !== newMessage.content) {
    await sendLog(newMessage.guild, `✏️ **Mesaj düzenlendi:** <#${newMessage.channelId}>\nÖnce: ${(oldMessage.content || "(boş)").slice(0, 700)}\nSonra: ${(newMessage.content || "(boş)").slice(0, 700)}`);
  }
});
client.on(Events.GuildMemberAdd, async member => {
  await sendLog(member.guild, `📥 **${member.user.tag}** sunucuya katıldı.`);

  const settings = getGuildConfig(member.guild.id).welcome || {};

  if (settings.auto_role_enabled && /^\d{17,20}$/.test(settings.auto_role_id || "")) {
    try {
      const role = await member.guild.roles.fetch(settings.auto_role_id);
      const botMember = member.guild.members.me;
      if (role && botMember?.permissions.has(PermissionsBitField.Flags.ManageRoles) &&
          role.position < botMember.roles.highest.position) {
        await member.roles.add(role, "VEXLUNE otomatik giriş rolü");
      }
    } catch (error) {
      console.error("Otomatik giriş rolü verilemedi:", error.message);
    }
  }

  if (!settings.welcome_enabled || !/^\d{17,20}$/.test(settings.welcome_channel_id || "")) return;

  try {
    const channel = await member.guild.channels.fetch(settings.welcome_channel_id);
    if (!channel?.isTextBased() || !channel.send) return;

    const message = String(settings.welcome_message || "Hoş geldin [user]!")
      .replace(/\[user\]/gi, `<@${member.id}>`)
      .replace(/\[kişi sayısı\]/gi, String(member.guild.memberCount));

    let imageFile = null;
    if (settings.welcome_image_enabled !== false) {
      try {
        const image = await buildWelcomeImage(member, "welcome", settings, member.guild.memberCount);
        imageFile = new AttachmentBuilder(image, { name: "vexlune-welcome.png" });
      } catch (imageError) {
        console.error("Karşılama görseli oluşturulamadı:", imageError.message);
      }
    }

    await channel.send({
      content: message,
      files: imageFile ? [imageFile] : [],
      allowedMentions: { users: [member.id], parse: [] }
    });
  } catch (error) {
    console.error("Karşılama mesajı gönderilemedi:", error.message);
  }
});

client.on(Events.GuildMemberRemove, async member => {
  await sendLog(member.guild, `📤 **${member.user.tag}** sunucudan ayrıldı.`);

  const settings = getGuildConfig(member.guild.id).welcome || {};
  if (!settings.goodbye_enabled || !/^\d{17,20}$/.test(settings.goodbye_channel_id || "")) return;

  try {
    const channel = await member.guild.channels.fetch(settings.goodbye_channel_id);
    if (!channel?.isTextBased() || !channel.send) return;

    const message = String(settings.goodbye_message || "Güle güle [user]!")
      .replace(/\[user\]/gi, `<@${member.id}>`)
      .replace(/\[kişi sayısı\]/gi, String(member.guild.memberCount));

    let imageFile = null;
    if (settings.welcome_image_enabled !== false) {
      try {
        const count = Math.max(0, member.guild.memberCount - 1);
        const image = await buildWelcomeImage(member, "goodbye", settings, count);
        imageFile = new AttachmentBuilder(image, { name: "vexlune-goodbye.png" });
      } catch (imageError) {
        console.error("Veda görseli oluşturulamadı:", imageError.message);
      }
    }

    await channel.send({
      content: message,
      files: imageFile ? [imageFile] : [],
      allowedMentions: { users: [member.id], parse: [] }
    });
  } catch (error) {
    console.error("Veda mesajı gönderilemedi:", error.message);
  }
});


client.on(Events.GuildRoleCreate, role => sendLog(role.guild, "🟢 **Rol oluşturuldu:** " + role.name + " (" + role.id + ")"));
client.on(Events.GuildRoleDelete, role => sendLog(role.guild, "🔴 **Rol silindi:** " + role.name + " (" + role.id + ")"));
client.on(Events.GuildRoleUpdate, (oldRole, newRole) => {
  const changes = [];
  if (oldRole.name !== newRole.name) changes.push("İsim: " + oldRole.name + " → " + newRole.name);
  if (oldRole.hexColor !== newRole.hexColor) changes.push("Renk değişti.");
  if (oldRole.permissions.bitfield !== newRole.permissions.bitfield) changes.push("İzinler değişti.");
  if (changes.length) sendLog(newRole.guild, "📝 **Rol güncellendi:** <@&" + newRole.id + ">\n" + changes.join("\n"));
});
client.on(Events.ChannelCreate, channel => {
  if (channel.guild) sendLog(channel.guild, "🟢 **Kanal oluşturuldu:** " + channel.name + " (" + channel.id + ")");
});
client.on(Events.ChannelDelete, channel => {
  if (channel.guild) sendLog(channel.guild, "🔴 **Kanal silindi:** " + channel.name + " (" + channel.id + ")");
});
client.on(Events.ChannelUpdate, (oldChannel, newChannel) => {
  if (!newChannel.guild) return;
  const changes = [];
  if (oldChannel.name !== newChannel.name) changes.push("İsim: " + oldChannel.name + " → " + newChannel.name);
  if (oldChannel.parentId !== newChannel.parentId) changes.push("Kategori değişti.");
  if (changes.length) sendLog(newChannel.guild, "📝 **Kanal güncellendi:** " + newChannel.name + "\n" + changes.join("\n"));
});
client.on(Events.GuildBanAdd, ban => sendLog(ban.guild, "🔨 **Ban uygulandı:** " + ban.user.tag + " (" + ban.user.id + ")"));
client.on(Events.GuildBanRemove, ban => sendLog(ban.guild, "♻️ **Ban kaldırıldı:** " + ban.user.tag + " (" + ban.user.id + ")"));
client.on(Events.GuildMemberUpdate, (oldMember, newMember) => {
  const before = oldMember.communicationDisabledUntilTimestamp || null;
  const after = newMember.communicationDisabledUntilTimestamp || null;
  if (before !== after) {
    if (after) sendLog(newMember.guild, "⏳ **Timeout verildi:** " + newMember.user.tag + " • Bitiş: <t:" + Math.floor(after / 1000) + ":F>");
    else sendLog(newMember.guild, "♻️ **Timeout kaldırıldı veya sona erdi:** " + newMember.user.tag);
  }
});
client.on(Events.VoiceStateUpdate, (oldState, newState) => {
  const member = newState.member || oldState.member;
  if (!member) return;
  if (!oldState.channelId && newState.channelId) sendLog(member.guild, "🔊 **Ses kanalına girdi:** " + member.user.tag + " → " + newState.channel.name);
  else if (oldState.channelId && !newState.channelId) sendLog(member.guild, "🔇 **Ses kanalından çıktı:** " + member.user.tag + " ← " + oldState.channel.name);
});
client.on(Events.InteractionCreate, async interaction => {
  console.log("Etkileşim yaşı:", Date.now() - interaction.createdTimestamp, "ms");
  try {
    if (interaction.isModalSubmit() && interaction.customId === "warning_settings_modal") {
      const threshold = Number(interaction.fields.getTextInputValue("threshold"));
      const timeoutMinutes = Number(interaction.fields.getTextInputValue("timeoutMinutes"));
      if (!Number.isInteger(threshold) || threshold < 1 || threshold > 100 || !Number.isInteger(timeoutMinutes) || timeoutMinutes < 1 || timeoutMinutes > 40320)
        return interaction.reply({ content: "Geçersiz değer. Uyarı sınırı 1-100, zaman aşımı 1-40320 dakika olmalı.", ephemeral: true });
      updateGuildConfig(interaction.guildId, { warningSettings: { threshold, timeoutMinutes } });
      return interaction.reply({ content: `💜 Uyarı ayarları kaydedildi. **Uyarı sınırı:** ${threshold} · **Zaman aşımı:** ${timeoutMinutes} dakika`, ephemeral: true });
    }
    if (interaction.isChatInputCommand()) {
      const { commandName, guild } = interaction;
      if (commandName === "ping") {
        return interaction.reply({ content: `Pong! ${client.ws.ping} ms`, ephemeral: true });
      }
      if (commandName === "ship") {
        const first = interaction.options.getUser("kişi1");
        const second = interaction.options.getUser("kişi2");
        await interaction.deferReply();
        try {
          const size = 700;
          const percent = Math.floor(Math.random() * 101);
          const safe = value => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
          const name1 = safe((first.globalName || first.username).slice(0, 16));
          const name2 = safe((second.globalName || second.username).slice(0, 16));
          const comments = percent <= 30
            ? ["Bu ikiliden biraz zor olur gibi. 😂", "Yıldızlar bugün pek anlaşamıyor!", "Arkadaşlık daha garanti gibi. 💜"]
            : percent <= 60
            ? ["Arada tatlı bir kıvılcım var. 👀", "Biraz zaman verin, belli mi olur?", "Güzel bir başlangıç olabilir. 💗"]
            : percent <= 85
            ? ["Çok yakıştınız, bu iş olur gibi. 💍", "Aranızdaki enerji harika!", "Bu ikilide güzel şeyler var. ❤️"]
            : ["Düğün davetiyelerini hazırlayın! 💍", "Evren bile sizi eşleştirmiş!", "Bu aşkın önünde kim durabilir? ❤️"];
          const comment = comments[Math.floor(Math.random() * comments.length)];

          const mask = Buffer.from('<svg width="160" height="160" xmlns="http://www.w3.org/2000/svg"><circle cx="80" cy="80" r="80" fill="white"/></svg>');
          const [a, b] = await Promise.all([
            sharp(Buffer.from(await (await fetch(first.displayAvatarURL({ extension: "png", size: 256 }))).arrayBuffer()))
              .resize(160, 160, { fit: "cover" }).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer(),
            sharp(Buffer.from(await (await fetch(second.displayAvatarURL({ extension: "png", size: 256 }))).arrayBuffer()))
              .resize(160, 160, { fit: "cover" }).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer()
          ]);

          const background = Buffer.from(
            '<svg width="700" height="360" xmlns="http://www.w3.org/2000/svg">' +
            '<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#090611"/><stop offset=".5" stop-color="#260d2c"/><stop offset="1" stop-color="#39091c"/></linearGradient>' +
            '<linearGradient id="neon"><stop stop-color="#a855f7"/><stop offset=".5" stop-color="#e12c85"/><stop offset="1" stop-color="#ff244f"/></linearGradient>' +
            '<filter id="glow"><feGaussianBlur stdDeviation="7"/></filter></defs>' +
            '<rect width="700" height="360" rx="34" fill="url(#bg)"/>' +
            '<rect x="10" y="10" width="680" height="340" rx="28" fill="none" stroke="url(#neon)" stroke-width="3"/>' +
            '<rect x="19" y="19" width="662" height="322" rx="23" fill="none" stroke="#a855f7" stroke-opacity=".35"/>' +
            '<g fill="#ffb5df" opacity=".45"><circle cx="45" cy="75" r="3"/><circle cx="650" cy="70" r="3"/><circle cx="80" cy="300" r="2"/><circle cx="620" cy="295" r="2"/><circle cx="350" cy="45" r="2"/></g>' +
            '<text x="350" y="49" fill="#f4ddff" font-size="25" text-anchor="middle" font-family="Arial" font-weight="bold" letter-spacing="5">VEXLUNE</text>' +
            '<text x="350" y="70" fill="#c6a0db" font-size="10" text-anchor="middle" font-family="Arial" letter-spacing="3">LOVE COMPATIBILITY</text>' +
            '<circle cx="170" cy="155" r="86" fill="none" stroke="#a855f7" stroke-width="3"/>' +
            '<circle cx="530" cy="155" r="86" fill="none" stroke="#ff315f" stroke-width="3"/>' +
            '<path d="M350 225 C330 208 275 178 275 137 C275 91 333 82 350 119 C367 82 425 91 425 137 C425 178 370 208 350 225Z" fill="#ff1744" opacity=".4" filter="url(#glow)"/>' +
            '<path d="M350 218 C330 202 280 175 280 139 C280 99 330 91 350 124 C370 91 420 99 420 139 C420 175 370 202 350 218Z" fill="#ed123e" stroke="#ff6b9b" stroke-width="2"/>' +
            '<text x="350" y="158" fill="#ffffff" font-size="34" font-weight="bold" text-anchor="middle" dominant-baseline="middle" font-family="Arial" stroke="#ed123e" stroke-width="1" paint-order="stroke">%' + percent + '</text>' +
            '<text x="170" y="275" fill="#ffffff" font-size="19" font-weight="bold" text-anchor="middle" font-family="Arial">' + name1 + '</text>' +
            '<text x="530" y="275" fill="#ffffff" font-size="19" font-weight="bold" text-anchor="middle" font-family="Arial">' + name2 + '</text>' +
            '<text x="350" y="310" fill="#d9b8ed" font-size="12" text-anchor="middle" font-family="Arial" letter-spacing="3">VEXLUNE • SHIP METER</text>' +
            '</svg>'
          );


          const glyphs = {
            "0":"M5 5 C5 1 27 1 27 5 L27 37 C27 41 5 41 5 37 Z",
            "1":"M7 10 L16 3 L16 40 M7 40 L26 40",
            "2":"M5 10 C5 1 27 1 27 10 C27 18 5 28 5 40 L28 40",
            "3":"M5 5 C12 1 27 2 27 11 C27 18 19 20 14 21 C21 21 28 25 28 32 C28 43 12 43 4 38",
            "4":"M22 40 L22 3 L4 26 L29 26",
            "5":"M27 3 L7 3 L6 19 C25 12 30 24 27 33 C24 43 11 43 4 37",
            "6":"M25 4 C10 0 4 13 5 27 C6 44 27 44 28 31 C29 18 9 16 6 28",
            "7":"M4 3 L29 3 L12 40",
            "8":"M16 21 C1 21 2 2 16 2 C30 2 30 21 16 21 C0 21 1 42 16 42 C31 42 31 21 16 21",
            "9":"M26 16 C26 0 5 0 5 14 C5 28 27 29 27 14 L26 16 L26 30 C25 40 16 44 7 39"
          };
          const value = String(percent);
          const widths = [34, ...value.split('').map(() => 32)];
          const total = widths.reduce((a,b) => a+b, 0) + 5 * widths.length;
          let x = 350 - total / 2;
          const pieces = [];
          pieces.push('<g fill="none" stroke="white" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">');
          pieces.push('<circle cx="'+(x+9)+'" cy="143" r="3.5"/><circle cx="'+(x+23)+'" cy="173" r="3.5"/><path d="M'+(x+23)+' 132 L'+(x+9)+' 184"/>');
          x += 39;
          for (const digit of value) {
            pieces.push('<path d="'+glyphs[digit]+'" transform="translate('+x+' 135)"/>');
            x += 37;
          }
          pieces.push('</g>');
          const percentageOverlay = Buffer.from('<svg width="700" height="360" xmlns="http://www.w3.org/2000/svg">'+pieces.join('')+'</svg>');

          const image = await sharp({ create: { width: size, height: 360, channels: 4, background: "#080611" } })
            .composite([
              { input: background },
              { input: a, left: 90, top: 75 },
              { input: b, left: 450, top: 75 },
              { input: percentageOverlay }
            ]).png().toBuffer();

          return interaction.editReply({
            content: '💜 <@' + first.id + '> + <@' + second.id + '>\n' + comment + ' **Uyum: %' + percent + '**',
            files: [new AttachmentBuilder(image, { name: "vexlune-ship.png" })]
          });
        } catch (error) {
          console.error("Ship görseli oluşturulamadı:", error);
          return interaction.editReply("Ship görseli oluşturulurken bir hata oluştu.");
        }
      }
      if (commandName === "uyari-ayari") {
        if (!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild))
          return interaction.reply({ content: "Bu komut için Sunucuyu Yönet izni gerekli.", ephemeral: true });
        const settings = getGuildConfig(guild.id).warningSettings || {};
        const modal = new ModalBuilder()
          .setCustomId("warning_settings_modal")
          .setTitle("VEXLUNE • Uyarı Sistemi");
        const thresholdInput = new TextInputBuilder()
          .setCustomId("threshold").setLabel("Kaçıncı uyarıda zaman aşımı?")
          .setStyle(TextInputStyle.Short).setRequired(true).setMinLength(1).setMaxLength(3)
          .setPlaceholder("Örn. 3").setValue(String(settings.threshold || 3));
        const timeoutInput = new TextInputBuilder()
          .setCustomId("timeoutMinutes").setLabel("Zaman aşımı kaç dakika sürsün?")
          .setStyle(TextInputStyle.Short).setRequired(true).setMinLength(1).setMaxLength(5)
          .setPlaceholder("Örn. 30").setValue(String(settings.timeoutMinutes || 30));
        modal.addComponents(
          new ActionRowBuilder().addComponents(thresholdInput),
          new ActionRowBuilder().addComponents(timeoutInput)
        );
        return interaction.showModal(modal);
      }

      if (commandName === "uyar") {
        if (!interaction.memberPermissions?.has(PermissionsBitField.Flags.ModerateMembers))
          return interaction.reply({ content: "Bu komut için Üyeleri Denetle izni gerekli.", ephemeral: true });
        const target = interaction.options.getUser("kullanici");
        const reason = interaction.options.getString("sebep").trim();
        if (!reason) return interaction.reply({ content: "Uyarı sebebi boş olamaz.", ephemeral: true });
        if (target.id === interaction.user.id || target.bot)
          return interaction.reply({ content: "Kendine veya botlara uyarı veremezsin.", ephemeral: true });
        await interaction.deferReply({ ephemeral: true });
        const guildConfig = getGuildConfig(guild.id);
        const warnings = guildConfig.warnings || {};
        const warningCount = (warnings[target.id] || 0) + 1;
        warnings[target.id] = warningCount;
        updateGuildConfig(guild.id, { warnings });
        await sendWarningLog(guild, `⚠️ **Kullanıcı uyarıldı**\n**Uyarılan üye:** <@${target.id}>\n**Moderatör:** <@${interaction.user.id}>\n**Uyarı sayısı:** ${warningCount}\n**Sebep:** ${reason}`);
        await target.send(`⚠️ **${guild.name}** sunucusunda ${warningCount}. uyarını aldın.\n**Sebep:** ${reason}`).catch(() => null);
        const settings = guildConfig.warningSettings || {};
        if (settings.threshold && warningCount >= settings.threshold) {
          const member = await guild.members.fetch(target.id).catch(() => null);
          if (!member || !member.moderatable) {
            await sendWarningLog(guild, `❌ **Zaman aşımı uygulanamadı**\n**Üye:** <@${target.id}>\n**Uyarı sayısı:** ${warningCount}\nBotun rol sırasını ve Üyeleri Zaman Aşımına Uğrat iznini kontrol edin.`);
            return interaction.editReply({ content: `${target.username} uyarıldı; ancak zaman aşımı uygulanamadı. Uyarı sayısı korundu.` });
          }
          try {
            await member.timeout(settings.timeoutMinutes * 60 * 1000, `Uyarı sınırına ulaşıldı: ${reason}`);
            warnings[target.id] = 0;
            updateGuildConfig(guild.id, { warnings });
            await sendWarningLog(guild, `⏱️ **Otomatik zaman aşımı uygulandı**\n**Üye:** <@${target.id}>\n**Süre:** ${settings.timeoutMinutes} dakika\n**Uyarı sınırı:** ${settings.threshold}\n**Uyarı sayısı sıfırlandı.**`);
            return interaction.editReply({ content: `${target.username} uyarıldı ve ${settings.timeoutMinutes} dakika zaman aşımı aldı. Uyarı sayısı sıfırlandı.` });
          } catch (error) {
            console.error("Otomatik zaman aşımı uygulanamadı:", error);
            await sendWarningLog(guild, `❌ **Zaman aşımı hatası**\n**Üye:** <@${target.id}>\n**Hata:** ${error.message}`);
            return interaction.editReply({ content: "Üye uyarıldı ancak zaman aşımı uygulanamadı. Uyarı sayısı korundu." });
          }
        }
        return interaction.editReply({ content: `${target.username} kullanıcısına ${warningCount}. uyarı verildi.` });
      }
      if (commandName === "uyari-sil") {
        if (!interaction.memberPermissions?.has(PermissionsBitField.Flags.ModerateMembers))
          return interaction.reply({ content: "Bu komut için Üyeleri Denetle izni gerekli.", ephemeral: true });
        const target = interaction.options.getUser("kullanici");
        if (target.bot) return interaction.reply({ content: "Botların uyarısı silinemez.", ephemeral: true });
        await interaction.deferReply({ ephemeral: true });
        const guildConfig = getGuildConfig(guild.id);
        const warnings = guildConfig.warnings || {};
        const currentCount = warnings[target.id] || 0;
        if (currentCount < 1) return interaction.editReply({ content: `${target.username} kullanıcısının silinecek uyarısı yok.` });
        const warningCount = currentCount - 1;
        if (warningCount === 0) delete warnings[target.id];
        else warnings[target.id] = warningCount;
        updateGuildConfig(guild.id, { warnings });
        await sendWarningLog(guild, `🗑️ **Kullanıcı uyarısı silindi**\n**Üye:** <@${target.id}>\n**Moderatör:** <@${interaction.user.id}>\n**Kalan uyarı:** ${warningCount}`);
        const dm = await target.send(`💜 **${guild.name}** sunucusunda bir uyarın silindi.\n**Güncel uyarı sayın:** ${warningCount}`).then(() => true).catch(() => false);
        return interaction.editReply({ content: `${target.username} kullanıcısının bir uyarısı silindi. Kalan uyarı: ${warningCount}.${dm ? " Üyeye DM gönderildi." : " Üyeye DM gönderilemedi (DM ayarları kapalı olabilir)."}` });
      }
      if (commandName === "yardim") {
        return interaction.reply({ ephemeral: true, embeds: [
          new EmbedBuilder().setColor(0x8b5cf6).setTitle("VEXLUNE • Komutlar")
            .setDescription("💜 **GENEL**💜 **GENEL**\n`/ping` • Botun Discord gecikmesini ve yanıt hızını gösterir.\n`/yardim` • Tüm komutları ve kullanım açıklamalarını listeler.\n`/ship` • İki üye arasındaki eğlenceli uyumluluk oranını hesaplar.\n\n🛡️ **YÖNETİM VE MODERASYON**\n`/uyar` • Bir üyeye gerekçeli moderasyon uyarısı gönderir.\n`/uyari-sil` • Bir üyenin kayıtlı uyarısını kaldırır.\n`/uyari-ayari` • Uyarı sayısına göre uygulanacak cezaları düzenler.\n`/uyari-log-kanal` • Uyarı kayıtlarının gönderileceği kanalı belirler.\n`/log-kanal` • Sunucu işlem kayıtlarının tutulacağı kanalı ayarlar.\n\n✨ **PREMIUM MESAJ VE TOPLULUK**\n`/gomulu-mesaj` • Seçtiğin kanala başlık, açıklama ve renk içeren şık bir embed gönderir.\n`/anket` • 2–4 seçenekli, butonlarla oy kullanılan anket oluşturur.\n`/sunucu-bilgi` • Üye, kanal, rol ve sunucu kuruluş bilgilerini gösterir.\n`/cekilis` • Ödüllü çekiliş başlatır; üyeler butonla katılır ve süre bitince kazananlar seçilir.\n\n🎫 **DESTEK SİSTEMİ**\n`/ticket-panel` • Üyelerin özel destek kanalı açabileceği paneli gönderir.\n`/ticket-yetkili-rol` • Ticket işlemlerini yapabilecek yetkili rolleri belirler.\n`/ticket-etiket-rol` • Yeni ticket açıldığında etiketlenecek rolleri ayarlar.\n\n👋 **GİRİŞ VE ÇIKIŞ**\n`/giris-test` • Hoş geldin mesajının çalışmasını test eder.\n`/cikis-test` • Veda mesajının çalışmasını test eder.\n\n🔊 **SES KANALI**\n`/ses-gir` • Botu seçilen ses kanalına sessiz şekilde bağlar.\n`/ses-ayril` • Botun ses kanalından ayrılmasını sağlar.\n\n🔒 Yönetim komutları gerekli sunucu izinlerine sahip yetkililer içindir.\n💜 **VEXLUNE • PREMIUM EXPERIENCE**")
        ]});
      }
      if (!guild) return interaction.reply({ content: "Bu komut sunucuda kullanılmalı.", ephemeral: true });

      if (commandName === "giris-test" || commandName === "cikis-test") {
        if (!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild))
          return interaction.reply({ content: "Bu komut için Sunucuyu Yönet izni gerekli.", ephemeral: true });

        await interaction.deferReply({ ephemeral: true });

        const settings = getGuildConfig(guild.id).welcome || {};
        const isWelcome = commandName === "giris-test";
        const enabled = isWelcome ? settings.welcome_enabled : settings.goodbye_enabled;
        const channelId = isWelcome ? settings.welcome_channel_id : settings.goodbye_channel_id;
        const template = isWelcome ? settings.welcome_message : settings.goodbye_message;

        if (!enabled) return interaction.editReply("Bu mesaj panelde devre dışı.");
        if (!/^\d{17,20}$/.test(channelId || ""))
          return interaction.editReply("Mesaj kanalı ayarlanmamış veya kanal ID hatalı.");

        try {
          const channel = await guild.channels.fetch(channelId);
          if (!channel?.isTextBased() || !channel.send)
            return interaction.editReply("Ayarlanan kanal mesaj gönderimine uygun değil.");

          const count = Math.max(0, guild.memberCount + (isWelcome ? 1 : -1));
          const message = String(template || (isWelcome ? "Hoş geldin [user]!" : "Güle güle [user]!"))
            .replace(/\[user\]/gi, `<@${interaction.user.id}>`)
            .replace(/\[kişi sayısı\]/gi, String(count));

          let imageFile = null;
          try {
            const testMember = await guild.members.fetch(interaction.user.id);
            const image = await buildWelcomeImage(
              testMember,
              isWelcome ? "welcome" : "goodbye",
              settings,
              count
            );
            imageFile = new AttachmentBuilder(image, {
              name: isWelcome ? "vexlune-welcome-test.png" : "vexlune-goodbye-test.png"
            });
          } catch (imageError) {
            console.error("Test görseli oluşturulamadı:", imageError.message);
          }

          await channel.send({
            content: `🧪 **TEST MESAJI**\n${message}`,
            files: imageFile ? [imageFile] : [],
            allowedMentions: { users: [interaction.user.id], parse: [] }
          });

          return interaction.editReply(`Test mesajı ${channel} kanalına gönderildi.`);
        } catch (error) {
          console.error("Giriş/çıkış test hatası:", error);
          return interaction.editReply("Mesaj gönderilemedi. Botun kanal izinlerini kontrol et.");
        }
      }

      if (commandName === "log-kanal") {
        if (!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild))
          return interaction.reply({ content: "Bu komut için Sunucuyu Yönet izni gerekli.", ephemeral: true });
        const channel = interaction.options.getChannel("kanal");
        updateGuildConfig(guild.id, { logChannelId: channel.id });
        return interaction.reply({ content: `Log kanalı ${channel} olarak ayarlandı.`, ephemeral: true });
      }

      if (commandName === "uyari-log-kanal") {
        if (!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild))
          return interaction.reply({ content: "Bu komut için Sunucuyu Yönet izni gerekli.", ephemeral: true });
        const channel = interaction.options.getChannel("kanal");
        updateGuildConfig(guild.id, { warningLogChannelId: channel.id });
        return interaction.reply({ content: `Uyarı log kanalı ${channel} olarak ayarlandı.`, ephemeral: true });
      }

      if (commandName === "ticket-yetkili-rol" || commandName === "ticket-etiket-rol") {
        if (!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild))
          return interaction.reply({ content: "Bu komut için Sunucuyu Yönet izni gerekli.", ephemeral: true });
        const roles = [1,2,3,4,5].map(i => interaction.options.getRole("rol" + i)).filter(Boolean);
        if (!roles.length) return interaction.reply({ content: "En az bir rol seçmelisin.", ephemeral: true });
        const ids = [...new Set(roles.map(role => role.id))];
        if (commandName === "ticket-yetkili-rol") {
          updateGuildConfig(guild.id, { staffRoleIds: ids });
          return interaction.reply({ content: "💜 Ticket yetkili rolleri ayarlandı: " + ids.map(id => "<@&" + id + ">").join(", "), allowedMentions: { parse: [] }, ephemeral: true });
        }
        updateGuildConfig(guild.id, { ticketNotifyRoleIds: ids });
        return interaction.reply({ content: "💜 Ticket etiket rolleri ayarlandı: " + ids.map(id => "<@&" + id + ">").join(", "), allowedMentions: { parse: [] }, ephemeral: true });
      }
      if (commandName === "ticket-panel") {
        if (!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild))
          return interaction.reply({ content: "Bu komut için Sunucuyu Yönet izni gerekli.", ephemeral: true });
        const embed = new EmbedBuilder().setColor(0x8b5cf6).setTitle("VEXLUNE • Destek Merkezi")
          .setDescription("Destek ekibimizle özel bir görüşme başlatmak için aşağıdaki düğmeye bas.")
          .setFooter({ text: "VEXLUNE • Support" });
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId("ticket_create").setLabel("Destek talebi oluştur").setStyle(ButtonStyle.Primary).setEmoji("🎫")
        );
        return interaction.reply({ embeds: [embed], components: [row] });
      }

      if (commandName === "sunucu-bilgi") {
        const created = Math.floor(guild.createdTimestamp / 1000);
        const owner = await guild.fetchOwner().catch(() => null);
        const embed = new EmbedBuilder().setColor(0x8b5cf6).setAuthor({ name: "VEXLUNE • SERVER OVERVIEW" }).setTitle("🌌 " + guild.name).setThumbnail(guild.iconURL({ size: 256 })).setDescription("Sunucunun topluluk istatistikleri ve genel bilgileri.").addFields(
          { name: "👥 Üyeler", value: String(guild.memberCount), inline: true },
          { name: "💬 Kanallar", value: String(guild.channels.cache.size), inline: true },
          { name: "🎭 Roller", value: String(guild.roles.cache.size), inline: true },
          { name: "👑 Sunucu Sahibi", value: owner ? owner.user.tag : "Bilinmiyor", inline: false },
          { name: "📅 Kuruluş Tarihi", value: "<t:" + created + ":D>\n<t:" + created + ":R>", inline: true },
          { name: "🆔 Sunucu ID", value: guild.id, inline: true }
        ).setFooter({ text: "VEXLUNE • PREMIUM SERVER CARD" }).setTimestamp();
        return interaction.reply({ embeds: [embed] });
      }
      if (commandName === "anket") {
        const question = interaction.options.getString("soru");
        const options = [1,2,3,4].map(i => interaction.options.getString("secenek" + i)).filter(Boolean);
        if (options.some(x => x.length > 70) || question.length > 250)
          return interaction.reply({ content: "Soru en fazla 250, seçenekler 70 karakter olabilir.", ephemeral: true });
        if (new Set(options.map(x => x.toLocaleLowerCase("tr"))).size !== options.length)
          return interaction.reply({ content: "Seçenekler birbirinden farklı olmalı.", ephemeral: true });
        const pollId = crypto.randomBytes(5).toString("hex");
        const poll = { question, options, votes: {}, channelId: interaction.channelId, createdAt: Date.now() };
        const embed = new EmbedBuilder().setColor(0x8b5cf6).setAuthor({ name: "VEXLUNE • COMMUNITY POLL" }).setTitle("📊 " + question).setDescription(options.map((x,i) => "**" + (i+1) + ".** " + x).join("\n")).addFields({ name: "🗳️ Katılım", value: "Aşağıdaki butonlardan birine basarak oyunu kullanabilirsin." }).setFooter({ text: "Her üye yalnızca bir oy kullanabilir • VEXLUNE" }).setTimestamp();
        const row = new ActionRowBuilder().addComponents(options.map((x,i) => new ButtonBuilder().setCustomId("vxp:" + pollId + ":" + i).setLabel((i+1) + ". " + x.slice(0,45) + " · 0").setStyle(i === 0 ? ButtonStyle.Primary : ButtonStyle.Secondary)));
        await interaction.reply({ embeds: [embed], components: [row] });
        const message = await interaction.fetchReply();
        poll.messageId = message.id;
        const saved = getGuildConfig(guild.id).polls || {};
        saved[pollId] = poll;
        saveFeatureData(guild.id, "polls", saved);
        return;
      }
      if (commandName === "cekilis") {
        const prize = interaction.options.getString("odul");
        const description = interaction.options.getString("aciklama") || "";
        const duration = parseVexDuration(interaction.options.getString("sure"));
        const winnerCount = interaction.options.getInteger("kazanan-sayisi");
        const channel = interaction.options.getChannel("kanal");
        if (!duration) return interaction.reply({ content: "Geçerli süre gir: 30m, 2h veya 1d. En fazla 30 gün.", ephemeral: true });
        if (prize.length > 200) return interaction.reply({ content: "Ödül açıklaması en fazla 200 karakter olabilir.", ephemeral: true });
        const giveawayId = crypto.randomBytes(5).toString("hex");
        const endsAt = Date.now() + duration * 1000;
        const giveaway = { prize, winnerCount, endsAt, participants: [], channelId: channel.id, hostId: interaction.user.id, ended: false };
        const embed = new EmbedBuilder().setColor(0x8b5cf6).setAuthor({ name: "VEXLUNE" }).setTitle("🎉 ÇEKİLİŞ BAŞLADI").setDescription("**Ödül:** " + prize + (description ? "\n**Açıklama:** " + description : "") + "\n**Kazanan:** " + winnerCount + " kişi\n**Bitiş:** <t:" + Math.floor(endsAt / 1000) + ":R>\n**Düzenleyen:** <@" + interaction.user.id + ">").addFields({ name: "🎟️ Katılımcılar", value: "0 kişi" }).setFooter({ text: "Katılmak için aşağıdaki butona bas • VEXLUNE" }).setTimestamp();
        const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("vxg:" + giveawayId).setLabel("Çekilişe Katıl").setStyle(ButtonStyle.Primary).setEmoji("🎉"));
        await interaction.deferReply({ ephemeral: true });
        let message;
        try {
          if (!channel || !channel.isTextBased()) throw new Error("Seçilen kanal metin kanalı değil.");
          message = await channel.send({ embeds: [embed], components: [row] });
        } catch (error) {
          console.error("Çekiliş mesajı gönderilemedi:", error.message);
          return interaction.editReply("Çekiliş mesajı gönderilemedi. Botun seçilen kanalda Mesaj Gönder ve Bağlantı Yerleştir izinlerini kontrol et.");
        }
        giveaway.messageId = message.id;
        const saved = getGuildConfig(guild.id).giveaways || {};
        saved[giveawayId] = giveaway;
        saveFeatureData(guild.id, "giveaways", saved);
        return interaction.editReply("💜 Çekiliş başarıyla başlatıldı: " + message.url);
      }
      if (commandName === "gomulu-mesaj") {
        const channel = interaction.options.getChannel("kanal");
        const title = interaction.options.getString("baslik");
        const description = interaction.options.getString("aciklama");
        const colors = { purple: 0x8b5cf6, black: 0x111014, gold: 0xf5c542, blue: 0x38bdf8 };
        const color = colors[interaction.options.getString("renk")] ?? colors.purple;
        if (title.length > 256 || description.length > 4096)
          return interaction.reply({ content: "Başlık en fazla 256, açıklama en fazla 4096 karakter olabilir.", ephemeral: true });
        const embed = new EmbedBuilder().setColor(color).setAuthor({ name: "VEXLUNE" }).setTitle(title).setDescription(description).setFooter({ text: "VEXLUNE • COMMUNITY" }).setTimestamp();
        try {
          await channel.send({ embeds: [embed] });
          return interaction.reply({ content: "💜 Premium mesaj başarıyla gönderildi: " + channel, ephemeral: true });
        } catch (error) {
          console.error("Gömülü mesaj gönderilemedi:", error.message);
          return interaction.reply({ content: "Mesaj gönderilemedi. Botun kanalda Mesaj Gönder ve Bağlantı Yerleştir izinlerini kontrol et.", ephemeral: true });
        }
      }
      if (commandName === "ses-gir") {
        const channel = interaction.options.getChannel("kanal");
        const me = guild.members.me;
        if (!channel.permissionsFor(me)?.has(["Connect", "ViewChannel"]))
          return interaction.reply({ content: "Bu ses kanalına bağlanma iznim yok.", ephemeral: true });
        joinVoiceChannel({
          channelId: channel.id, guildId: guild.id, adapterCreator: guild.voiceAdapterCreator,
          selfDeaf: true, selfMute: true
        });
        return interaction.reply({ content: `🔇 ${channel} kanalına sessiz ve sağır modda bağlandım. Ses dinleme/alma kodu bu projede bulunmuyor.`, ephemeral: true });
      }

      if (commandName === "ses-ayril") {
        const connection = getVoiceConnection(guild.id);
        if (connection) connection.destroy();
        return interaction.reply({ content: connection ? "Ses kanalından ayrıldım." : "Zaten ses kanalında değilim.", ephemeral: true });
      }
    }

    if (interaction.isButton() && interaction.customId.startsWith("vxg:")) {
      const giveawayId = interaction.customId.slice(4);
      const data = getGuildConfig(interaction.guildId).giveaways || {};
      const giveaway = data[giveawayId];
      if (!giveaway || giveaway.ended || Date.now() >= giveaway.endsAt) return interaction.reply({ content: "Bu çekiliş sona ermiş.", ephemeral: true });
      giveaway.participants ||= [];
      if (giveaway.participants.includes(interaction.user.id)) return interaction.reply({ content: "Bu çekilişe zaten katıldın. Bol şans! 💜", ephemeral: true });
      giveaway.participants.push(interaction.user.id);
      saveFeatureData(interaction.guildId, "giveaways", data);
      const embed = EmbedBuilder.from(interaction.message.embeds[0]).setFields({ name: "🎟️ Katılımcılar", value: giveaway.participants.length + " kişi" });
      await interaction.update({ embeds: [embed] });
      return;
    }
    if (interaction.isButton() && interaction.customId.startsWith("vxp:")) {
      const [, pollId, indexText] = interaction.customId.split(":");
      const index = Number(indexText);
      const polls = getGuildConfig(interaction.guildId).polls || {};
      const poll = polls[pollId];
      if (!poll || !poll.options[index]) return interaction.reply({ content: "Bu anket artık mevcut değil.", ephemeral: true });
      poll.votes ||= {};
      poll.votes[interaction.user.id] = index;
      const counts = poll.options.map((_, i) => Object.values(poll.votes).filter(v => v === i).length);
      const row = new ActionRowBuilder().addComponents(poll.options.map((option, i) => new ButtonBuilder().setCustomId("vxp:" + pollId + ":" + i).setLabel((i + 1) + ". " + option.slice(0, 35) + " · " + counts[i]).setStyle(counts[i] > 0 ? ButtonStyle.Primary : ButtonStyle.Secondary)));
      saveFeatureData(interaction.guildId, "polls", polls);
      await interaction.update({ components: [row] });
      return;
    }
    if (interaction.isButton() && interaction.customId === "ticket_create") {
      await interaction.deferReply({ ephemeral: true });
      const guild = interaction.guild;
      const safeName = `ticket-${interaction.user.username}`.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 85);
      const existing = guild.channels.cache.find(ch => ch.name === safeName);
      if (existing) return interaction.editReply({ content: `Zaten açık bir talebin var: ${existing}` });

      const overwrites = [
        { id: guild.roles.everyone.id, deny: ["ViewChannel"] },
        { id: interaction.user.id, allow: ["ViewChannel", "SendMessages", "ReadMessageHistory", "AttachFiles"] },
        { id: client.user.id, allow: ["ViewChannel", "SendMessages", "ManageChannels", "ReadMessageHistory"] }
      ];
      const staffRoleIds = getGuildConfig(guild.id).staffRoleIds || [];
      for (const roleId of staffRoleIds) {
        if (guild.roles.cache.has(roleId)) {
          overwrites.push({
            id: roleId,
            allow: ["ViewChannel", "SendMessages", "ReadMessageHistory", "AttachFiles"]
          });
        }
      }

      const ticketCategoryId = getGuildConfig(guild.id).ticketCategoryId;
      const category = ticketCategoryId
        ? guild.channels.cache.get(ticketCategoryId)
        : null;

      const channel = await guild.channels.create({
        name: safeName,
        type: ChannelType.GuildText,
        parent: category?.type === ChannelType.GuildCategory ? category.id : undefined,
        permissionOverwrites: overwrites,
        topic: `Ticket sahibi: ${interaction.user.id}`
      });
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId("ticket_claim").setLabel("Sahiplen").setStyle(ButtonStyle.Success).setEmoji("🎫"),
        new ButtonBuilder().setCustomId("ticket_unclaim").setLabel("Sahiplenmeyi bırak").setStyle(ButtonStyle.Secondary).setEmoji("↩️"),
        new ButtonBuilder().setCustomId("ticket_close").setLabel("Ticketi kapat").setStyle(ButtonStyle.Danger).setEmoji("🔒")
      );
      const config = getGuildConfig(guild.id);
      const notifyRoleIds = (config.ticketNotifyRoleIds || (config.ticketNotifyRoleId ? [config.ticketNotifyRoleId] : [])).filter(id => guild.roles.cache.has(id));
      const notifyRoles = notifyRoleIds.map(id => `<@&${id}>`).join(" ");

      await channel.send({
        content: `${interaction.user} ${notifyRoles}`.trim(),
        allowedMentions: {
          users: [interaction.user.id],
          roles: notifyRoleIds,
          parse: []
        }
      });

      const ticketMessage = await channel.send({
        embeds: [buildTicketEmbed(interaction.user.id)],
        components: [row]
      });

      await channel.setTopic(
        `Ticket sahibi: ${interaction.user.id}\nTicket mesajı: ${ticketMessage.id}`
      );

      return interaction.editReply({ content: `Talebin oluşturuldu: ${channel}` });
    }

    if (
      interaction.isButton() &&
      ["ticket_claim", "ticket_unclaim", "ticket_close"].includes(interaction.customId)
    ) {
      await interaction.deferReply({ ephemeral: true });

      const channel = interaction.channel;
      const guild = interaction.guild;
      const topic = channel.topic || "";
      const ownerId = topic.match(/Ticket sahibi: (\d+)/)?.[1];

      if (!ownerId) {
        return interaction.editReply("Bu kanal bir ticket kanalı değil.");
      }

      if (!hasTicketStaffRole(interaction.member, guild.id)) {
        return interaction.editReply("Bu işlem için yetkili ticket rolüne sahip olmalısın.");
      }

      const claimantId = topic.match(/Ticket yetkilisi: (\d+)/)?.[1];
      const messageId = topic.match(/Ticket mesajı: (\d+)/)?.[1];

      if (interaction.customId === "ticket_claim") {
        if (claimantId) {
          return interaction.editReply(
            claimantId === interaction.user.id
              ? "Bu ticket zaten senin üzerinde."
              : "Bu ticket başka bir yetkili tarafından sahiplenilmiş."
          );
        }

        await channel.setTopic(`${topic}\nTicket yetkilisi: ${interaction.user.id}`);

        if (messageId) {
          const msg = await channel.messages.fetch(messageId);
          await msg.edit({
            embeds: [buildTicketEmbed(ownerId, interaction.user.id)]
          });
        }

        await channel.send(`🎫 Ticket <@${interaction.user.id}> tarafından sahiplenildi.`);
        return interaction.editReply("Ticket başarıyla sahiplenildi.");
      }

      if (interaction.customId === "ticket_unclaim") {
        if (!claimantId || claimantId !== interaction.user.id) {
          return interaction.editReply("Bu ticket şu anda senin üzerinde değil.");
        }

        await channel.setTopic(topic.replace(/\n?Ticket yetkilisi: \d+/, ""));

        if (messageId) {
          const msg = await channel.messages.fetch(messageId);
          await msg.edit({ embeds: [buildTicketEmbed(ownerId)] });
        }

        await channel.send(`↩️ ${interaction.user} ticket sahiplenmesini bıraktı.`);
        return interaction.editReply("Ticket artık başka bir yetkili tarafından sahiplenilebilir.");
      }

      if (interaction.customId === "ticket_close") {
        if (ownerId === interaction.user.id) {
          return interaction.editReply("Ticket sahibi kendi talebini kapatamaz.");
        }

        if (!claimantId || claimantId !== interaction.user.id) {
          return interaction.editReply("Ticketi yalnızca sahiplenen yetkili kapatabilir.");
        }

        await interaction.editReply("Ticket 5 saniye içinde kapatılacak.");
        setTimeout(() => channel.delete().catch(() => {}), 5000);
      }
    }
  } catch (error) {
    console.error(error);
    const payload = { content: "Bir hata oluştu. Bot izinlerini ve ayarlarını kontrol et.", ephemeral: true };
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply(payload).catch(() => {});
    } else if (interaction.deferred) {
      await interaction.editReply(payload).catch(() => {});
    }
  }
});


const apiServer = http.createServer((req, res) => {
  const send = (status, data) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };

  const expected = process.env.VEXLUNE_API_KEY || "";
  const supplied = req.headers["x-api-key"] || "";
  const authorized = expected && typeof supplied === "string" &&
    Buffer.byteLength(expected) === Buffer.byteLength(supplied) &&
    crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(supplied));

  if (!authorized) return send(401, { error: "Unauthorized" });

  if (req.method === "GET" && req.url.startsWith("/guild-channels")) {
    const url = new URL(req.url, "http://127.0.0.1");
    const guildId = url.searchParams.get("guildId") || "";
    if (!/^\d{17,20}$/.test(guildId)) {
      return send(400, { error: "Invalid guild ID" });
    }
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return send(404, { error: "Guild not found" });
    guild.channels.fetch().then(channels => {
      const result = channels
        .filter(ch => ch && [ChannelType.GuildText, ChannelType.GuildCategory].includes(ch.type))
        .map(ch => ({ id: ch.id, name: ch.name, type: ch.type }))
        .sort((a, b) => a.type - b.type || a.name.localeCompare(b.name, "tr"));
      send(200, { channels: result });
    }).catch(error => {
      console.error("Kanal listesi alınamadı:", error.message);
      send(500, { error: "Channel fetch failed" });
    });
    return;
  }

  if (req.method === "POST" && req.url === "/guild-auto-replies") {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (Buffer.byteLength(body) > 65536) {
        send(413, { error: "Request too large" });
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        const data = JSON.parse(body);
        const guildId = String(data.guildId || "");
        if (!/^\d{17,20}$/.test(guildId)) {
          return send(400, { error: "Invalid guild ID" });
        }
        if (!Array.isArray(data.autoReplies) || data.autoReplies.length > 50) {
          return send(400, { error: "Invalid auto replies" });
        }
        const autoReplies = [];
        for (const item of data.autoReplies) {
          if (!item || typeof item.trigger !== "string" || typeof item.response !== "string") {
            return send(400, { error: "Invalid reply format" });
          }
          const trigger = item.trigger.trim();
          const response = item.response.trim();
          if (!trigger || trigger.length > 100 || !response || response.length > 1500) {
            return send(400, { error: "Invalid reply length" });
          }
          autoReplies.push({ trigger, response });
        }
        updateGuildConfig(guildId, { autoReplies, autoReplyMulti: data.multiReply === true });
        return send(200, { ok: true, count: autoReplies.length });
      } catch (error) {
        console.error("Otomatik cevap API hatası:", error.message);
        return send(400, { error: "Invalid request" });
      }
    });
    return;
  }

  if (req.method === "POST" && req.url === "/publish-ticket-panel") {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (Buffer.byteLength(body) > 65536) {
        send(413, { error: "Request too large" });
        req.destroy();
      }
    });
    req.on("end", async () => {
      try {
        const data = JSON.parse(body);
        const guildId = String(data.guildId || "");
        if (!/^\d{17,20}$/.test(guildId)) return send(400, { error: "Invalid guild ID" });

        const settings = getGuildConfig(guildId);
        const channelId = settings.panelChannelId || "";
        if (!/^\d{17,20}$/.test(channelId)) return send(400, { error: "Ticket panel channel is not selected" });

        const guild = await client.guilds.fetch(guildId);
        const channel = await guild.channels.fetch(channelId);
        if (!channel || channel.type !== ChannelType.GuildText) {
          return send(400, { error: "Selected channel is not a text channel" });
        }

        const permissions = channel.permissionsFor(guild.members.me);
        if (!permissions?.has([PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.EmbedLinks])) {
          return send(403, { error: "Bot lacks channel permissions" });
        }

        const color = Number.parseInt(String(settings.embedColor || "#8b5cf6").slice(1), 16);
        const embed = new EmbedBuilder()
          .setColor(color)
          .setTitle(settings.embedTitle || "Destek Merkezi")
          .setDescription(settings.embedDescription || "Destek ekibimizle görüşme başlatmak için aşağıdaki düğmeye bas.")
          .setFooter({ text: "VEXLUNE • Support" });
        if (settings.imageUrl) embed.setImage(settings.imageUrl);

        const styleMap = {
          primary: ButtonStyle.Primary,
          secondary: ButtonStyle.Secondary,
          success: ButtonStyle.Success,
          danger: ButtonStyle.Danger
        };
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("ticket_create")
            .setLabel(settings.buttonLabel || "Destek Oluştur")
            .setStyle(styleMap[settings.buttonStyle] || ButtonStyle.Primary)
            .setEmoji("🎫")
        );

        let message = null;
        if (settings.ticketPanelMessageId) {
          try {
            message = await channel.messages.fetch(settings.ticketPanelMessageId);
            await message.edit({ embeds: [embed], components: [row] });
          } catch {
            message = null;
          }
        }
        if (!message) message = await channel.send({ embeds: [embed], components: [row] });

        updateGuildConfig(guildId, { ticketPanelMessageId: message.id });
        return send(200, { ok: true, messageId: message.id, channelId });
      } catch (error) {
        console.error("Ticket paneli yayınlanamadı:", error.message);
        return send(500, { error: "Ticket panel publish failed" });
      }
    });
    return;
  }

  if (req.method === "POST" && req.url === "/guild-welcome-settings") {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (Buffer.byteLength(body) > 65536) {
        send(413, { error: "Request too large" });
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        const data = JSON.parse(body);
        const guildId = String(data.guildId || "");
        const validId = value =>
          value === "" || (typeof value === "string" && /^\d{17,20}$/.test(value));

        const welcomeChannelId = data.welcomeChannelId ?? "";
        const goodbyeChannelId = data.goodbyeChannelId ?? "";
        const autoRoleId = data.autoRoleId ?? "";
        const welcomeMessage = String(data.welcomeMessage ?? "").slice(0, 1500);
        const goodbyeMessage = String(data.goodbyeMessage ?? "").slice(0, 1500);

        if (!/^\d{17,20}$/.test(guildId) ||
            !validId(welcomeChannelId) ||
            !validId(goodbyeChannelId) ||
            !validId(autoRoleId)) {
          return send(400, { error: "Invalid guild, channel or role ID" });
        }

        if (typeof data.welcomeImageEnabled !== "boolean" ||
            typeof data.welcomeEnabled !== "boolean" ||
            typeof data.goodbyeEnabled !== "boolean" ||
            typeof data.autoRoleEnabled !== "boolean") {
          return send(400, { error: "Invalid welcome settings" });
        }

        updateGuildConfig(guildId, {
          welcome: {
            welcome_enabled: data.welcomeEnabled,
            welcome_channel_id: welcomeChannelId,
            welcome_message: welcomeMessage,
            goodbye_enabled: data.goodbyeEnabled,
            goodbye_channel_id: goodbyeChannelId,
            goodbye_message: goodbyeMessage,
            auto_role_enabled: data.autoRoleEnabled,
            auto_role_id: autoRoleId,
            welcome_image_enabled: data.welcomeImageEnabled
          }
        });

        return send(200, { ok: true });
      } catch (error) {
        console.error("Giriş / Çıkış API hatası:", error.message);
        return send(400, { error: "Invalid request" });
      }
    });
    return;
  }

  if (req.method !== "POST" || req.url !== "/guild-settings") {
    return send(404, { error: "Not found" });
  }

  let body = "";
  req.on("data", chunk => {
    body += chunk;
    if (Buffer.byteLength(body) > 65536) {
      send(413, { error: "Request too large" });
      req.destroy();
    }
  });

  req.on("end", () => {
    try {
      const data = JSON.parse(body);
      const id = String(data.guildId || "");
      if (!/^\d{17,20}$/.test(id)) {
        return send(400, { error: "Invalid guild ID" });
      }

      const validOptionalId = value =>
        value === "" || (typeof value === "string" && /^\d{17,20}$/.test(value));

      const categoryId = data.ticketCategoryId ?? "";
      const logChannelId = data.logChannelId ?? "";
      const panelChannelId = data.panelChannelId ?? "";
      const embedTitle = String(data.embedTitle ?? "Destek Merkezi").slice(0, 256);
      const embedDescription = String(data.embedDescription ?? "").slice(0, 4000);
      const embedColor = data.embedColor ?? "#8b5cf6";
      const imageUrl = String(data.imageUrl ?? "").slice(0, 500);
      const buttonLabel = String(data.buttonLabel ?? "Destek Oluştur").slice(0, 80);
      const buttonStyle = data.buttonStyle ?? "primary";
      const roles = data.staffRoleIds ?? [];

      if (!validOptionalId(categoryId) || !validOptionalId(logChannelId) ||
          !validOptionalId(panelChannelId) || !Array.isArray(roles) || roles.length > 50 ||
          !roles.every(role => typeof role === "string" && /^\d{17,20}$/.test(role))) {
        return send(400, { error: "Invalid settings" });
      }

      if (!embedTitle.trim() || !buttonLabel.trim() ||
          !/^#[0-9a-fA-F]{6}$/.test(embedColor) ||
          !["primary", "secondary", "success", "danger"].includes(buttonStyle) ||
          (imageUrl && !/^https?:\/\//i.test(imageUrl))) {
        return send(400, { error: "Invalid panel design" });
      }

      updateGuildConfig(id, {
        ticketCategoryId: categoryId,
        logChannelId,
        panelChannelId,
        embedTitle,
        embedDescription,
        embedColor,
        imageUrl,
        buttonLabel,
        buttonStyle,
        staffRoleIds: [...new Set(roles)]
      });

      return send(200, { ok: true });
    } catch (error) {
      console.error("Panel API hatası:", error.message);
      return send(400, { error: "Invalid request" });
    }
  });
});

if (process.env.VEXLUNE_API_KEY) {
  apiServer.listen(3001, "127.0.0.1", () => {
    console.log("VEXLUNE panel API hazır: 127.0.0.1:3001");
  });
} else {
  console.error("Panel API başlatılmadı: VEXLUNE_API_KEY eksik.");
}

client.once(Events.ClientReady, readyClient => {
  console.log("\nVEXLUNE SUNUCU LİSTESİ:");
  console.log("Toplam sunucu:", readyClient.guilds.cache.size);
  readyClient.guilds.cache.forEach(guild => {
    console.log("-", guild.name, "| ID:", guild.id);
  });
});

client.login(process.env.DISCORD_TOKEN).catch(err => {
  console.error("Bot giriş yapamadı. .env ve token ayarlarını kontrol et.", err.message);
});
