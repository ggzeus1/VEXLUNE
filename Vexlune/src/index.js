require("dotenv").config();
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const crypto = require("node:crypto");
const {
  Client, GatewayIntentBits, Partials, Events, EmbedBuilder, ActionRowBuilder,
  ButtonBuilder, ButtonStyle, PermissionsBitField, ChannelType, AttachmentBuilder
} = require("discord.js");
const { joinVoiceChannel, getVoiceConnection } = require("@discordjs/voice");
const sharp = require("sharp");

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

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember]
});

const spamMap = new Map();

client.once(Events.ClientReady, c => {
  console.log(`${c.user.tag} olarak giriş yapıldı.`);
  c.user.setActivity("VEXLUNE • /yardim");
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
  await sendLog(message.guild, `🗑️ Bir mesaj silindi. Kanal: <#${message.channelId}> • Gönderen bilgisi önbellekte olmayabilir.`);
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

client.on(Events.InteractionCreate, async interaction => {
  console.log("Etkileşim yaşı:", Date.now() - interaction.createdTimestamp, "ms");
  try {
    if (interaction.isChatInputCommand()) {
      const { commandName, guild } = interaction;
      if (commandName === "ping") {
        return interaction.reply({ content: `Pong! ${client.ws.ping} ms`, ephemeral: true });
      }
      if (commandName === "yardim") {
        return interaction.reply({ ephemeral: true, embeds: [
          new EmbedBuilder().setColor(0x8b5cf6).setTitle("VEXLUNE • Komutlar")
            .setDescription("`/ping` • Gecikme\n`/ticket-panel` • Destek paneli\n`/log-kanal` • Kayıt kanalını ayarla\n`/ses-gir` • Sessiz ses bağlantısı\n`/ses-ayril` • Ses kanalından ayrıl")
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

      if (commandName === "ticket-yetkili-rol") {
        if (!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild))
          return interaction.reply({ content: "Bu komut için Sunucuyu Yönet izni gerekli.", ephemeral: true });

        const role = interaction.options.getRole("rol");
        const currentRoles = getGuildConfig(guild.id).staffRoleIds || [];

        if (currentRoles.includes(role.id))
          return interaction.reply({ content: `${role} zaten ticket yetkilisi.`, ephemeral: true });

        updateGuildConfig(guild.id, {
          staffRoleIds: [...currentRoles, role.id]
        });

        return interaction.reply({
          content: `${role} ticket yetkilisi olarak eklendi.`,
          ephemeral: true
        });
      }

      if (commandName === "ticket-etiket-rol") {
        if (!interaction.memberPermissions?.has(PermissionsBitField.Flags.ManageGuild))
          return interaction.reply({ content: "Bu komut için Sunucuyu Yönet izni gerekli.", ephemeral: true });

        const role = interaction.options.getRole("rol");
        updateGuildConfig(guild.id, { ticketNotifyRoleId: role.id });

        return interaction.reply({
          content: `${role} ticket açıldığında etiketlenecek rol olarak ayarlandı.`,
          ephemeral: true
        });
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
      const notifyRoleId = getGuildConfig(guild.id).ticketNotifyRoleId;
      const notifyRole = notifyRoleId && guild.roles.cache.has(notifyRoleId)
        ? `<@&${notifyRoleId}>`
        : "";

      await channel.send({
        content: `${interaction.user} ${notifyRole}`.trim(),
        allowedMentions: {
          users: [interaction.user.id],
          roles: notifyRoleId ? [notifyRoleId] : [],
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
  console.log("\\nVEXLUNE SUNUCU LİSTESİ:");
  console.log("Toplam sunucu:", readyClient.guilds.cache.size);
  readyClient.guilds.cache.forEach(guild => {
    console.log("-", guild.name, "| ID:", guild.id);
  });
});

client.login(process.env.DISCORD_TOKEN).catch(err => {
  console.error("Bot giriş yapamadı. .env ve token ayarlarını kontrol et.", err.message);
});
