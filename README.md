# FlipPlay

FlipPlay adalah platform katalog dan pengelolaan konten (film, series, game, music) berbasis **REST API Laravel 12** dengan **frontend JavaScript**. Pengguna dapat melihat katalog publik, mendaftar, login, dan mengelola koleksi media. Pengguna dengan role **creator** dapat mengelola konten melalui **Creator Studio**, termasuk mengunggah thumbnail.

## Teknologi

- **Backend:** Laravel 12, PHP >= 8.2, MySQL
- **Autentikasi:** JWT (`php-open-source-saver/jwt-auth`), guard `api`
- **Frontend:** HTML, CSS, JavaScript murni (`fetch`), disajikan dengan Live Server
- **Pengujian:** Postman Collection dan PHPUnit feature test

## Fitur yang Telah Diimplementasikan

1. **Katalog media publik** — daftar dan detail media dapat diakses tanpa login (`GET /api/media`, `GET /api/media/{media}`).
2. **Autentikasi JWT** — register, login, profil aktif (`me`), dan logout. Logout memasukkan token ke blacklist sehingga token lama tidak dapat dipakai lagi.
3. **Role-Based Access Control (RBAC)** — role `user` (default) dan `creator`. Role tidak dapat dikirim saat register dan akun creator dibuat melalui seeder.
4. **Creator Studio** — CRUD konten media khusus role `creator` (`/api/creator/media`).
5. **Upload thumbnail** — validasi gambar (JPG/JPEG/PNG/WEBP, maksimal 10 MB), disimpan di disk `public`, dan URL publik dikembalikan pada `thumbnail_url`.
6. **Koleksi pengguna** — pengguna dapat menambah, melihat, dan menghapus media dari koleksinya melalui API (`/api/users/{user}/collection`).
7. **Frontend** — halaman Beranda, Register, Login, dan Creator Studio. Token dan role disimpan di `localStorage`; halaman creator dilindungi; error validasi ditampilkan per field.
8. **Postman Collection** — koleksi pengujian alur sukses dan gagal untuk seluruh endpoint.
9. **Feature test** — test otomatis untuk autentikasi, RBAC, CRUD Creator Studio, upload, dan koleksi.

## Struktur Proyek

```text
flipplay-api/
├── app/
│   ├── Http/Controllers/Api/   # Auth, Media, User, Collection
│   ├── Http/Middleware/        # CheckRole
│   ├── Http/Requests/          # Register, Login, SaveMedia, AddMediaToCollection
│   ├── Http/Resources/         # UserResource, MediaResource
│   └── Models/                 # User, Media
├── config/                     # auth.php (guard api jwt), cors.php, jwt.php
├── database/
│   ├── migrations/             # tabel users, media, media_user, dll.
│   ├── seeders/                # DatabaseSeeder, CreatorSeeder
│   └── setup_laragon.sql       # membuat database + database test
├── frontend/                   # index.html, login.html, register.html, creator.html
│   ├── config.js               # API_BASE_URL
│   ├── css/style.css
│   └── js/                     # api.js, auth.js, common.js, creator.js, home.js
├── postman/
│   ├── FlipPlay_Modul4.postman_collection.json
│   └── FlipPlay_Modul5.postman_collection.json
├── routes/api.php
├── tests/Feature/FlipPlayApiTest.php
├── API.md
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
git clone https://github.com/ilhamantonikawijaya1gmailcom-spec/flipplay.git flipplay-api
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

## Cara Penggunaan Fitur

1. **Melihat katalog** — buka halaman Beranda. Katalog diambil dari `GET /api/media` dan ditampilkan beserta status loading.
2. **Registrasi** — buka halaman Register, isi nama, email, password, dan konfirmasi password. Akun baru otomatis memiliki role `user`.
3. **Login** — buka halaman Login, masuk dengan akun demo atau akun baru. Token dan role disimpan di `localStorage`.
4. **Hak akses** — menu Creator Studio hanya tampil untuk role `creator`. Membuka `creator.html` tanpa login atau dengan role `user` akan diarahkan ke halaman login.
5. **Creator Studio** — login sebagai `creator@flipplay.test`:
   - Tambah konten dengan judul, tipe, genre, tahun, deskripsi, dan thumbnail.
   - Edit konten (thumbnail baru opsional).
   - Hapus konten beserta thumbnail.
   - Error validasi ditampilkan di field terkait.
6. **Koleksi pengguna** — melalui API/Postman: tambah media ke koleksi (`POST /api/users/{id}/collection`), lihat koleksi (`GET /api/users/{id}/collection`), dan hapus dari koleksi (`DELETE /api/users/{id}/collection/{media}`). Hanya pemilik koleksi atau creator yang berhak.
7. **Logout** — tombol Logout memanggil `POST /api/auth/logout`, menghapus token di browser, dan token lama tidak dapat dipakai lagi (401).
8. **Akses API dengan token** — request protected memakai header `Authorization: Bearer <JWT>`.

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

## Pengujian API dengan Postman

1. Import file `postman/FlipPlay_Modul5.postman_collection.json` ke Postman.
2. Pastikan collection variable `base_url` bernilai `http://127.0.0.1:8000`.
3. Jalankan request secara berurutan dari 01 sampai 25.
4. Pada request **13 - Creator membuat konten + thumbnail**, pilih file `demo-assets/thumbnail-flipplay.jpg` pada key `thumbnail` (Body → form-data → tipe File). Jangan menambah header `Content-Type` manual.
5. Skenario dan hasil yang diharapkan dijelaskan di `PANDUAN_DEMO_PRESENTASI.md`.

Catatan: request 23 logout membuat token user masuk blacklist; request 24 memakai token lama tersebut dan harus menghasilkan `401`.

## Pengujian Otomatis (Opsional)

```bash
php artisan test --filter=FlipPlayApiTest --configuration=phpunit.mysql.xml
```

Konfigurasi test memakai database terpisah `demomodul5_test` (dibuat oleh `database/setup_laragon.sql`). Test menggunakan `RefreshDatabase`, jadi jangan arahkan ke database demo.

## Keamanan

- Kredensial database, `APP_KEY`, dan `JWT_SECRET` hanya disimpan di `.env`.
- `.env` tidak di-commit ke repository; `.env.example` hanya berisi placeholder tanpa secret.
- `JWT_BLACKLIST_ENABLED=true` agar token yang sudah logout tidak dapat dipakai lagi.
- Akun demo pada seeder hanya untuk keperluan demonstrasi.
- Jangan membagikan isi `.env`, `APP_KEY`, atau `JWT_SECRET`.

## Dokumentasi Tambahan

- [`API.md`](API.md) — detail endpoint, upload thumbnail, dan daftar status error.
- [`PANDUAN_DEMO_PRESENTASI.md`](PANDUAN_DEMO_PRESENTASI.md) — skenario demo dan pengujian Postman.
