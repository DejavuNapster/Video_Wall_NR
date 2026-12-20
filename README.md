# Video Wall NR

Aplikasi desktop video wall multi-monitor untuk **Windows** (.exe), **Linux** (.deb / AppImage), dan **macOS** (.dmg, Intel + Apple Silicon).
Unduh installer dari halaman [Releases](../../releases).
Setiap panel dapat menampilkan **halaman web**, **stream video** (RTSP/HLS/WHEP/MJPEG), **jam**, atau **teks berjalan**.
Pembagian tugas:

- **Jendela wall** (fullscreen di setiap monitor): susun panel langsung di layar — tambah, geser, ubah ukuran,
  layout siap pakai, ketik URL. Lihat [Jendela wall](#jendela-wall).
- **Jendela Operator**: pusat kontrol — kelola preset, atur sumber panel secara detail, rotasi & jadwal, banner
  darurat, pengaturan, backup. Lihat [Jendela Operator](#jendela-operator).

Semua perubahan (dari wall maupun Operator) langsung tampil di wall dan tersimpan otomatis. Versi baru bisa
dipasang langsung dari Operator tanpa memasang ulang (lihat [Memperbarui aplikasi](#memperbarui-aplikasi)).

**Sorotan versi terbaru**

- **Geser ke slot kosong** — panel yang digeser menyesuaikan ukuran slot kosong di bawah kursor; lepas di atas
  panel lain untuk bertukar tempat. Isi panel (zoom web, huruf jam/teks berjalan) ikut diskalakan.
- **Mode Halus** — grid 24×16 sehingga banner dan jam bisa setipis 1/16 tinggi layar.
- **Orientasi otomatis** — teks berjalan dan jam menyesuaikan panel mendatar maupun tegak.
- **Pembaruan dari dalam aplikasi** — unduh di latar belakang, pasang saat operator siap.

![Wall dalam Mode Tampil: dashboard web, status layanan, jam, dan teks berjalan dengan label INFO](docs/screenshots/wall.png)

Riwayat perubahan setiap versi ada di [CHANGELOG.md](CHANGELOG.md).

## Teknologi

| Bagian | Pilihan | Alasan singkat |
| --- | --- | --- |
| Shell desktop | Electron 44 (Chromium 152, Node 24) | Satu basis kode untuk Windows, Linux, dan macOS; `BaseWindow` + `WebContentsView` per tile |
| Build | electron-vite 6, Vite 8 | main / preload / renderer dalam satu konfigurasi |
| UI operator | React 19, Tailwind CSS 4, zustand, react-grid-layout 2 | Drag & resize tile secara interaktif |
| Validasi | zod 4 | Skema preset/pengaturan yang sama di main dan renderer |
| Video RTSP | MediaMTX 1.21.2 (sidecar) → WebRTC (WHEP), fallback HLS | Browser tidak bisa memutar RTSP langsung |
| Paket | electron-builder 26 | NSIS + portable (Windows), deb + AppImage (Linux), dmg + zip (macOS) |
| Pembaruan | electron-updater 6 (GitHub Releases) | Pasang versi baru dari dalam aplikasi tanpa instal ulang |
| Test | vitest 5 | Unit test logika murni di `tests/` (skema, edit panel, geser/slot, skala isi, orientasi, geometri, layout, jadwal/rotasi, banner, backup, pembaruan, store Operator, keamanan) |

## Arsitektur

```
Main process (sumber kebenaran)
 ├─ DisplayManager   : deteksi monitor, urut kiri→kanan lalu atas→bawah, hot-plug, resume dari sleep
 ├─ WallController   : 1 BaseWindow fullscreen per monitor, 1 WebContentsView per tile (proses renderer terpisah)
 │    └─ TileView    : watchdog (backoff 2s/5s/30s), reload terjadwal, batas memori, deteksi video macet
 ├─ MediaMtxSidecar  : RTSP → WebRTC/HLS, hanya 127.0.0.1, token API acak per sesi
 ├─ CredentialVault  : password RTSP lewat safeStorage (tidak disimpan di preset)
 ├─ ActivePresetService : pemegang preset aktif; edit dari wall/Operator, simpan otomatis (ditunda 0,5 dtk)
 ├─ RotationController  : rotasi preset otomatis (hanya di Mode Tampil)
 ├─ PresetStore / SettingsStore : JSON atomik di folder userData
 ├─ ScheduleController  : jadwal preset berbasis jam (lebih kuat daripada rotasi)
 ├─ BannerController    : banner darurat di semua monitor
 ├─ UpdateService       : cek/unduh/pasang versi baru (electron-updater), tidak pernah restart sendiri
 └─ Operator window  : UI React (preload `operator`, semua IPC divalidasi pengirimnya)
UI wall    : 1 WebContentsView transparan per jendela wall (preload `wall`): toolbar, bilah panel, menu.
             Biasanya di bawah tile; naik ke atas selama menu terbuka / panel digeser.
Tile web   : partisi `persist:tile-<id>` (`-insecure` bila sertifikat diabaikan), tanpa preload,
             semua permission ditolak kecuali fullscreen (tetap terkurung di kotak panel)
Tile video : halaman lokal `video.html` + preload `video` (WHEP client / hls.js / MJPEG, heartbeat 2 detik)
```

Slot monitor: display diurutkan kiri→kanan lalu atas→bawah. Bila ada lebih dari satu display, display utama
dicadangkan untuk operator (`excludePrimaryFromWall`, bisa dimatikan di pengaturan).

## Mulai cepat (pengembangan)

Prasyarat: Node.js >= 22.12; disarankan **Node.js 24 LTS**, sama dengan Node di dalam Electron 44 dan di build GitHub Actions.

```bash
npm ci
npm run fetch:mediamtx      # unduh binary MediaMTX (diverifikasi SHA-256) ke resources/bin
npm run dev                 # mode dev
npm run typecheck
npm test
```

Mode tanpa banyak monitor fisik:

```bash
npm run dev:windowed                         # wall berupa window biasa
npm run dev:virtual                          # 4 monitor virtual 640x360 (implies windowed)
```

Jumlah monitor virtual lain atau flag tambahan diteruskan ke Electron setelah `-- --`:

```bash
npm run dev -- -- --virtual-displays=2       # bash / cmd.exe
npm.cmd run dev -- -- --virtual-displays=2   # PowerShell: `npm` (npm.ps1) membuang `--` pertama, pakai npm.cmd
```

Alternatif lintas shell: set `VW_VIRTUAL_DISPLAYS=N` lalu `npm run dev`
(PowerShell: `$env:VW_VIRTUAL_DISPLAYS = 2; npm run dev`).

Pada server tanpa layar: `xvfb-run -a npm run dev -- -- --virtual-displays=4 --no-sandbox --disable-gpu`.

### Flag & variabel lingkungan

| Flag | Env | Fungsi |
| --- | --- | --- |
| `--windowed` | `VW_WINDOWED=1` | Wall berupa window biasa |
| `--virtual-displays=N` | `VW_VIRTUAL_DISPLAYS=N` | N monitor virtual (otomatis windowed) |
| `--hide-operator` | `VW_HIDE_OPERATOR=1` | Mulai tanpa menampilkan UI operator |
| – | `VW_NO_GPU_FLAGS=1` | Jangan aktifkan flag decode GPU |
| – | `VW_ENABLE_FEATURES=...` | Tambah fitur Chromium |
| – | `VW_OZONE=wayland` | Linux: tetap Wayland native (bawaan: di sesi Wayland aplikasi otomatis berjalan lewat X11/XWayland) |
| – | `VW_TELEGRAM_API=http://…` | Alamat Bot API Telegram lain (hanya untuk pengujian dengan server tiruan) |

Pintasan global: **Ctrl+Alt+O** tampilkan operator, **Ctrl+Alt+W** tampilkan wall di depan, **Ctrl+Alt+Q** keluar.

**Satu monitor**: wall dan Operator berbagi layar. Saat aplikasi mulai, wall tampil di depan dan Operator hanya
ada di taskbar. Berpindah: ikon taskbar, Ctrl+Alt+O (Operator), Ctrl+Alt+W atau tombol **Tampilkan Wall** (wall).

## Jendela wall

Setiap monitor wall punya dua mode (berlaku untuk semua monitor, tersimpan di pengaturan):

- **Mode Atur**: toolbar di atas dan bilah di atas setiap panel.
- **Mode Tampil** (Ctrl+E, atau tombol di toolbar/Operator): semua bilah disembunyikan, wall bersih.

![Wall dalam Mode Atur: toolbar di atas dan bilah navigasi, URL, zoom, serta tombol di setiap panel](docs/screenshots/wall-atur.png)

Semua perubahan di wall **langsung tampil dan tersimpan otomatis** ke preset aktif; Operator ikut diperbarui.
Menyimpan preset aktif dari Operator juga langsung diterapkan ke wall.

**Bilah panel**: ⠿ seret untuk memindah · titik status · ← kembali · → maju · ⟳ muat ulang halaman ·
⌂ kembali ke URL panel · kolom URL · ⧉ buka halaman ini di panel baru · zoom − 100% + · refresh otomatis ·
⛶ layar penuh panel · ✕ hapus (dengan konfirmasi). Tombol muncul bertahap sesuai lebar panel. Tepi/sudut
panel bisa ditarik untuk mengubah ukuran.

Panel web berperilaku seperti tab browser: kolom URL menampilkan halaman yang sedang terbuka. Ketik URL lain
lalu Enter untuk mengganti URL panel (tersimpan di preset). Link yang membuka tab baru (`target=_blank`) dan
tombol ⧉ membuat panel baru di monitor yang sama; bila monitor penuh, panel asal dibelah dua.
**+ Panel** di toolbar juga membelah panel aktif bila monitor penuh.

Jenis sumber dideteksi dari URL:

| Ketikan | Sumber |
| --- | --- |
| `rtsp://` / `rtsps://` | Kamera RTSP (via MediaMTX). `user:pass@` di URL dipindah ke penyimpanan terenkripsi |
| berakhiran `.m3u8` | HLS |
| path berakhiran `/whep` | WebRTC (WHEP) |
| `http(s)://` lainnya | Halaman web (panel MJPEG tetap MJPEG) |
| tanpa skema, mis. `10.94.44.56:3000` | ditambah `http://` |
| kosong | panel dikosongkan |

Panel yang gagal dimuat menampilkan pesan + **Coba lagi**; bila error sertifikat (mis. server HTTPS diakses
lewat IP), ada tombol **Abaikan sertifikat untuk panel ini**.

**Toolbar**: + Panel · Layout (1 penuh, 2 kiri-kanan, 2 atas-bawah, 2×2, 3×3, 4×4, 1 besar + 5 kecil) ·
Grid / Halus / Bebas · Magnet (hanya Mode Bebas) · Skala isi · Bezel N×M · tombol preset 1, 2, … (urut nama)
dan nama preset aktif · 📌 pin (selalu di atas) · Mode Tampil · Layar penuh · ☰ (buka Operator, daftar
shortcut, keluar). Kelola preset, rotasi, dan pengaturan aplikasi ada di jendela Operator.

### Menyusun panel

Seret ⠿ di bilah panel untuk memindah, tarik tepi/sudut untuk mengubah ukuran. Selama menggeser, kotak bayangan
berwarna menunjukkan hasilnya (ukuran baru, perkiraan zoom/huruf) sebelum tombol mouse dilepas.

| Saat menggeser ke… | Hasil |
| --- | --- |
| Area kosong | Panel mengisi **slot kosong** di bawah kursor dan ukurannya menyesuaikan slot itu |
| Panel lain | Kedua panel **bertukar tempat** (dan ukuran) |
| Tempat yang bertumpuk | Ditolak (kotak merah); panel kembali ke posisi semula |

Tahan **Shift** untuk membalik perilaku isi-slot (Grid/Halus: pertahankan ukuran panel; Bebas: isi penuh slot),
dan **Alt** untuk mematikan magnet sementara. Bila **Skala isi** aktif, zoom halaman web dan ukuran huruf jam/teks
berjalan ikut menyesuaikan saat ukuran panel berubah, dan kembali seperti semula bila panel dibesarkan lagi.

| Mode tata letak | Grid | Ukuran terkecil panel | Cocok untuk |
| --- | --- | --- | --- |
| **Grid** | 12×8 | 1/12 lebar × 1/8 tinggi layar | Susunan dashboard biasa |
| **Halus** | 24×16 | 1/24 × 1/16 | Banner, jam, dan strip tipis, tetap menempel ke sel |
| **Bebas** | 96×64 | 1/96 × 1/64 | Posisi presisi, dengan magnet ke tepi panel/bezel |

Pindah mode tidak mengubah ukuran panel di layar. Kembali ke mode yang lebih kasar membulatkan posisi panel, dan
ditolak bila ada panel yang akan bertumpuk.

Panel **jam** dan **teks berjalan** mengikuti bentuk panelnya (orientasi Otomatis, bisa dikunci di Inspector):
pada panel tegak teks berjalan diputar 90° dan angka jam disusun ke bawah; pada strip lebar tanggal tampil di
samping jam.

## Jendela Operator

Dibuka otomatis saat aplikasi mulai (kecuali `--hide-operator`), lewat menu ☰ di wall, atau **Ctrl+Alt+O**.

![Jendela Operator: daftar preset, peta monitor dengan pratinjau langsung, dan Inspector panel teks berjalan](docs/screenshots/operator.png)

- **Sidebar Preset**: klik untuk menampilkan di wall · + Baru · ganti nama / Duplikat / Hapus preset aktif.
- **Monitor & Panel**: peta isi setiap monitor dengan status panel (berjalan / gagal / beku) dan **pratinjau
  langsung** (cuplikan isi panel, diperbarui tiap ±4 detik; bisa dimatikan). Klik panel untuk membuka
  **Inspector**: label, jenis sumber (web, RTSP, HLS, WHEP, MJPEG, jam, teks berjalan), URL, zoom, muat ulang
  otomatis, abaikan sertifikat, transport + username + password RTSP (terenkripsi), muat ulang, hapus.
  Khusus panel web:
  - **Rotasi halaman**: beberapa dashboard bergantian di satu panel (satu URL per baris, interval dalam detik).
  - **CSS khusus**: disuntikkan ke setiap halaman panel untuk menyembunyikan header, menu, scrollbar, atau
    pop-up cookie. Diterapkan tanpa memuat ulang halaman; tersedia potongan CSS siap pakai.

  Khusus panel jam (dengan **pratinjau langsung**): format 24 jam, tanggal, ukuran teks, dan **orientasi**
  Otomatis/Horizontal/Vertikal — strip lebar menaruh tanggal di samping jam, panel tegak menyusun jam, menit,
  dan detik ke bawah.

  Khusus panel teks berjalan (dengan **pratinjau langsung** di Inspector):
  - **Isi**: beberapa pesan (satu per baris) dengan pemisah pilihan (•, ★, ◆, …) dan **label kiri** seperti
    `INFO` atau `BREAKING` dengan warnanya sendiri.
  - **Gerak**: ke kiri, ke kanan, naik, bolak-balik, atau diam (pesan bergantian dengan transisi memudar);
    kecepatan Lambat/Sedang/Cepat atau detik melintasi panel; **bersambung tanpa jeda**; tepi memudar; tombol
    **Jeda/Jalankan** (berhenti di posisinya, bukan mulai ulang). Gerak dikunci ke refresh layar dengan langkah
    piksel yang sama setiap frame, sehingga tetap halus pada kecepatan Cepat.
  - **Orientasi** Otomatis/Horizontal/Vertikal: pada panel tegak (mis. strip di sisi layar) teks diputar 90° dan
    berjalan sepanjang tinggi panel. Otomatis mengikuti bentuk panel; ukuran huruf dibatasi sisi pendek strip.
  - **Gaya teks**: jenis huruf, Normal/Tebal/Sangat tebal, miring, huruf kapital, jarak huruf, warna teks,
    latar polos atau gradasi, serta gaya siap pakai (Berita, Neon, Emas 3D, Papan LED, Peringatan, Garis tepi,
    Polos).
  - **Efek teks**: bayangan, 3D, garis tepi, atau berpendar, dengan warna dan kekuatan yang bisa diatur.

  <table>
    <tr>
      <td valign="top"><img src="docs/screenshots/teks-berjalan-gaya.png" alt="Contoh gaya siap pakai teks berjalan: Berita, Emas 3D, Neon, Papan LED, Garis tepi, dan Peringatan" width="560"></td>
      <td valign="top"><img src="docs/screenshots/inspector-teks.png" alt="Inspector panel teks berjalan: isi, gerak, gaya teks, dan efek teks" width="220"></td>
    </tr>
  </table>

  Posisi/ukuran panel diatur di wall (Mode Atur).
- **Otomatisasi**: rotasi preset (interval, hanya di Mode Tampil) dan jadwal preset per jam + hari. Selama ada
  jadwal aktif, rotasi dijeda.
- **Banner**: tema (Darurat, Peringatan, Info, Netral — warna + judul bawaan), judul (bisa diubah/dikosongkan),
  teks, layar penuh / strip atas, durasi, warna, **bunyi alarm** (sirene ±5 detik dari monitor 1), kunci (tidak
  bisa ditutup dari wall). Banner bisa disimpan sebagai **templat** lalu ditampilkan dengan satu klik atau
  **dijadwalkan** per jam + hari (mis. pengingat rapat).
- **Pengaturan**: jalan otomatis saat login, monitor utama untuk Operator, abaikan sertifikat (semua panel),
  pemulihan otomatis (muat ulang berkala, deteksi video beku, batas memori), relay RTSP (MediaMTX),
  **peringatan panel bermasalah**, **kendali lewat Telegram**, **kendali jarak jauh**, dan **backup & pulihkan** (semua preset + pengaturan
  dalam satu file JSON; password RTSP, password kendali jarak jauh, dan token Telegram tidak ikut).

### Peringatan panel bermasalah

Bila sebuah panel gagal tampil (gagal dimuat, crash, video beku, tidak merespons) terus-menerus melewati batas
waktu (bawaan 5 menit), aplikasi mengirim pesan ke:

- **Webhook**: `POST` JSON `{ text, content, app, version, host, event, tileId, durationMs }`. Kolom `text`
  dipakai Slack/Google Chat, `content` dipakai Discord; n8n/Make/server sendiri bisa membaca semuanya.
- **Telegram**: isi chat ID (grup/kanal) dan token bot dari @BotFather; bot harus sudah ada di grup tersebut.

Pesan memuat nama panel, nomor monitor, dan nama komputer. Saat panel pulih, pesan pulih dikirim (bisa
dimatikan). Gunakan **Kirim pesan uji** untuk memeriksa saluran. Pesan Telegram diformat (tebal, miring, emoji,
blok kode untuk penyebab galat) dan menyertakan perintah `/muatulang` untuk panel tersebut.

### Kendali lewat Telegram

Kendalikan wall dengan perintah ke bot Telegram dari mana saja. Wall yang menghubungi Telegram (long polling),
jadi tidak perlu membuka port atau alamat publik. Memakai bot yang sama dengan peringatan; setiap wall butuh bot
sendiri.

| Perintah | Fungsi |
| --- | --- |
| `/status` | Preset aktif, mode, rotasi, banner, dan kondisi setiap panel (panel bermasalah ditandai) |
| `/foto` · `/foto 2` | Cuplikan semua panel (atau monitor 2) sebagai album foto |
| `/preset` · `/preset Rapat` · `/preset 2` | Pilih preset lewat tombol, atau langsung berdasarkan nama/nomor |
| `/berikut` · `/sebelum` | Preset berikutnya / sebelumnya |
| `/tampil` · `/atur` | Mode Tampil / Mode Atur |
| `/rotasi nyala` · `/rotasi mati` | Rotasi preset |
| `/banner teks` | Banner informasi selama 5 menit |
| `/darurat teks` | Banner darurat dengan alarm, tampil sampai ditutup |
| `/templat` · `/tutupbanner` | Tampilkan templat banner lewat tombol · tutup banner |
| `/muatulang` · `/muatulang 2` · `/muatulang 2.3` | Muat ulang semua panel · monitor 2 · panel 3 di monitor 2 |
| `/teks` · `/teks 1.2 isi baru` · `/teks 1.2 jeda` · `/teks 1.2 jalan` | Daftar panel teks berjalan (dengan tombol jeda/jalan) · ganti teks (satu pesan per baris) · jeda · jalankan lagi. Nomor panel boleh dilewati bila hanya ada satu panel teks berjalan |
| `/teks 1.2 gaya` · `/teks 1.2 gaya neon` | Pilih gaya siap pakai lewat tombol (gaya yang sedang dipakai ditandai ✅), atau langsung dengan nama/potongan nama: Berita, Neon, Emas 3D, Papan LED, Peringatan, Garis tepi, Polos. Hanya warna, huruf, dan efek yang berubah |
| `/id` | Chat ID dan user ID pengirim (untuk mengatur izin) |
| `/bantuan` | Daftar perintah |

Balasan berisi tombol (mis. ◀️ Sebelum · 🔄 Segarkan · Berikut ▶️ di bawah `/status`), dan perintah muncul di menu
"/" Telegram.

1. Isi token bot di bagian **Peringatan panel bermasalah**.
2. Operator › Pengaturan › **Kendali lewat Telegram**: aktifkan. Chat peringatan otomatis diizinkan; tambahkan chat
   lain (mis. obrolan pribadi dengan bot) di **Chat lain yang diizinkan**. Kirim `/id` ke bot untuk mengetahui ID-nya.
3. Opsional: isi **Hanya pengguna ini** agar di grup hanya orang tertentu yang bisa memberi perintah.

### Kendali jarak jauh

Operasikan wall dari ponsel atau komputer lain di jaringan yang sama melalui browser (HTTPS):

<p>
  <img src="docs/screenshots/remote.png" alt="Halaman kendali jarak jauh di ponsel: tampilan, preset, banner, dan daftar panel" width="280">
  <img src="docs/screenshots/remote-teks.png" alt="Kendali panel teks berjalan dari ponsel: jeda, ganti teks, gerak, kecepatan, dan gaya" width="280">
</p>

- **Tampilan & preset:** Mode Tampil / Mode Atur, rotasi preset, pilih preset, atau preset sebelumnya/berikutnya (◀ ▶).
- **Banner:** tampilkan templat banner atau banner cepat, tutup banner.
- **Per monitor:** tampilkan wall di depan aplikasi lain, layar penuh jendela wall, muat ulang semua panel,
  keluar dari layar penuh panel.
- **Per panel** (ketuk pratinjau panel): ← kembali, → maju, ⌂ ke URL panel, ⟳ muat ulang, ⛶ layar penuh panel,
  ⧉ buka di panel baru, zoom (− / + / 100%), halaman rotasi sebelumnya/berikutnya, ganti URL panel (juga
  untuk mengisi panel kosong dengan URL halaman web atau alamat kamera), dan 🗑 hapus panel (ketuk dua kali).
- **Panel teks berjalan:** ⏸ Jeda / ▶ Jalankan, ganti teks (satu pesan per baris) dan label kiri, arah gerak,
  kecepatan Lambat/Sedang/Cepat, dan gaya siap pakai. Pengaturan rinci (huruf, efek, warna) tetap di Operator.
- **Kendali layar panel web** (🖱 Kendalikan layar): isi panel tampil langsung di ponsel dan bisa dioperasikan
  seperti remote desktop. Ketuk = klik, ketuk dua kali = klik ganda, geser = gulir (atau seret, lewat tombol
  *Geser*), roda mouse untuk menggulir dari komputer lain, kolom **Ketik** untuk mengirim teks ke kolom yang sedang
  aktif, serta tombol Enter, Backspace, Tab, Esc, dan panah. Fitur ini mati secara bawaan; aktifkan dengan
  **Izinkan kendali layar dan keyboard panel** di Operator.

Setiap panel menampilkan pratinjau langsung, status, dan alamat halaman yang sedang terbuka.

1. Operator › Pengaturan › **Kendali jarak jauh**: atur password (minimal 8 karakter), lalu aktifkan.
2. Buka alamat yang ditampilkan (mis. `https://192.168.1.20:8787`) dari perangkat lain dan masuk dengan password.
   Alamat `http://` lama otomatis dialihkan ke `https://`.
3. Sertifikat HTTPS dibuat oleh komputer ini, jadi saat pertama kali dibuka browser memperingatkan bahwa koneksi
   tidak bersifat pribadi: pilih **Lanjutkan** / **Kunjungi situs web ini**. Untuk memastikan yang terbuka benar-benar
   wall Anda, cocokkan sidik jari SHA-256 di detail sertifikat browser dengan yang tertera di Operator.
4. Saat pertama kali diaktifkan, Windows meminta izin firewall: pilih **Private networks**.

| Shortcut (di jendela wall) | Fungsi |
| --- | --- |
| Ctrl+E | Mode Atur / Mode Tampil |
| F11 | Panel aktif memenuhi seluruh monitor (panel lain tetap berjalan di belakang) |
| Esc | Keluar layar penuh panel · batal geser |
| F10 | Layar penuh jendela (juga di mode windowed: menghilangkan title bar) |
| F5 / Ctrl+R | Muat ulang halaman panel aktif |
| Alt+← / Alt+→ (atau tombol back/forward mouse) | Kembali / maju di panel aktif |
| Alt+Home | Kembali ke URL panel |
| Ctrl+L | Ubah URL panel aktif |
| Ctrl + / Ctrl − / Ctrl+0, Ctrl+roda | Zoom panel aktif |
| Ctrl+Tab | Panel aktif berikutnya |
| Ctrl+1…9 | Pindah preset |
| Ctrl+Spasi | Jalankan / jeda rotasi |
| Alt saat menggeser | Matikan magnet sementara |
| Shift saat menggeser | Balik perilaku isi-slot (pertahankan ukuran / isi penuh slot kosong) |

Di Windows, deteksi oklusi Chromium (`CalculateNativeWinOcclusion`) dimatikan: tanpa ini Chromium
menghentikan animasi dan `requestAnimationFrame` panel bila menganggap wall tertutup jendela lain, dan status
itu bisa terlambat pulih saat wall kembali di depan (animasi dashboard tampak diam).

Shortcut wall tidak diteruskan ke web di dalam panel. Tombol "Layar Penuh" milik web sendiri tetap berfungsi
dan terkurung di kotak panelnya (Esc untuk keluar).

## Build paket

Lokal (di OS targetnya masing-masing):

```bash
npm run fetch:mediamtx
npm run dist:win       # Windows: NSIS + portable .exe
npm run dist:linux     # Linux: .deb + AppImage
# macOS: MediaMTX per arsitektur, lalu dmg + zip untuk x64 dan arm64
MEDIAMTX_PLATFORM=darwin MEDIAMTX_ARCH=x64 npm run fetch:mediamtx
MEDIAMTX_PLATFORM=darwin MEDIAMTX_ARCH=arm64 npm run fetch:mediamtx
npm run dist:mac
```

**Rilis otomatis** — `.github/workflows/release.yml` membangun ketiga OS di runner GitHub Actions
(`windows-latest`, `ubuntu-latest`, `macos-latest`, Node.js 24), lalu menerbitkan semua installer + `SHA256SUMS.txt` ke
halaman Releases. Isi halaman rilis adalah bagian versi tersebut dari `CHANGELOG.md`, diikuti petunjuk unduh dari
`.github/release-notes.md`; build gagal bila `CHANGELOG.md` belum memuat versi yang dirilis.

```bash
# naikkan "version" di package.json, tambahkan bagian versi di CHANGELOG.md, commit, lalu:
git tag -a v<versi> -m "v<versi>"
git push origin main v<versi>
```

Rilis juga memuat `latest.yml`, `latest-linux.yml`, `latest-mac.yml`, dan `*.blockmap`: file inilah yang dibaca
fitur **Pembaruan aplikasi** di Operator. Jangan dihapus dari halaman rilis, dan jangan menerbitkan rilis manual
tanpa file ini, karena aplikasi yang sudah terpasang tidak akan bisa memperbarui dirinya. Alamat repositori
pembaruan ada di `publish` (`electron-builder.yml`) dan `UPDATE_REPO` (`src/shared/update.ts`); keduanya harus sama.

**Tanpa dependensi deprecated** — beberapa alat build electron-builder masih menarik paket yang sudah deprecated,
jadi `overrides` di `package.json` menggantinya dengan versi/pengganti yang API-nya kompatibel:
`@electron/asar` 4 (tanpa `glob@7`/`inflight`), `global-agent` 4 (tanpa `boolean`), `lodash.isequal` → alias
`fast-deep-equal` (dipakai electron-updater), dan `rimraf@2` milik `temp` → `scripts/compat/rimraf` (berbasis
`fs.rm`). Periksa dengan `npm ci`: tidak boleh ada baris `npm warn deprecated`. Hapus override yang sudah tidak
diperlukan bila electron-builder/electron-updater versi baru sudah tidak memakai paket tersebut.

Ikon Windows memakai `build/icon.ico` yang sudah jadi; Linux/macOS memakai `build/icon.png` (512×512).
Installer belum ditandatangani: Windows SmartScreen memperingatkan saat pertama dijalankan, dan macOS hanya diberi
tanda tangan ad-hoc (`build/afterPack.cjs`) sehingga Gatekeeper perlu dibuka sekali
(`xattr -cr "/Applications/Video Wall NR.app"` atau klik-kanan → Open).

`appId` = `itsupport.videowallbrowser` (di `electron-builder.yml`). **Jangan diubah setelah aplikasi
terpasang**: Windows akan menganggapnya aplikasi lain (dua entri uninstall/shortcut).

## Instalasi

- **Windows**: jalankan installer (`_Windows_x64_Setup.exe`) atau versi portable (`_Windows_x64_Portable.exe`). Aktifkan
  **Jalan otomatis saat login** di Operator › Pengaturan, dan auto-login Windows (`netplwiz`) untuk akun wall.
- **Ubuntu / Debian**: `sudo dpkg -i Video_Wall_NR_v<versi>_Linux_amd64.deb`. Bila `dpkg` melaporkan dependensi
  yang kurang, lengkapi dengan `sudo apt-get install -f` (hanya melengkapi dependensi; aplikasinya tetap dipasang
  oleh `dpkg`). Jalankan dari menu aplikasi atau perintah `video-wall-browser`.
- **Linux lain**: `chmod +x Video_Wall_NR_v<versi>_Linux_x86_64.AppImage` lalu jalankan.
- **macOS**: buka `.dmg` (`macOS_arm64` untuk Apple Silicon, `macOS_x64` untuk Intel), seret ke *Applications*, lalu
  `xattr -cr "/Applications/Video Wall NR.app"` sekali sebelum dibuka.

### Memperbarui aplikasi

Mulai v0.2.13, aplikasi bisa diperbarui dari **Operator › Pengaturan › Pembaruan aplikasi**
tanpa memasang ulang. Versi baru diperiksa saat aplikasi mulai lalu setiap 6 jam, diunduh di latar belakang, dan
**baru dipasang saat operator menekan "Pasang & mulai ulang"**. Wall berjalan 24/7, jadi aplikasi tidak pernah
me-restart sendiri. Saat dipasang, aplikasi menyimpan preset, menghentikan MediaMTX, menutup wall, menjalankan
installer, lalu terbuka kembali otomatis.

| Instalasi | Pembaruan |
|---|---|
| Windows installer (`_Setup.exe`) | Langsung dari aplikasi (Windows meminta izin administrator) |
| Linux AppImage | Langsung dari aplikasi |
| Linux `.deb` | Langsung dari aplikasi (meminta password administrator lewat `pkexec`) |
| Windows portable, macOS | Hanya pemberitahuan + tombol ke halaman unduhan (macOS belum ditandatangani Apple) |

Versi yang terpasang **sebelum** fitur ini ada (v0.2.12 ke bawah) perlu dipasang ulang sekali dengan installer
versi baru. Setelah itu pembaruan berikutnya bisa langsung dari aplikasi.

### X11 vs Wayland

- Di Wayland, aplikasi tidak bisa menempatkan window ke monitor tertentu, sehingga window wall bisa menumpuk dan
  latarnya berkedip. Karena itu, di sesi Wayland (bawaan Ubuntu Desktop) aplikasi **otomatis memulai ulang dirinya
  sekali lewat X11** (XWayland, `--ozone-platform=x11`). Ini berlaku untuk menu aplikasi, terminal, AppImage, dan
  jalan otomatis saat login.
- Sesi **Ubuntu on Xorg** (pilih di layar login) tetap disarankan untuk wall permanen.
- Untuk menguji Wayland native: `VW_OZONE=wayland video-wall-browser` (Operator akan menampilkan peringatan).
- Auto-login grafis perlu diaktifkan agar wall menyala sendiri setelah reboot.

## Data & log

| Item | Lokasi (userData) |
| --- | --- |
| Preset & pengaturan | `presets/*.json`, `settings.json`, `state.json` (preset aktif) |
| Password RTSP | `credentials.json` (terenkripsi safeStorage) |
| Log aplikasi | `logs/main.log` (rotasi 5 MB) |
| Metrik per tile | `logs/metrics.csv` (tiap 10 detik, rotasi 50 MB) |

Linux: `~/.config/Video Wall NR`, Windows: `%APPDATA%\Video Wall NR` (mengikuti `productName`).
Data dari nama lama (`Video Wall Browser`) dipindahkan otomatis saat versi baru pertama kali dijalankan.

## Keamanan (ringkas)

- `contextIsolation`, `sandbox`, `nodeIntegration: false`; semua permission web ditolak kecuali fullscreen
  (tombol "Layar Penuh" web, terkurung di kotak panel); download diblokir; popup ditolak.
- Navigasi tile web hanya `http(s)`; tile web tidak bisa mengakses port sidecar loopback.
- IPC operator hanya diterima dari window operator; semua payload divalidasi zod.
- IPC `wall:*` hanya diterima dari UI wall yang terdaftar; monitor diambil dari jendela pengirim (bukan dari
  payload), jadi UI satu monitor tidak bisa mengubah panel monitor lain. Tile (konten luar) tidak punya preload.
- Sertifikat self-signed hanya diterima bila host + fingerprint disematkan di pengaturan, atau bila panel
  memakai **Abaikan error sertifikat** (per panel, atau untuk semua panel lewat menu ⚙ wall; setara
  "Proceed anyway" di Chrome, mis. untuk server yang diakses lewat IP). Panel dengan opsi ini memakai session
  terpisah (`persist:tile-<id>-insecure`), sehingga login perlu diulang sekali setelah opsi diubah.
- Password RTSP dan token bot Telegram disimpan terenkripsi (safeStorage), tidak ada di berkas preset/ekspor.
- Kendali lewat Telegram: mati secara bawaan; perintah hanya diterima dari chat yang diizinkan (chat peringatan +
  daftar tambahan) dan, bila diisi, hanya dari user ID tertentu. Perintah dari chat lain diabaikan tanpa balasan
  (kecuali `/id`) dan dicatat di log; perintah yang menumpuk saat wall mati tidak dijalankan. Semua teks dari luar
  di-escape untuk MarkdownV2; bila Telegram menolak format, pesan dikirim ulang sebagai teks biasa.
- Kendali jarak jauh: mati secara bawaan; hanya HTTPS (TLS 1.2+) dengan sertifikat self-signed (kunci EC P-256,
  berlaku 825 hari) yang dibuat otomatis untuk nama komputer dan semua IP jaringan lokal, disimpan terenkripsi
  (safeStorage), dan dibuat ulang bila IP berubah atau masa berlakunya tinggal 30 hari. Permintaan HTTP biasa di
  port yang sama dialihkan ke HTTPS, dan API (termasuk login) tidak dilayani lewat HTTP. HSTS sengaja tidak
  dipasang karena membuat browser menolak sertifikat self-signed sama sekali. Password disimpan sebagai hash
  scrypt (terenkripsi safeStorage); sesi lewat cookie `HttpOnly` + `Secure` + `SameSite=Strict` (berlaku 12 jam,
  hilang saat password diganti atau aplikasi ditutup); setiap `POST` wajib membawa header khusus (perlindungan
  CSRF); login dikunci 60 detik setelah 5 kali gagal; CSP ketat dan semua masukan divalidasi zod. Kendali layar
  dan keyboard panel punya sakelar izin sendiri (mati secara bawaan) dan hanya berlaku untuk panel web.
- CSS khusus panel hanya mengubah tampilan halaman di panel itu (disuntikkan lewat `insertCSS`, tanpa JavaScript).
- MediaMTX: hanya `127.0.0.1`, akses anonim hanya `read`, API memakai token acak per sesi.
- CSP disuntikkan pada build produksi (varian operator — juga dipakai UI wall — dan video).

Catatan: di Linux tanpa keyring, `safeStorage` bisa jatuh ke "weak" (teks sandi lemah); UI menampilkan tingkat kekuatannya.
