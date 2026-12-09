require("dotenv").config();
const { REST, Routes, SlashCommandBuilder, ChannelType, PermissionFlagsBits } = require("discord.js");

if (!process.env.DISCORD_TOKEN || !process.env.CLIENT_ID) {
  console.error(".env dosyasında DISCORD_TOKEN ve CLIENT_ID gerekli.");
  process.exit(1);
}

const commands = [
  new SlashCommandBuilder().setName("ping").setDescription("Botun yanıt süresini gösterir."),
  new SlashCommandBuilder().setName("yardim").setDescription("Vexlune komutlarını listeler."),
  new SlashCommandBuilder().setName("gomulu-mesaj").setDescription("Premium tasarımlı gömülü mesaj gönderir.")
    .addChannelOption(o=>o.setName("kanal").setDescription("Mesajın gönderileceği kanal").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addStringOption(o=>o.setName("baslik").setDescription("Mesaj başlığı").setRequired(true))
    .addStringOption(o=>o.setName("aciklama").setDescription("Mesaj açıklaması").setRequired(true))
    .addStringOption(o=>o.setName("renk").setDescription("Embed rengi").setRequired(true).addChoices({name:"VEXLUNE Mor",value:"purple"},{name:"Gece Siyahı",value:"black"},{name:"Altın",value:"gold"},{name:"Buz Mavisi",value:"blue"}))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("anket").setDescription("Butonlarla premium anket oluşturur.")
    .addStringOption(o=>o.setName("soru").setDescription("Anket sorusu").setRequired(true))
    .addStringOption(o=>o.setName("secenek1").setDescription("Birinci seçenek").setRequired(true))
    .addStringOption(o=>o.setName("secenek2").setDescription("İkinci seçenek").setRequired(true))
    .addStringOption(o=>o.setName("secenek3").setDescription("Üçüncü seçenek").setRequired(false))
    .addStringOption(o=>o.setName("secenek4").setDescription("Dördüncü seçenek").setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("sunucu-bilgi").setDescription("Sunucunun premium bilgi kartını gösterir."),
  new SlashCommandBuilder().setName("cekilis").setDescription("Butonlu, süreli çekiliş başlatır.")
    .addStringOption(o=>o.setName("odul").setDescription("Çekiliş ödülü").setRequired(true))
    .addStringOption(o=>o.setName("sure").setDescription("Dakika, saat veya gün. Örnek: 30 dakika, 2 saat, 1 gün").setRequired(true))
    .addIntegerOption(o=>o.setName("kazanan-sayisi").setDescription("Kazanan kişi sayısı").setMinValue(1).setMaxValue(10).setRequired(true))
    .addChannelOption(o=>o.setName("kanal").setDescription("Çekiliş kanalı").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addStringOption(o=>o.setName("aciklama").setDescription("Çekiliş açıklaması").setMaxLength(500).setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("ship").setDescription("İki kişi arasındaki uyumu gösterir.")
    .addUserOption(o => o.setName("kişi1").setDescription("İlk kişi").setRequired(true))
    .addUserOption(o => o.setName("kişi2").setDescription("İkinci kişi").setRequired(true)),
  new SlashCommandBuilder().setName("uyar").setDescription("Bir kullanıcıya uyarı verir.")
    .addUserOption(o => o.setName("kullanici").setDescription("Uyarılacak kişi").setRequired(true))
    .addStringOption(o => o.setName("sebep").setDescription("Uyarı sebebi").setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  new SlashCommandBuilder().setName("ticket-panel").setDescription("Destek talebi paneli gönderir."),

  new SlashCommandBuilder().setName("ticket-yetkili-rol").setDescription("Ticket yetkilisi rollerini ayarlar.")
    .addRoleOption(o => o.setName("rol1").setDescription("Yetkili rol 1").setRequired(true))
    .addRoleOption(o => o.setName("rol2").setDescription("Yetkili rol 2").setRequired(false))
    .addRoleOption(o => o.setName("rol3").setDescription("Yetkili rol 3").setRequired(false))
    .addRoleOption(o => o.setName("rol4").setDescription("Yetkili rol 4").setRequired(false))
    .addRoleOption(o => o.setName("rol5").setDescription("Yetkili rol 5").setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder().setName("ticket-etiket-rol").setDescription("Ticket açıldığında etiketlenecek rolleri ayarlar.")
    .addRoleOption(o => o.setName("rol1").setDescription("Etiketlenecek rol 1").setRequired(true))
    .addRoleOption(o => o.setName("rol2").setDescription("Etiketlenecek rol 2").setRequired(false))
    .addRoleOption(o => o.setName("rol3").setDescription("Etiketlenecek rol 3").setRequired(false))
    .addRoleOption(o => o.setName("rol4").setDescription("Etiketlenecek rol 4").setRequired(false))
    .addRoleOption(o => o.setName("rol5").setDescription("Etiketlenecek rol 5").setRequired(false))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder().setName("log-kanal").setDescription("Sunucu kayıt kanalını ayarlar.")
    .addChannelOption(o => o.setName("kanal").setDescription("Logların gönderileceği kanal").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder().setName("uyari-log-kanal").setDescription("Uyarı kayıt kanalını ayarlar.")
    .addChannelOption(o => o.setName("kanal").setDescription("Uyarı kayıtlarının gönderileceği kanal").addChannelTypes(ChannelType.GuildText).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder().setName("ses-gir").setDescription("Botu ses kanalına sessiz ve sağır modda bağlar.")
    .addChannelOption(o => o.setName("kanal").setDescription("Bağlanılacak ses kanalı").addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice).setRequired(true)),

  new SlashCommandBuilder().setName("giris-test").setDescription("Hoş geldin mesajını test eder.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder().setName("cikis-test").setDescription("Veda mesajını test eder.")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  new SlashCommandBuilder().setName("uyari-sil").setDescription("Bir kullanıcının bir uyarısını siler.")
    .addUserOption(o => o.setName("kullanici").setDescription("Uyarısı silinecek üye").setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),

  new SlashCommandBuilder().setName("uyari-ayari").setDescription("Otomatik uyarı cezasını ayarlar.").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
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
