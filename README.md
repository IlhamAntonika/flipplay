# FlipPlay

FlipPlay adalah platform eksplorasi katalog **Anime** dan pengelolaan konten (film, series, game, music) berbasis **REST API Laravel 12** dengan **frontend JavaScript**. Katalog anime utama diambil langsung dari **AniList GraphQL API** (gratis, tanpa API key), sedangkan media internal dikelola lewat Laravel. Pengguna dapat mendaftar, login, menyimpan koleksi, dan role **creator** dapat mengelola konten melalui **Creator Studio**, termasuk mengunggah thumbnail.

## Teknologi

- **Backend:** Laravel 12, PHP >= 8.2, MySQL
- **Autentikasi:** JWT (`php-open-source-saver/jwt-auth`), guard `api`
- **Katalog Anime:** AniList GraphQL API (`https://graphql.anilist.co`) — gratis, tanpa API key, CORS terbuka
- **Frontend:** HTML, CSS, JavaScript murni (`fetch`), disajikan dengan Live Server
- **Pengujian:** Postman Collection dan PHPUnit feature test

## Fitur yang Telah Diimplementasikan

1. **Katalog media publik** — daftar dan detail media dapat diakses tanpa login (`GET /api/media`, `GET /api/media/{media}`).
2. **Autentikasi JWT** — register, login, profil aktif (`me`), dan logout. Logout memasukkan token ke blacklist sehingga token lama tidak dapat dipakai lagi.
3. **Role-Based Access Control (RBAC)** — role `user` (default) dan `creator`. Role tidak dapat dikirim saat register dan akun creator dibuat melalui seeder.
4. **Creator Studio** — CRUD konten media khusus role `creator` (`/api/creator/media`).
5. **Upload thumbnail** — validasi gambar (JPG/JPEG/PNG/WEBP, maksimal 10 MB), disimpan di disk `public`, dan URL publik dikembalikan pada `thumbnail_url`.
6. **Koleksi pengguna** — pengguna dapat menambah, melihat, dan menghapus media dari koleksinya melalui API (`/api/users/{user}/collection`).
7. **Frontend editorial** — halaman Beranda, Detail Anime, Koleksi Saya, Register, Login, dan Creator Studio dengan desain gelap/terang ala situs referensi: top bar mono + jam live, hero "playhead" dengan reel poster 3D interaktif yang **berputar mengikuti scroll** (pinned di desktop) dan **miring/parallax mengikuti gerakan kursor** (drag, tombol ↑/↓, klik frame, daftar index, marquee judul raksasa, partikel; auto-rotate di layar kecil), toggle tema `Lights off / Lights on` dengan transisi lingkaran, hamburger menu overlay, dan footer.
8. **Katalog Anime (AniList)** — hero reel unggulan, bagian **Trending**, pencarian judul, filter genre, filter status, sorting, pagination, halaman detail (poster, sinopsis, genre, rating, status, tahun, episode, studio, durasi, sumber, jadwal tayang, trailer, rekomendasi), plus loading/empty/error state dan caching.
9. **Sinkronisasi Anime ke database** — perintah `php artisan anime:sync` (dan `AnimeMediaSeeder`) mengimpor anime populer dari AniList ke tabel `media` beserta posternya, sehingga Library FlipPlay, koleksi, dan Creator Studio memakai data anime yang sama dengan katalog live.
10. **Postman Collection** — koleksi pengujian alur sukses dan gagal untuk seluruh endpoint.
11. **Feature test** — test otomatis untuk autentikasi, RBAC, CRUD Creator Studio, upload, dan koleksi.
12. **Tautan Berbagi (UAP)** — pengguna dapat membuat tautan berbagi untuk media (token acak + masa berlaku 24 jam dari backend), melihat daftar tautan miliknya, membuka tautan publik tanpa login, dan mencabut tautannya.

## Struktur Proyek

```text
flipplay-api/
├── app/
│   ├── Console/Commands/       # SyncAnimeMedia.php (anime:sync)
│   ├── Http/Controllers/Api/   # Auth, Media, User, Collection
│   ├── Http/Middleware/        # CheckRole
│   ├── Http/Requests/          # Register, Login, SaveMedia, AddMediaToCollection
│   ├── Http/Resources/         # UserResource, MediaResource
│   └── Models/                 # User, Media
├── config/                     # auth.php (guard api jwt), cors.php, jwt.php
├── database/
│   ├── migrations/             # tabel users, media, media_user, dll.
│   ├── seeders/                # DatabaseSeeder, CreatorSeeder, AnimeMediaSeeder
│   └── setup_laragon.sql       # membuat database + database test
├── frontend/                   # index.html, anime.html, collection.html, creator.html, login.html, register.html
│   ├── config.js               # API_BASE_URL
│   ├── css/style.css           # desain editorial + tema terang/gelap + hero reel
│   └── js/                     # api.js, auth.js, common.js, creator.js,
│                               # animeService.js, animeHero.js, anime.js, animeDetail.js,
│                               # media.js, collection.js
├── postman/
│   ├── FlipPlay_Modul4.postman_collection.json
│   └── FlipPlay_Modul5.postman_collection.json
├── routes/api.php
├── tests/Feature/FlipPlayApiTest.php
├── API.md
├── ANIME_API.md                # dokumentasi integrasi AniList + sinkronisasi
├── PANDUAN_DEMO_PRESENTASI.md
└── README.md
```

## Kebutuhan

- PHP 8.2 atau lebih tinggi
- Composer
- MySQL (Laragon/XAMPP) yang sedang berjalan
- Browser + VS Code dengan ekstensi **Live Server** untuk menjalankan frontend
- Postman (untuk pengujian API)

## Instalasi dan Konfigurasi Backend

```bash
git clone https://github.com/IlhamAntonika/flipplay.git flipplay-api
cd flipplay-api
composer install
cp .env.example .env
php artisan key:generate
```

Di PowerShell, perintah salin `.env` dapat ditulis:

```powershell
Copy-Item .env.example .env
```

Buat database MySQL kosong (contoh: `demomodul5`). Di Laragon bisa memakai HeidiSQL atau menjalankan file SQL yang tersedia:

```powershell
Get-Content database\setup_laragon.sql -Raw |
  & "C:\laragon\bin\mysql\mysql-8.0.30-winx64\bin\mysql.exe" -u root
```

Sesuaikan bagian database dan JWT pada `.env`:

```dotenv
APP_URL=http://127.0.0.1:8000
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=demomodul5
DB_USERNAME=root
DB_PASSWORD=
JWT_BLACKLIST_ENABLED=true
```

Buat secret JWT:

```bash
php artisan jwt:secret
```

Jika muncul pertanyaan untuk menimpa secret yang sudah ada, jawab `yes` atau jalankan `php artisan jwt:secret --force`.

Lanjutkan migrasi, seeder, storage link, dan bersihkan cache konfigurasi:

```bash
php artisan config:clear
php artisan migrate --seed
php artisan storage:link
```

## Menjalankan Backend

```bash
php artisan serve --host=127.0.0.1 --port=8000
```

Base URL API: `http://127.0.0.1:8000/api`

## Menjalankan Frontend

1. Buka folder `frontend` di VS Code.
2. Klik kanan `index.html` → **Open with Live Server** (biasanya berjalan di `http://127.0.0.1:5500`).
3. Pastikan `frontend/config.js` mengarah ke backend:

   ```js
   window.FLIPPLAY_CONFIG = {
       API_BASE_URL: 'http://127.0.0.1:8000/api'
   };
   ```

4. CORS backend sudah mengizinkan Live Server pada `config/cors.php`:

   ```php
   'allowed_origins' => [
       'http://127.0.0.1:5500',
       'http://localhost:5500',
   ],
   ```

   Jika frontend dijalankan di origin lain, tambahkan origin tersebut lalu jalankan `php artisan config:clear`.

Jangan membuka halaman lewat `file://`; gunakan Live Server agar request API dan navigasi berjalan normal.

## Akun Demo (Seeder)

| Role | Email | Password |
|---|---|---|
| user | `alif@example.test` | `demo12345` |
| user | `nisrina@example.test` | `demo12345` |
| creator | `creator@flipplay.test` | `creator12345` |

Akun `creator` dibuat oleh `database/seeders/CreatorSeeder.php`. Akun baru yang mendaftar melalui API selalu mendapat role `user`.

## Data Demo (Sinkron dengan AniList)

`database/seeders/AnimeMediaSeeder.php` memanggil perintah `php artisan anime:sync --limit=12`, yang mengambil **12 anime terpopuler** dari AniList (urutan `POPULARITY_DESC`, tanpa konten adult) lalu menyimpannya ke tabel `media` beserta posternya:

| # | Judul (tabel `media`) | Tipe | Tahun |
|---:|---|---|---:|
| 1 | Attack on Titan | series | 2013 |
| 2 | Demon Slayer: Kimetsu no Yaiba | series | 2019 |
| 3 | JUJUTSU KAISEN | series | 2020 |
| 4 | Death Note | series | 2006 |
| 5 | My Hero Academia | series | 2016 |
| 6 | Hunter x Hunter (2011) | series | 2011 |
| 7 | One-Punch Man | series | 2015 |
| 8 | ONE PIECE | series | 1999 |
| 9 | Tokyo Ghoul | series | 2014 |
| 10 | Attack on Titan Season 2 | series | 2017 |
| 11 | Fullmetal Alchemist: Brotherhood | series | 2009 |
| 12 | Naruto | series | 2002 |

- Daftar ini diambil dari 12 anime terpopuler AniList dan sama dengan halaman pertama **Katalog Anime** pada urutan default *Paling Populer* (live dari AniList), jadi katalog di website dan isi database HeidiSQL sinkron.
- Poster diunduh ke `storage/app/public/media/anime/<id-anilist>.jpg` (`thumbnail_path = media/anime/<id>.jpg`). Jika unduhan gagal, dibuat poster SVG lokal sebagai fallback.
- Folder `media/anime` (poster hasil sinkronisasi) terpisah dari `media/thumbnails` (upload Creator Studio), sehingga pembersihan thumbnail tidak menghapus poster anime.
- Jalankan ulang sinkronisasi kapan saja (idempoten, tidak membuat duplikat judul):

  ```bash
  php artisan anime:sync            # default 12 anime populer
  php artisan anime:sync --limit=20 # jumlah lain (maks. 25)
  ```

- `DatabaseSeeder` sudah memanggil `AnimeMediaSeeder`, jadi `php artisan migrate --seed` atau `migrate:fresh --seed` otomatis menghasilkan 3 akun demo + 12 media anime. Proses ini membutuhkan internet ke AniList; jika offline, seeding tetap selesai tanpa data anime (peringatan ditampilkan).

## Katalog Anime (AniList)

- Sumber data: **AniList GraphQL API** — lihat detail query, caching, batas permintaan, dan alasan pemilihan di [`ANIME_API.md`](ANIME_API.md).
- Pemisahan data: katalog anime di Beranda & Detail memakai AniList secara live; **Library FlipPlay** (`/api/media`), **Koleksi Saya** (`media_user`), dan **Creator Studio** memakai database Laravel. `anime:sync` menjembatani keduanya dengan menyalin anime populer ke tabel `media`.
- Mengedit atau menghapus media lewat Creator Studio hanya mengubah salinan di database internal (tidak mengubah data di AniList), dan aman karena katalog live tetap berjalan terpisah.

## Cara Penggunaan Fitur

1. **Eksplorasi anime** — buka Beranda. Hero menampilkan reel poster 3D interaktif dari anime **Trending** AniList: **scroll ke bawah** untuk memutar reel melewati 12 anime (di desktop hero tertahan/pinned selama reel berputar, lalu lanjut ke bagian berikutnya), gerakkan **kursor** di atas hero untuk tilt/parallax halus, arahkan kursor ke frame aktif untuk efek hover, atau gunakan tombol ↑/↓, drag mouse, dan baris daftar **Index**. Klik frame aktif atau tombol **Lihat Detail** untuk membuka `anime.html?id=...`. Di layar kecil (≤ 900px) reel berputar otomatis. Di bawahnya ada bagian **Trending**, lalu **Katalog Anime** dengan pencarian judul, filter genre, filter status, sorting, dan pagination (serta **Library FlipPlay** dari database).
2. **Tema terang/gelap** — toggle `Lights off / Lights on` di header mengubah tema seluruh halaman dengan transisi lingkaran (View Transitions bila didukung browser) dan tersimpan di `localStorage` (`flipplay-theme`).
3. **Library FlipPlay** — bagian `#library` menampilkan media internal dari `GET /api/media` (hasil sinkronisasi anime, bisa dicari dan dipaginasi). Media di sini yang dipakai untuk koleksi dan Creator Studio.
4. **Registrasi** — buka halaman Register, isi nama, email, password, dan konfirmasi password. Akun baru otomatis memiliki role `user`.
5. **Login** — buka halaman Login, masuk dengan akun demo atau akun baru. Token dan role disimpan di `localStorage`.
6. **Hak akses** — menu Creator Studio hanya tampil untuk role `creator`. Membuka `creator.html` tanpa login atau dengan role `user` akan diarahkan ke halaman login.
7. **Creator Studio** — login sebagai `creator@flipplay.test`:
   - Tambah konten dengan judul, tipe, genre, tahun, deskripsi, dan thumbnail.
   - Edit konten (thumbnail baru opsional).
   - Hapus konten beserta thumbnail.
   - Daftar konten dipaginasi (10 per halaman) dan otomatis membuka halaman terakhir setelah menambah konten.
   - Error validasi ditampilkan di field terkait.
8. **Koleksi pengguna** — di Library FlipPlay tekan **＋ Koleksi** pada media (login diperlukan), lalu buka **Koleksi Saya** (`collection.html`) dari menu untuk melihat dan menghapusnya. API yang dipakai tetap `POST/GET/DELETE /api/users/{id}/collection`; hanya pemilik koleksi atau creator yang berhak.
9. **Logout** — tombol Logout memanggil `POST /api/auth/logout`, menghapus token di browser, dan token lama tidak dapat dipakai lagi (401).
10. **Akses API dengan token** — request protected memakai header `Authorization: Bearer <JWT>`.
11. **Tautan berbagi (UAP)** — login, buka menu → **Tautan Saya** (`links.html`), pilih media, klik **Buat Tautan**. Salin/klik **Buka** untuk melihat `share.html?token=...` (bisa dibuka tanpa login). Klik **Cabut** untuk menonaktifkan tautan. Tautan kedaluwarsa (24 jam) tetap tampil di daftar dengan status **Kedaluwarsa** sampai dicabut.

## Ringkasan Endpoint API

Dokumentasi lengkap ada di [`API.md`](API.md).

| Method | Endpoint | Auth | Role | Deskripsi |
|---|---|---|---|---|
| POST | `/api/auth/register` | Tidak | Publik | Registrasi akun (role `user`) |
| POST | `/api/auth/login` | Tidak | Publik | Login dan memperoleh JWT |
| GET | `/api/auth/me` | Bearer | user, creator | Profil pengguna aktif |
| POST | `/api/auth/logout` | Bearer | user, creator | Logout dan blacklist token |
| GET | `/api/media` | Tidak | Publik | Daftar katalog media |
| GET | `/api/media/{media}` | Tidak | Publik | Detail media |
| GET | `/api/creator/media` | Bearer | creator | Daftar konten Creator Studio |
| POST | `/api/creator/media` | Bearer | creator | Tambah konten + upload thumbnail |
| GET | `/api/creator/media/{media}` | Bearer | creator | Detail konten |
| PUT/PATCH | `/api/creator/media/{media}` | Bearer | creator | Ubah konten |
| DELETE | `/api/creator/media/{media}` | Bearer | creator | Hapus konten + thumbnail |
| GET | `/api/users` | Bearer | creator | Daftar pengguna |
| GET | `/api/users/{user}` | Bearer | Pemilik/creator | Detail pengguna |
| GET | `/api/users/{user}/collection` | Bearer | Pemilik/creator | Lihat koleksi |
| POST | `/api/users/{user}/collection` | Bearer | Pemilik/creator | Tambah media ke koleksi |
| DELETE | `/api/users/{user}/collection/{media}` | Bearer | Pemilik/creator | Hapus media dari koleksi |
| POST | `/api/links` | Bearer | user, creator | Buat tautan berbagi media |
| GET | `/api/links` | Bearer | user, creator | Daftar tautan milik sendiri (termasuk kedaluwarsa) |
| DELETE | `/api/links/{mediaLink}` | Bearer | Pemilik | Cabut tautan milik sendiri |
| GET | `/api/links/{token}` | Tidak | Publik | Buka tautan → data media (tanpa data pembuat) |

## Fitur UAP: Tautan Berbagi

Pengguna dapat membuat, melihat, membuka, dan mencabut tautan berbagi untuk media FlipPlay.

- **Buat tautan** (`POST /api/links`, body `{ media_id }`): backend membuat `token` acak 40 karakter dan `expires_at = sekarang + 24 jam`. Masa berlaku ditentukan backend, bukan frontend. Satu media boleh punya banyak tautan.
- **Lihat tautan** (`GET /api/links`): daftar tautan milik pengguna yang sedang login, termasuk judul media dan waktu kedaluwarsa. Tautan kedaluwarsa tetap tampil sampai dicabut.
- **Buka tautan** (`GET /api/links/{token}`): publik (tanpa login), mengembalikan **hanya data media** (judul, jenis, cover), tanpa nama/email/ID pembuat. Tautan kedaluwarsa → `410`, dicabut/tidak ditemukan → `404`.
- **Cabut tautan** (`DELETE /api/links/{mediaLink}`): hanya pemilik; setelah dicabut tautan tidak bisa dibuka lagi.
- Tabel baru: `media_links` (`id`, `user_id` FK, `media_id` FK, `token` unik, `expires_at`, timestamps). Untuk pengujian, `expires_at` boleh diubah langsung di database.
- Frontend: `links.html` (buat/lihat/cabut) + `share.html` (tampilan publik) + `js/links.js` + `js/share.js`.
- Postman: `postman/FlipPlay_UAP.postman_collection.json`.
- Test otomatis: `tests/Feature/MediaLinkApiTest.php`.

## Pengujian API dengan Postman

1. Import file `postman/FlipPlay_Modul5.postman_collection.json` ke Postman.
2. Pastikan collection variable `base_url` bernilai `http://127.0.0.1:8000`.
3. Jalankan request secara berurutan dari 01 sampai 25.
4. Pada request **13 - Creator membuat konten + thumbnail**, pilih file `demo-assets/thumbnail-flipplay.jpg` pada key `thumbnail` (Body → form-data → tipe File). Jangan menambah header `Content-Type` manual.
5. Skenario dan hasil yang diharapkan dijelaskan di `PANDUAN_DEMO_PRESENTASI.md`.

Catatan: request 23 logout membuat token user masuk blacklist; request 24 memakai token lama tersebut dan harus menghasilkan `401`.

### Koleksi UAP — Tautan Berbagi

Import `postman/FlipPlay_UAP.postman_collection.json` (collection variable `base_url = http://127.0.0.1:8000`), lalu jalankan berurutan:

- **01–02** login user & creator → 200 (mengisi `user_token`, `creator_token`).
- **03** buat tautan → 201 (token 40 karakter, `expires_at` ±24 jam).
- **04** daftar tautan → 200; **05** buka tautan publik tanpa login → 200 (hanya data media, tanpa data pembuat).
- **06** token asal → 404; **08** cabut → 200; **09** buka lagi → 404; **10** tanpa token → 401.
- **07** buka tautan kedaluwarsa → 410: isi collection variable `expired_token` dengan token yang `expires_at`-nya sudah diubah ke masa lalu di database (`UPDATE media_links SET expires_at = UTC_TIMESTAMP() - INTERVAL 1 HOUR WHERE token = '...'`).
- **11** cabut tautan milik user lain → 403: isi `other_link_id` dengan id tautan milik user yang aktif.

## Pengujian Otomatis (Opsional)

```bash
php artisan test --configuration=phpunit.mysql.xml
```

Konfigurasi test memakai database terpisah `demomodul5_test` (dibuat oleh `database/setup_laragon.sql`). Test menggunakan `RefreshDatabase`, jadi jangan arahkan ke database demo.

## Keamanan

- Kredensial database, `APP_KEY`, dan `JWT_SECRET` hanya disimpan di `.env`.
- `.env` tidak di-commit ke repository; `.env.example` hanya berisi placeholder tanpa secret.
- `JWT_BLACKLIST_ENABLED=true` agar token yang sudah logout tidak dapat dipakai lagi.
- Akun demo pada seeder hanya untuk keperluan demonstrasi.
- Jangan membagikan isi `.env`, `APP_KEY`, atau `JWT_SECRET`.

## Catatan Pasca-UAP (Belum Selesai / Pengembangan Berikutnya)

- Tautan kedaluwarsa tidak dihapus otomatis; tetap tampil di daftar sampai dicabut pengguna (atau dihapus manual dari database). Belum ada scheduled task pembersihan.
- Belum ada fitur mengubah masa berlaku dari UI; untuk pengujian `expires_at` diubah langsung di database sesuai ketentuan.
- Belum ada pembatasan jumlah tautan per pengguna atau rate limit pembuatan tautan.
- Halaman `share.html` belum menyertakan Open Graph / preview SEO.

## Dokumentasi Tambahan

- [`API.md`](API.md) — detail endpoint, upload thumbnail, dan daftar status error.
- [`ANIME_API.md`](ANIME_API.md) — integrasi AniList GraphQL API, query, caching, batas permintaan, dan perintah `anime:sync`.
- [`PANDUAN_DEMO_PRESENTASI.md`](PANDUAN_DEMO_PRESENTASI.md) — skenario demo dan pengujian Postman.
