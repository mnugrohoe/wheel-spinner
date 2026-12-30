# Lucky Draw

Aplikasi undian doorprize dalam satu file HTML. Jalan offline di Chrome atau Edge, tanpa instalasi dan tanpa server.

## Pakai di komputer acara

**[Download `index.html` dari rilis terbaru](https://github.com/mnugrohoe/wheel-spinner/releases/latest/download/index.html)**, atau clone repo ini lalu build sendiri (butuh Node.js 20+ dan pnpm):

```sh
git clone https://github.com/mnugrohoe/wheel-spinner.git
cd wheel-spinner
pnpm install
pnpm build   # hasilnya dist/index.html
```

1. Salin `index.html` ke komputer acara (flash disk, email, apa saja).
2. Klik dua kali file itu.
3. Isi **Peserta** dan **Hadiah** (impor Excel atau tambah manual), lalu buka **Undian**.

Data tersimpan di browser komputer itu. Untuk pindah komputer: **Pengaturan > Cadangkan semua data**, salin file `.json`-nya bersama `index.html`, lalu **Pulihkan dari cadangan** di komputer tujuan. Data dari aplikasi Lucky Draw versi lama di browser yang sama dipindahkan otomatis saat pertama dibuka.

## Alur undian

- **Putar**, lalu nama berhenti sendiri setelah durasi yang diatur, atau tekan **Stop** (mode berhenti manual).
- Setelah nama keluar: **Terima** (hadiah tercatat), **Hangus** (orang itu gugur, hadiah tetap tersedia), **Undi ulang** (abaikan hasil, langsung putar lagi), atau **Batal**.
- Hadiah yang habis otomatis pindah ke hadiah berikutnya. Urutan hadiah diatur di halaman Hadiah.
- **Undi grup dulu** (Pengaturan): putaran pertama memilih grup, putaran kedua memilih nama di grup itu.

### Tampilan putaran (Pengaturan > Tampilan undian)

| Mode | Cocok untuk |
|------|-------------|
| Drum | Ratusan peserta. Satu nama besar di bingkai lampu, selalu terbaca. |
| Papan nama | Ratusan peserta. Semua nama tampil, sorotan melompat lalu melambat ke pemenang. |
| Roda | Peserta sedikit atau putaran grup. |

Layar Undian memenuhi seluruh layar. Daftar hadiah ada di tombol **Hadiah** (panel geser), petunjuk tombol di tombol **?**, dan halaman lain di **Menu**. Bahasa Indonesia atau English dipilih di Menu atau Pengaturan. Cara berhenti (otomatis atau manual) diatur di **Pengaturan > Putaran**; putaran grup dan putaran peserta punya pengaturan sendiri (putaran grup aktif bila "Undi grup dulu" menyala).

### Tombol remote, keyboard, dan gamepad (halaman Undian)

Semua tombol bisa diubah di **Pengaturan > Remote dan controller**: tekan Tambah, lalu tekan tombol keyboard, remote presentasi, atau gamepad. Bawaan:

| Tombol | Aksi |
|--------|------|
| `Spasi` `Enter` `→` `↓` `Page Down` | Putar, atau Stop saat berputar |
| `←` `Page Up` / `↑` | Hadiah sebelumnya / berikutnya |
| `C` / `V` / `R` | Terima / Hangus / Undi ulang |
| `Esc` | Batal |

## Format Excel

Unduh template dari halaman Peserta atau Hadiah. Judul kolom dibaca longgar (huruf besar, spasi, dan garis miring diabaikan).

- **Peserta**: `Nama` (wajib), `ID/Nomor`, `Grup` (juga dikenali: Divisi, Departemen, Lokasi), `Sub Grup`. Peserta yang sudah ada dilewati: ID sama, atau nama dan grup sama bila ID kosong.
- **Hadiah**: `Hadiah` (wajib), `Jumlah`, `Ikon`, `Keterangan`. File `.json` ekspor aplikasi lama juga bisa diimpor.
- Satu file dengan sheet bernama `Peserta` dan `Hadiah` bisa dipakai untuk kedua impor.

Folder `data/` untuk menyimpan daftar peserta dan hadiah asli di komputer ini. Folder ini sengaja tidak masuk git (lihat `.gitignore`) agar nama peserta tidak ikut ter-push. Impor filenya lewat halaman Peserta dan Hadiah.

Ekspor hasil (halaman Pemenang) berisi tiga sheet: Pemenang, Rekap Hadiah, dan Belum Menang. Sheet Belum Menang bisa langsung diimpor lagi sebagai daftar peserta putaran berikutnya.

## Pengembangan

Butuh Node.js 20+ dan pnpm.

```sh
pnpm install
pnpm dev     # build ulang otomatis setiap src/ berubah; buka dist/index.html
pnpm build   # buat dist/index.html
pnpm test    # build, lalu uji semua tombol di Chrome/Edge lokal (SHOTS=1 untuk screenshot)
```

```
src/index.html        kerangka halaman
src/css/              base (warna, font), layout, stage, pages, dialogs
src/fx/fx.js          confetti pemenang (three.js)
src/js/               util, i18n (id/en), sheets (impor/ekspor), sound, store, spinner-*, stage, controls, page-*, app
assets/fonts/         Bebas Neue dan Outfit, ditanam ke build
scripts/build.mjs     menggabungkan semuanya (plus SheetJS dan three.js) jadi satu file
tests/e2e.mjs         uji ujung ke ujung
```

Confetti mati otomatis bila animasi Windows dimatikan (Settings > Accessibility > Visual effects > Animation effects) atau browser tidak mendukung WebGL.

Warna bisa diganti di **Pengaturan > Tampilan**: warna utama dan warna latar dari palet [Tailwind](https://tailwindcss.com/docs/colors), berlaku untuk tema terang dan gelap.

Semua suara dibuat langsung oleh browser (Web Audio), jadi tidak ada file audio.
