# VEXLUNE — Başlangıç paketi

Bu paket, Vexlune'un ilk çalışan temel sürümüdür.

## İçindekiler
- `/ping`, `/yardim`
- `/ticket-panel`: butonlu destek paneli ve özel ticket kanalı
- `/log-kanal`: mesaj silme/düzenleme ve üye giriş/çıkış kayıtları
- Basit otomatik cevaplar (`config.json` içinden düzenlenir)
- Basit spam tespiti ve log uyarısı (otomatik ceza vermez)
- `/ses-gir` ve `/ses-ayril`: botu self-mute ve self-deaf ile ses kanalına bağlar/ayırır. Projede ses alma veya kayıt kodu yoktur.

## Kurulum
1. Node.js 20 veya üstü gerekir.
2. `npm install`
3. `.env.example` dosyasını `.env` olarak kopyala.
4. `.env` içindeki `DISCORD_TOKEN` ve `CLIENT_ID` alanlarını kendin doldur.
5. Discord Developer Portal > Bot bölümünde **Server Members Intent** ve **Message Content Intent** seçeneklerini etkinleştir.
6. `npm run deploy`
7. `npm start`

## Güvenlik
- `.env` dosyasını GitHub'a yükleme. `.gitignore` bunu engeller.
- Bot tokenini kimseyle paylaşma; bu sohbete de gönderme.
- Botu davet ederken Administrator vermek yerine yalnızca gereken izinleri ver.
- Ticket açma/kapama ve loglama için botun ilgili kanallarda kanal yönetimi, mesaj gönderme ve kanal görüntüleme izinlerine ihtiyacı olabilir.
- Bu başlangıç sürümü tam bir anti-raid/anti-nuke koruması değildir. Önce güvenli temel özellikleri kurar.
- Codespaces ücretsiz kullanım kotası vardır; bu, 7/24 çalışma garantisi vermez.
