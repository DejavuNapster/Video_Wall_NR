Aplikasi desktop video wall multi-monitor: panel halaman web, kamera RTSP, HLS, WebRTC (WHEP), MJPEG, jam, dan teks berjalan.

## Unduh

| Sistem | File |
| --- | --- |
| Windows 10/11 (x64) — installer | `Video_Wall_NR_v<versi>_Windows_x64_Setup.exe` |
| Windows 10/11 (x64) — portable (tanpa instal) | `Video_Wall_NR_v<versi>_Windows_x64_Portable.exe` |
| Ubuntu / Debian (x64) | `Video_Wall_NR_v<versi>_Linux_amd64.deb` |
| Linux lain (x64) | `Video_Wall_NR_v<versi>_Linux_x86_64.AppImage` |
| macOS Apple Silicon (M1/M2/M3/M4) | `Video_Wall_NR_v<versi>_macOS_arm64.dmg` (atau `.zip`) |
| macOS Intel | `Video_Wall_NR_v<versi>_macOS_x64.dmg` (atau `.zip`) |

`SHA256SUMS.txt` berisi checksum semua file. `latest*.yml` dan `*.blockmap` dipakai fitur pembaruan di dalam
aplikasi, jadi tidak perlu diunduh.

## Instalasi

**Windows** — jalankan installer. SmartScreen mungkin memperingatkan karena aplikasi belum ditandatangani:
klik *More info* → *Run anyway*.

**Ubuntu / Debian** — pasang dengan `dpkg`:

```bash
sudo dpkg -i Video_Wall_NR_v<versi>_Linux_amd64.deb
```

Bila `dpkg` melaporkan dependensi yang kurang, lengkapi dengan `sudo apt-get install -f`, lalu jalankan dari menu
aplikasi atau dengan perintah `video-wall-browser`. Di sesi Wayland (bawaan Ubuntu Desktop), aplikasi otomatis
berjalan lewat X11 (XWayland) agar setiap monitor wall mendapat jendelanya sendiri. Untuk wall permanen, sesi
**Ubuntu on Xorg** (pilih di layar login) tetap disarankan.

**AppImage**

```bash
chmod +x Video_Wall_NR_v<versi>_Linux_x86_64.AppImage
./Video_Wall_NR_v<versi>_Linux_x86_64.AppImage
```

**macOS** — buka `.dmg`, seret *Video Wall NR* ke *Applications*. Aplikasi belum ditandatangani Apple
Developer ID, jadi Gatekeeper menolaknya saat pertama dibuka. Jalankan sekali di Terminal:

```bash
xattr -cr "/Applications/Video Wall NR.app"
```

lalu buka seperti biasa (atau klik-kanan → *Open*).

## Memperbarui

Mulai v0.2.13, versi berikutnya bisa dipasang langsung dari **Operator › Pengaturan › Pembaruan aplikasi** tanpa
memasang ulang: installer Windows, AppImage, dan `.deb`. Versi portable dan macOS mendapat pemberitahuan dan
tombol ke halaman unduhan. Dari v0.2.12 atau sebelumnya, pasang installer versi ini sekali seperti biasa.

## Pemakaian singkat

- Jendela wall tampil layar penuh di setiap monitor; jendela **Operator** untuk preset, rotasi/jadwal, banner, dan pengaturan.
- **Ctrl+E** Mode Atur / Mode Tampil · **Ctrl+Alt+O** tampilkan Operator · **Ctrl+Alt+W** tampilkan wall · **Ctrl+Alt+Q** keluar.
- Panel web berperilaku seperti tab browser: ← → ⟳ ⌂ dan ⧉ buka di panel baru.
- Panel web dapat menampilkan beberapa dashboard bergantian dan diberi CSS khusus (sembunyikan header/menu).
- Teks berjalan dengan gaya teks (tebal, miring, kapital), efek bayangan/3D/garis tepi/berpendar, label kiri, beberapa pesan, gaya siap pakai, serta kendali gerak (arah, bersambung, bolak-balik, jeda) dan pratinjau langsung; teks bisa diganti dan dijeda juga dari kendali jarak jauh dan perintah Telegram /teks.
- Operator menampilkan pratinjau langsung setiap panel; banner bisa disimpan sebagai templat, dijadwalkan, dan diberi bunyi alarm.
- Peringatan otomatis ke webhook/Telegram bila panel bermasalah (Operator › Pengaturan).
- Kendali wall lewat perintah bot Telegram dari mana saja: /status, /foto, /preset, /banner, /darurat, /muatulang, dan lainnya, dengan tombol interaktif dan daftar chat/pengguna yang diizinkan.
- Geser panel ke slot kosong dan ukurannya menyesuaikan otomatis; lepas di atas panel lain untuk bertukar tempat. Zoom halaman web dan huruf jam/teks berjalan ikut diskalakan saat ukuran panel berubah.
- Pilih **Halus** di toolbar wall (Grid / Halus / Bebas) untuk membuat banner atau jam lebih tipis, hingga 1/16 tinggi layar.
- Panel teks berjalan dan jam mengikuti bentuk panel: pada panel tegak teks diputar 90° dan angka jam bersusun ke bawah (Inspector › Orientasi: Otomatis / Horizontal / Vertikal).
- Kendali jarak jauh lewat browser (HTTPS) di jaringan lokal (Operator › Pengaturan): preset, banner, navigasi, layar penuh, zoom, ganti URL, dan hapus panel dari ponsel, serta kendali layar dan keyboard panel web seperti remote desktop.
