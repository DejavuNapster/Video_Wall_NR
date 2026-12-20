# Catatan Perubahan

Semua perubahan penting pada Video Wall NR dicatat di berkas ini, versi terbaru di atas. Mulai v0.2.5, bagian
setiap versi juga ditampilkan di halaman [Releases](https://github.com/DejavuNapster/Video_Wall_NR/releases).
Versi 0.2.3 dan 0.2.4 hanya dicatat di sini dan tidak tersedia untuk diunduh.

## [0.2.16] - 2026-12-20

### Diperbaiki

- **Teks berjalan tetap halus pada kecepatan Cepat.** Gerak kini dikunci ke refresh layar (60/75/120/144 Hz
  terdeteksi otomatis): setiap frame teks bergeser jumlah piksel layar yang sama, sehingga tidak lagi tampak
  bergetar atau tersendat karena posisi jatuh di pecahan piksel. Gerak pelan tetap memakai posisi sub-piksel.
  Kecepatan sebenarnya bisa sedikit berbeda dari pengaturan (paling banyak setengah piksel per frame).
- Jendela wall tidak lagi memperlambat animasi (teks berjalan, jam) saat sedang tidak fokus.

## [0.2.15] - 2026-12-20

### Ditambahkan

- **Orientasi teks berjalan dan jam** (Inspector › Orientasi: Otomatis / Horizontal / Vertikal). Pada panel tegak,
  teks berjalan diputar 90° dan bergerak sepanjang tinggi panel; jam menyusun jam, menit, dan detik ke bawah
  dengan tanggal per baris. Otomatis mengikuti bentuk panel dan ikut berubah saat panel diubah ukurannya; strip
  jam yang lebar menaruh tanggal di samping jam. Pratinjau langsung kini juga ada untuk panel jam.
- Ukuran huruf teks berjalan dibatasi dan diskalakan menurut sisi pendek strip (lebar pada panel vertikal).

## [0.2.14] - 2026-12-20

### Ditambahkan

- **Mode Halus** di toolbar wall (Grid / Halus / Bebas): grid 2× lebih rapat (24×16), jadi panel tipis seperti
  banner dan jam/tanggal bisa dibuat setengah tinggi dari batas Grid biasa (1/16 tinggi layar), sementara geser
  panel tetap menempel ke sel dan mengisi slot kosong. Pindah antar mode tanpa mengubah ukuran di layar
  (Grid → Halus ×2, Halus → Bebas ×4); kembali ke mode yang lebih kasar dibulatkan, dan ditolak bila panel akan
  bertumpuk.

### Diubah

- Build memakai **Node.js 24 LTS** (sama dengan Node di dalam Electron 44); GitHub Actions memakai versi action
  yang berjalan di Node 24 (`checkout@v7`, `setup-node@v7`, `upload-artifact@v7`, `download-artifact@v8`,
  `action-gh-release@v3`), sehingga peringatan Node.js 20 deprecated hilang.
- Tidak ada lagi dependensi deprecated (`glob@7`, `inflight`, `rimraf@2`, `boolean`, `lodash.isequal`): diganti
  lewat `overrides` dengan pengganti yang kompatibel. Electron 44.13, Vite 8.4, dan dependensi lain diperbarui
  dalam rentang versinya; `@types/node` mengikuti Node 24.

## [0.2.13] - 2026-12-20

### Ditambahkan

- **Pembaruan aplikasi tanpa pasang ulang** (Operator › Pengaturan › Pembaruan aplikasi). Versi baru diperiksa
  saat aplikasi mulai lalu setiap 6 jam, diunduh di latar belakang dengan progres, lalu dipasang lewat tombol
  **Pasang & mulai ulang**: preset disimpan, MediaMTX dihentikan, wall ditutup, installer berjalan, dan aplikasi
  terbuka kembali otomatis. Aplikasi tidak pernah memasang atau me-restart sendiri. Header Operator menampilkan
  lencana saat ada versi baru, dan catatan rilisnya bisa dibaca langsung. Berlaku untuk installer Windows,
  AppImage, dan `.deb`. Versi portable dan macOS mendapat pemberitahuan dan tombol ke halaman unduhan.
  Versi yang sudah terpasang sebelumnya perlu dipasang ulang sekali dengan installer versi ini.
- **Geser panel ke slot kosong: ukuran menyesuaikan otomatis.** Panel yang dilepas di area kosong mengisi slot
  kosong di bawah kursor. Di Mode Grid panel selalu mengisi penuh slot itu; di Mode Bebas ukuran dipertahankan
  selama muat dan baru menyesuaikan slot bila tidak muat. Tahan **Shift** saat menggeser untuk membalik perilaku
  ini. Panel juga tidak lagi "merah/ditolak" saat menyenggol tetangga: panel digeser ke posisi terdekat yang muat.
- **Tukar panel**: lepas panel di atas panel lain untuk menukar tempat dan ukuran keduanya.
- **Skala isi** (toolbar wall, aktif bawaan): saat ukuran panel berubah (ubah ukuran, isi slot, tukar), zoom
  halaman web dan ukuran huruf jam/ticker ikut diskalakan sebanding ukuran panel.
- Pratinjau seret kini menampilkan jenis aksi (Geser / Isi slot kosong / Tukar panel / Ubah ukuran), ukuran
  baru, dan perubahan zoom/huruf yang akan diterapkan.

### Diperbaiki

- Jam dan teks berjalan tidak lagi terpotong di panel kecil: isinya diperkecil otomatis agar muat.
- Pesan "Panel kosong" / "Gagal memuat" tampil ringkas di panel kecil (pesan error lengkap di tooltip).

## [0.2.12] - 2026-11-17

### Ditambahkan

- **Perintah Telegram `/teks gaya`**: `/teks 1.2 gaya` menampilkan tombol gaya siap pakai (gaya yang sedang
  dipakai ditandai ✅), dan `/teks 1.2 gaya neon` langsung menerapkan gaya berdasarkan nama atau potongan namanya
  (Berita, Neon, Emas 3D, Papan LED, Peringatan, Garis tepi, Polos). Hanya warna, huruf, dan efek yang berubah;
  teks dan gerak tetap. Pesan panel `/teks 1.2` kini juga punya tombol **🎨 Gaya**.

## [0.2.11] - 2026-11-17

### Diperbaiki

- **Linux (Ubuntu Desktop): latar wall berkedip dan jendela wall tidak tampil di monitornya.** Sejak Electron 38,
  aplikasi berjalan sebagai aplikasi Wayland native di sesi Wayland (bawaan Ubuntu Desktop). Di Wayland, aplikasi
  tidak bisa menempatkan jendela ke monitor tertentu, sehingga jendela wall untuk beberapa monitor menumpuk dan
  berebut layar penuh. Paket `.deb` dan AppImage juga tidak memaksa mode X11 seperti yang tertulis di dokumentasi.
  Kini aplikasi otomatis memulai ulang dirinya sekali lewat X11 (XWayland) di sesi Wayland, dari menu aplikasi,
  terminal, AppImage, maupun jalan otomatis saat login. `VW_OZONE=wayland` tetap memakai Wayland native.
- Pratinjau teks berjalan di Inspector tidak lagi melebar keluar kolom saat scrollbar Inspector muncul.
- Pesan peringatan Wayland di Operator tidak lagi merujuk ke `install.sh` yang tidak ada.

### Diubah

- Petunjuk instalasi Ubuntu/Debian kini memakai `sudo dpkg -i …deb` (bila ada dependensi yang kurang:
  `sudo apt-get install -f`).
- README dilengkapi tangkapan layar: wall (Mode Tampil dan Mode Atur), Operator, Inspector dan gaya teks berjalan,
  serta kendali jarak jauh di ponsel.

## [0.2.10] - 2026-11-17

### Ditambahkan

- **Teks berjalan jauh lebih luwes**, diatur di Inspector dengan **pratinjau langsung** seukuran panel:
  - gaya teks: jenis huruf, Normal/Tebal/Sangat tebal, miring, huruf kapital, dan jarak huruf;
  - efek teks: **bayangan**, **3D**, **garis tepi**, dan **berpendar**, dengan warna dan kekuatan efek;
  - kendali gerak: ke kiri, ke kanan, naik, bolak-balik, atau diam dengan pesan bergantian; **bersambung tanpa
    jeda** (panel tidak pernah kosong); tepi memudar; tombol **Jeda/Jalankan** yang berhenti di posisinya;
  - beberapa pesan sekaligus (satu per baris) dengan pemisah pilihan, dan **label kiri** (mis. `BREAKING`);
  - latar gradasi dan tujuh gaya siap pakai (Berita, Neon, Emas 3D, Papan LED, Peringatan, Garis tepi, Polos).
- **Teks berjalan dari kendali jarak jauh**: Jeda/Jalankan, ganti teks dan label kiri, arah gerak, kecepatan, dan
  gaya siap pakai langsung dari ponsel. Pratinjau panel teks berjalan tampil dengan warnanya sendiri.
- **Perintah Telegram `/teks`**: daftar panel teks berjalan dengan tombol jeda/jalan, `/teks 1.2 isi baru` untuk
  mengganti teks (satu pesan per baris), serta `/teks 1.2 jeda` dan `/teks 1.2 jalan`. Nomor panel boleh dilewati
  bila hanya ada satu panel teks berjalan.

### Diubah

- Kecepatan teks berjalan kini berarti **detik untuk melintasi lebar panel**, sehingga kecepatannya tetap sama
  berapa pun panjang teks dan ukuran hurufnya. Panel teks berjalan yang sudah ada tetap tampil seperti biasa,
  hanya kecepatannya bisa sedikit berbeda.
- Batas teks berjalan dinaikkan dari 500 menjadi 2000 karakter.
- Nama panel teks berjalan di peta monitor Operator, kendali jarak jauh, dan `/status` Telegram kini cukup pesan
  pertamanya (dipotong), bukan seluruh teks.

## [0.2.9] - 2026-11-15

### Ditambahkan

- **Kendali wall lewat perintah bot Telegram**, dari mana saja dan tanpa membuka port (wall yang menghubungi
  Telegram). Memakai bot yang sama dengan peringatan:
  - `/status` — preset aktif, mode, rotasi, banner, dan kondisi setiap panel dengan nomor panel (mis. `1.2`);
    panel bermasalah ditandai beserta penyebabnya;
  - `/foto` — cuplikan semua panel (atau satu monitor) sebagai album foto;
  - `/preset`, `/berikut`, `/sebelum` — ganti preset lewat tombol, nama, atau nomor;
  - `/tampil`, `/atur`, `/rotasi` — Mode Tampil/Atur dan rotasi preset;
  - `/banner`, `/darurat`, `/templat`, `/tutupbanner` — banner informasi, banner darurat dengan alarm, templat;
  - `/muatulang` — semua panel, satu monitor, atau satu panel;
  - `/id` dan `/bantuan`.
- Tombol interaktif di bawah balasan (mis. ◀️ Sebelum · 🔄 Segarkan · Berikut ▶️ · 📸 Foto panel) dan menu "/"
  perintah di Telegram.
- Bagian **Kendali lewat Telegram** di Operator › Pengaturan: sakelar (mati secara bawaan), daftar chat tambahan
  yang diizinkan, dan daftar pengguna yang diizinkan (opsional, untuk membatasi grup), serta status bot.

### Diubah

- **Pesan Telegram kini rapi dan terstruktur**: judul tebal, keterangan miring, emoji, dan blok kode (MarkdownV2).
  Berlaku juga untuk peringatan panel bermasalah, pesan pulih, dan pesan uji. Peringatan kini menyertakan nomor
  panel dan perintah `/muatulang` untuk panel tersebut. Bila Telegram menolak format, pesan dikirim ulang sebagai
  teks biasa sehingga tidak pernah hilang. Pesan webhook tetap teks biasa.

### Keamanan

- Perintah hanya diterima dari chat yang diizinkan (dan pengguna tertentu bila diisi); perintah dari chat lain
  diabaikan tanpa balasan dan dicatat di log. Perintah yang terkirim saat wall mati tidak dijalankan ketika aplikasi
  menyala lagi.

## [0.2.8] - 2026-11-14

### Ditambahkan

- **Kendali layar panel web dari ponsel**, seperti remote desktop. Tombol **🖱 Kendalikan layar** di kendali panel
  menampilkan isi panel secara langsung (diperbarui terus-menerus) dan meneruskan sentuhan ke panel:
  - ketuk = klik, ketuk dua kali = klik ganda, geser = gulir; tombol **Geser** mengganti fungsi geser menjadi
    seret (mis. untuk peta atau slider); roda mouse juga bisa dipakai dari komputer lain;
  - kolom **Ketik** mengirim teks ke kolom yang sedang aktif di panel, dengan tombol Enter, Backspace, Tab, Esc,
    dan panah.
- Sakelar **Izinkan kendali layar dan keyboard panel** di Operator › Pengaturan › Kendali jarak jauh. Sakelar ini
  mati secara bawaan; selama mati, kendali layar ditolak oleh server.
- **Hapus panel** dari halaman kendali, dengan ketukan kedua sebagai konfirmasi agar tidak terhapus karena salah
  sentuh.

### Diubah

- **Kendali jarak jauh kini memakai HTTPS.** Sertifikat dibuat otomatis oleh komputer wall untuk nama komputer dan
  semua alamat IP jaringan lokalnya, disimpan terenkripsi, berlaku 825 hari, dan dibuat ulang otomatis bila IP
  berubah atau masa berlakunya hampir habis. Password dan semua perintah kini terkirim terenkripsi.
- Alamat `http://` lama otomatis dialihkan ke `https://` di port yang sama; login dan perintah lewat HTTP biasa
  ditolak.
- Operator menampilkan sidik jari SHA-256 sertifikat untuk dicocokkan di browser ponsel, beserta tanggal berlaku
  sertifikat.
- Cookie sesi kendali jarak jauh kini bertanda `Secure`.

## [0.2.7] - 2026-11-14

### Ditambahkan

- **Kendali wall dari jarak jauh.** Halaman kendali di ponsel atau komputer lain kini dapat mengendalikan wall
  secara langsung, tidak hanya preset dan banner. Ketuk panel untuk membuka tombol kendalinya:
  - **Navigasi panel web:** Kembali, Maju, Beranda (kembali ke URL panel), dan Muat ulang.
  - **Layar penuh panel:** panel memenuhi seluruh monitor (setara F11 di wall), ketuk lagi untuk kembali.
  - **Buka di panel baru:** halaman yang sedang terbuka dibuka di panel baru pada monitor yang sama.
  - **Zoom panel web:** perkecil, perbesar, dan kembali ke 100%.
  - **Rotasi halaman:** pindah ke halaman sebelumnya atau berikutnya pada panel yang memakai rotasi halaman.
  - **Ganti URL panel**, atau isi panel kosong dengan URL halaman web atau alamat kamera.
- **Kendali per monitor** di halaman kendali: Tampilkan wall, layar penuh jendela wall, muat ulang semua panel,
  dan keluar dari layar penuh panel.
- **Tombol preset sebelumnya/berikutnya** (◀ ▶) di halaman kendali.
- Halaman kendali menampilkan alamat halaman yang sedang terbuka di panel dan menandai panel yang sedang layar
  penuh.
- Halaman Releases di GitHub kini memuat daftar perubahan setiap versi, diambil dari `CHANGELOG.md`.

### Diubah

- Tombol muat ulang di halaman kendali kini memuat ulang halaman yang sedang terbuka di panel (sama seperti F5
  di wall), bukan kembali ke URL panel.

## [0.2.6] - 2026-11-14

### Ditambahkan

- **Pratinjau langsung** di peta Monitor & Panel pada Operator: cuplikan isi setiap panel, diperbarui sekitar
  setiap 4 detik dan dapat dimatikan.
- **CSS khusus per panel web** untuk menyembunyikan header, menu, scrollbar, atau pop-up cookie. CSS diterapkan
  tanpa memuat ulang halaman, dan tersedia potongan CSS siap pakai.
- **Rotasi halaman dalam satu panel:** beberapa dashboard ditampilkan bergantian dengan interval yang dapat diatur.
- **Peringatan panel bermasalah** ke webhook (Slack, Discord, Google Chat, n8n, dan sejenisnya) dan Telegram bila
  panel bermasalah melewati batas waktu, termasuk pesan pulih dan tombol kirim pesan uji. Token Telegram disimpan
  terenkripsi.
- **Templat banner:** banner dapat disimpan lalu ditampilkan dengan satu klik.
- **Jadwal banner** per jam dan hari, misalnya pengingat rapat.
- **Bunyi alarm banner:** sirene sekitar 5 detik, hanya diputar dari monitor 1.
- **Kendali jarak jauh lewat browser** di jaringan lokal: preset, Mode Tampil, rotasi preset, templat banner,
  banner cepat, pratinjau panel, dan muat ulang panel. Dilindungi password (hash scrypt), cookie sesi
  `HttpOnly` + `SameSite=Strict`, header anti-CSRF, dan penguncian setelah 5 kali gagal masuk.

### Diperbaiki

- Mengubah satu opsi peringatan atau kendali jarak jauh tidak lagi mengembalikan opsi lain ke nilai bawaan
  (misalnya port kembali ke 8787).

## [0.2.5] - 2026-11-14

### Diubah

- **Nama aplikasi menjadi Video Wall NR:** judul jendela, header Operator, shortcut, dan dokumentasi.
- Nama berkas rilis menjadi `Video_Wall_NR_v<versi>_<OS>_<arsitektur>`, misalnya
  `Video_Wall_NR_v0.2.5_Windows_x64_Setup.exe`.

### Ditambahkan

- Folder data lama (`Video Wall Browser`) dipindahkan otomatis ke folder nama baru saat aplikasi pertama kali
  dijalankan, sehingga preset, pengaturan, dan login panel tetap ada.
- Entri jalan otomatis Windows yang masih menunjuk ke exe lama didaftarkan ulang secara otomatis.
- Installer versi ini memperbarui instalasi lama, tidak memasang aplikasi kedua.

## [0.2.4] - 2026-11-14

Versi pertama yang dibangun lewat GitHub Actions. Rilisnya masih memakai nama lama (Video Wall Browser) sehingga
telah dihapus dari halaman Releases; perubahan versi ini sudah termasuk dalam v0.2.5.

### Ditambahkan

- **Build otomatis dengan GitHub Actions** untuk Windows (installer dan portable), Linux (`.deb` dan AppImage),
  serta macOS Intel dan Apple Silicon (`.dmg` dan `.zip`), lengkap dengan `SHA256SUMS.txt`, yang diterbitkan ke
  halaman Releases setiap kali tag versi baru di-push.
- Kolom **Judul** pada banner. Kolom ini terisi otomatis dari tema, dapat diubah sendiri (misalnya "Rapat
  Umum"), dan dapat dikosongkan agar banner hanya menampilkan teks utama.

### Diubah

- **Judul banner mengikuti tema:** Darurat → PENGUMUMAN DARURAT, Peringatan → PERINGATAN, Info → INFORMASI,
  Netral → PENGUMUMAN. Judul yang diketik sendiri tidak tertimpa saat tema diganti.
- Pilihan tema dipindahkan ke bagian atas formulir banner, dan pratinjau banner kini menampilkan judul.
- Tab "Banner Darurat" di Operator menjadi "Banner", karena banner tidak hanya untuk keadaan darurat.

### Diperbaiki

- Tema Peringatan, Info, dan Netral tidak lagi menampilkan judul "Pengumuman Darurat".

## [0.2.3] - 2026-11-14

Versi ini dibuat sebelum kode diunggah ke GitHub sehingga tidak memiliki rilis; perubahannya sudah termasuk dalam
v0.2.5.

### Ditambahkan

- **Navigasi seperti browser di setiap panel web:** ← kembali (Alt+←), → maju (Alt+→), ⟳ muat ulang (F5),
  ⌂ kembali ke URL panel (Alt+Home), dan ⧉ buka halaman di panel baru.
- Tombol **Tampilkan Wall** di Operator dan shortcut **Ctrl+Alt+W** untuk memunculkan wall di depan aplikasi lain.
- Jendela wall memiliki ikon taskbar sendiri, sehingga selalu dapat dibuka kembali.

### Diubah

- Kolom URL panel mengikuti halaman yang sedang terbuka, seperti address bar browser.
- Tombol ⟳ memuat ulang halaman yang sedang terbuka, bukan URL awal panel.
- Tombol pada bilah panel menyesuaikan lebar panel.

### Diperbaiki

- Link yang membuka tab baru dan tombol "+ Panel" tidak lagi gagal dengan pesan "Monitor penuh": panel asal atau
  panel aktif dibelah dua.
- Pada komputer dengan satu monitor, wall kini tampil layar penuh di depan saat aplikasi dibuka, tidak lagi
  tersembunyi di belakang jendela Operator.
