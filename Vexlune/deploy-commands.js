require("dotenv").config();
const { REST, Routes, SlashCommandBuilder, ChannelType, PermissionFlagsBits } = require("discord.js");

if (!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) {
  console.error(".env dosyasında DISCORD_TOKEN ve CLIENT_ID gerekli.");
  process.exit(1);
}

const commands = [
  new SlashCommandBuilder().setName("ping").setDescription("Botun yanıt süresini gösterir."),
  new SlashCommandBuilder().setName("yardim").setDescription("Vexlune komutlarını listeler."),
  new SlashCommandBuilder().setName("ticket-panel").setDescription("Destek talebi paneli gönderir."),

  new SlashCommandBuilder().setName("ticket-yetkili-rol").setDescription("Ticket yetkilisi rolünü ayarlar.")
    .addRoleOption(o => o.setName("rol").setDescription("Ticket işlemlerini yapabilecek rol").setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder().setName("ticket-etiket-rol").setDescription("Ticket açıldığında etiketlenecek rolü ayarlar.")
    .addRoleOption(o => o.setName("rol").setDescription("Etiketlenecek destek rolü").setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder().setName("log-kanal").setDescription("Sunucu kayıt kanalını ayarlar.")
    .addChannelOption(o => o.setName("kanal").setDescription("Logların gönderileceği kanal").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder().setName("ses-gir").setDescription("Botu ses kanalına sessiz ve sağır modda bağlar.")
    .addChannelOption(o => o.setName("kanal").setDescription("Bağlanılacak ses kanalı").addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice).setRequired(true)),

  new SlashCommandBuilder().setName("giris-test").setDescription("Hoş geldin mesajını test eder.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder().setName("cikis-test").setDescription("Veda mesajını test eder.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder().setName("ses-ayril").setDescription("Botu bulunduğu ses kanalından ayırır.")
].map(c => c.toJSON());

const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: commands });
    console.log("Slash komutları Discord'a gönderildi.");
  } catch (error) {
    console.error("Komutlar yüklenemedi:", error);
    process.exitCode = 1;
  }
})();
