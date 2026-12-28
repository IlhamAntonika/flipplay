# Panduan Demo Presentasi — FlipPlay Modul 5

Dokumen ini adalah naskah demo untuk ditunjukkan ke asisten laboratorium.
Project yang dipakai: `C:\laragon\www\flipplay-api` (hasil merge `source/` Demo Modul 5).
Postman collection sudah diimpor ke aplikasi Postman dengan nama
**FlipPlay Modul 5 - JWT, RBAC, Creator Studio & Upload**.

---

## 0. Status persiapan saat ini

| Komponen | Status |
|---|---|
| MySQL Laragon | berjalan di port 3306 |
| Laravel API | berjalan di `http://127.0.0.1:8000` |
| Database | `demomodul5`, sudah dimigrasi + di-seed |
| JWT | `php-open-source-saver/jwt-auth`, guard `api` |
| Storage | `public/storage` sudah terhubung ke `storage/app/public` |
| Postman | collection sudah diimpor |
| File contoh upload | `demo-assets/thumbnail-flipplay.jpg` |
| Test otomatis | 8 test lulus, 34 assertion |

### Konfigurasi database Laragon

| Item | Nilai |
|---|---|
| MySQL | Laragon 8.0.30, port `3306` |
| Data directory | `C:\laragon\data\mysql-8` |
| Database aplikasi | `demomodul5` |
| User aplikasi | `root` |
| Password | (kosong, default Laragon) |
| Database test | `demomodul5_test` |

File `database/setup_laragon.sql` membuat database aplikasi dan database test.
User `root` Laragon sudah memiliki akses penuh, jadi tidak ada user/grant
tambahan. Jalankan sebagai root jika database perlu dibuat ulang:

```powershell
Get-Content database\setup_laragon.sql -Raw |
  & "C:\laragon\bin\mysql\mysql-8.0.30-winx64\bin\mysql.exe" -u root
```

`.env` yang dipakai:

```dotenv
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=demomodul5
DB_USERNAME=root
DB_PASSWORD=
```

Akun demo:

| Role | Email | Password |
|---|---|---|
| user | `alif@example.test` | `demo12345` |
| creator | `creator@flipplay.test` | `creator12345` |

---

## 1. Checklist 5 menit sebelum demo

1. Pastikan Laragon/MySQL hidup.
2. Pastikan server API hidup. Jika belum, buka terminal di project lalu jalankan:

   ```bash
   php artisan serve --host=127.0.0.1 --port=8000
   ```

3. Buka VS Code di `C:\laragon\www\flipplay-api`.
4. Buka Postman, pastikan collection **FlipPlay Modul 5** terlihat di sidebar.
5. Siapkan file gambar `demo-assets\thumbnail-flipplay.jpg` (untuk request upload).
6. Tutup tab Postman lain yang tidak perlu agar layar bersih.

Jika ingin mengulang demo dari keadaan bersih:

```bash
php artisan migrate:fresh --seed
Remove-Item "storage\app\public\media\thumbnails\*" -Force -ErrorAction SilentlyContinue
```

> `migrate:fresh` menghapus seluruh data. Jangan jalankan jika ada data Modul 4
> yang ingin dipertahankan.

Catatan katalog anime: `migrate:fresh --seed` menjalankan
`DatabaseSeeder` → `AnimeMediaSeeder` → `php artisan anime:sync`, yang
mengunduh 12 anime terpopuler dari AniList ke tabel `media` beserta posternya
(`storage\app\public\media\anime`). Proses ini membutuhkan internet; jika
offline, seeding tetap selesai tetapi tabel `media` kosong — jalankan ulang
`php artisan anime:sync` saat online. Sinkronisasi bersifat idempoten dan
tidak membuat duplikat judul.

Poster anime hasil sinkronisasi **tidak** ikut terhapus oleh
`Remove-Item ...\media\thumbnails\*` (folder berbeda). Katalog anime di Beranda
(hero reel, Trending, Katalog Anime) selalu live dari AniList, sedangkan
Library FlipPlay, Koleksi Saya, dan Creator Studio memakai database.

### Menyalakan ulang setelah laptop shutdown

1. Buka **Laragon**, klik **Start All**, tunggu MySQL hijau (port `3306`).
2. Buka **VS Code** di `C:\laragon\www\flipplay-api`, buka terminal, jalankan:

   ```bash
   php artisan config:clear
   php artisan serve --host=127.0.0.1 --port=8000
   ```

3. Buka **Postman** dan jalankan collection seperti biasa.

`migrate` tidak perlu diulang karena data tersimpan di database MySQL
`demomodul5`. Jalankan `php artisan migrate --seed` hanya jika database baru
atau kosong.

Alternatif satu perintah: dari root project jalankan `.\start.ps1`. Script itu
menyalakan MySQL Laragon (kalau belum jalan) lalu menjalankan server.

### Catatan URL kosong di Postman

File collection lama hanya menyimpan `url.raw` tanpa `host` dan `path`. Postman
12 tidak mengisi kolom URL dari `raw` saja, sehingga URL terlihat kosong.
Perbaikannya: semua 25 request sudah diberi `host` + `path`, lalu collection
diimpor ulang lewat **File → Import** (bukan paste raw text) dan dipilih
**Replace**. Versi lama disimpan sebagai
`postman/FlipPlay_Modul5.postman_collection.raw-backup.json`.

---

## 2. Naskah demo 10–12 menit

### 0:00 — Pembuka (30 detik)

> "Ini adalah lanjutan API FlipPlay dari Modul 4. Pada Modul 5 saya menambahkan
> tiga hal: autentikasi JWT, otorisasi berbasis role, dan Creator Studio dengan
> upload thumbnail. Semua diuji lewat Postman."

Tunjukkan struktur project di VS Code, lalu buka `routes/api.php`.

---

### 1:00 — Autentikasi JWT (10%)

**Yang ditunjukkan:** `app/Http/Controllers/Api/AuthController.php`,
`app/Models/User.php`, `config/auth.php`.

Kalimat kunci:

> "Model User mengimplementasikan `JWTSubject`. Guard `api` memakai driver `jwt`,
> sedangkan guard `web` tetap session. Login memakai `auth('api')->attempt()`
> dan mengembalikan token. Logout memanggil `auth('api')->logout()` sehingga
> token masuk blacklist."

Aksi di Postman:

| No. | Request | Hasil yang ditunjuk |
|---:|---|---|
| 01 | Register user baru | `201`, `role` = `user` |
| 02 | Register dengan field `role` | `422 The role field is prohibited` |
| 03 | Login user seeded | `200`, ada `token` |
| 06 | GET `me` dengan token user | `200`, data user aktif |
| 07 | GET `me` tanpa token | `401 Unauthenticated` |
| 23 | Logout user | `200` |
| 24 | GET `me` memakai token lama | `401` |

Poin yang diucapkan saat request 24:

> "Token yang sudah logout tidak bisa dipakai lagi karena blacklist JWT aktif
> melalui `JWT_BLACKLIST_ENABLED=true`."

---

### 3:30 — Middleware dan proteksi route (10%)

**Yang ditunjukkan:** `routes/api.php` baris public group dan
`Route::middleware('auth:api')->group(...)`.

Kalimat kunci:

> "Route publik dan protected dipisahkan dengan route group. Registrasi, login,
> dan katalog media publik. Profil, koleksi, dan Creator Studio berada di dalam
> group `auth:api`. Request tanpa token ditolak sebelum masuk controller."

Aksi di Postman:

| No. | Request | Hasil |
|---:|---|---|
| 08 | GET katalog media | `200` tanpa token |
| 09 | GET detail media | `200` tanpa token |
| 10 | GET Creator Studio tanpa token | `401` |
| 07 | GET `me` tanpa token | `401` |

Tunjukkan juga terminal (opsional):

```bash
php artisan route:list --path=api
```

> "Route Creator Studio terlihat memakai middleware `auth:api` dan `role:creator`."

---

### 5:00 — Otorisasi berbasis role / RBAC (10%)

**Yang ditunjukkan:** `app/Http/Middleware/CheckRole.php`,
`database/migrations/2026_12_06_000001_add_role_to_users_table.php`,
`database/seeders/CreatorSeeder.php`.

Kalimat kunci:

> "Role default adalah `user` dan diberikan oleh migration. Field `role` tidak
> ada di `$fillable` dan ditolak saat register. Akun `creator` hanya dibuat
> lewat seeder. Middleware `CheckRole` membaca role dari database. Urutannya
> harus `auth:api` dulu, baru `role:creator`, karena role baru bisa diperiksa
> setelah user dikenali."

Aksi di Postman:

| No. | Request | Hasil |
|---:|---|---|
| 11 | Creator Studio dengan token **user** | `403 Forbidden` |
| 12 | Creator Studio dengan token **creator** | `200` |
| 20 | GET `/api/users` dengan token user | `403` |
| 21 | GET `/api/users` dengan token creator | `200` |

Poin yang diucapkan:

> "`401` berarti belum terautentikasi. `403` berarti sudah login tetapi role-nya
> tidak berhak. Ini dua lapisan keamanan yang berbeda."

---

### 7:00 — Creator Studio CRUD (10%)

**Yang ditunjukkan:** `routes/api.php` bagian `creator/media` dan
`app/Http/Controllers/Api/MediaController.php`.

Aksi di Postman (pakai token creator):

| No. | Request | Hasil |
|---:|---|---|
| 13 | POST `/api/creator/media` + thumbnail | `201`, `thumbnail_path` dan `thumbnail_url` |
| 14 | GET detail konten | `200` |
| 15 | PATCH konten | `200`, data berubah |
| 22 | DELETE konten | `200` |

Saat request 13:

1. Buka tab **Body → form-data**.
2. Pastikan `title`, `type`, `genre`, `release_year`, `description` bertipe **Text**.
3. Pada key `thumbnail`, ubah tipe menjadi **File**, lalu pilih
   `demo-assets\thumbnail-flipplay.jpg`.
4. Jangan menambahkan header `Content-Type` manual.
5. Klik Send.

> "CRUD konten memakai model `Media` yang sudah ada dari Modul 4. Operasi tulis
> dipindahkan ke `/api/creator/media` agar hanya creator yang bisa mengakses."

---

### 9:30 — File upload (5%)

**Yang ditunjukkan:** `app/Http/Requests/SaveMediaRequest.php` dan
`app/Http/Resources/MediaResource.php`.

Kalimat kunci:

> "Validasi thumbnail: `image`, `mimes:jpg,jpeg,png,webp`, `max:10240` atau
> 10 MB. File disimpan di disk `public` pada
> `storage/app/public/media/thumbnails`. Database hanya menyimpan path relatif.
> Resource mengembalikan `thumbnail_url` yang bisa dibuka di browser."

Aksi:

1. Dari respons request 13, klik `thumbnail_url` (atau copy ke browser).
2. Tunjukkan gambar terbuka.
3. Buka Explorer `storage\app\public\media\thumbnails` dan tunjukkan file fisiknya.
4. Untuk uji gagal, kirim file non-gambar pada key `thumbnail` → `422`
   (`Thumbnail harus berupa file gambar`).

Poin tambahan:

> "`storage:link` membuat symlink `public/storage` ke `storage/app/public`,
> sehingga URL `/storage/...` bisa diakses browser."

---

### 11:00 — Pengujian Postman (5%)

Tunjukkan sidebar collection berisi 25 request, lalu buka tab **Test Results**
pada beberapa request. Sebutkan bahwa collection mencakup skenario sukses dan
gagal:

- sukses: register, login, CRUD, upload, koleksi, logout;
- gagal: role dikirim saat register (422), password salah (401), tanpa token
  (401), role user ke Creator Studio (403), duplikat koleksi (409), upload
  non-gambar (422), token setelah logout (401).

Opsional, jalankan seluruh collection dengan **Run** (Collection Runner).
Catatan: request 13 membutuhkan file yang dipilih manual. Jika dijalankan lewat
Runner, pilih file pada request tersebut terlebih dahulu atau lewati test
thumbnail.

---

## 3. Urutan request Postman yang disarankan

Jalankan berurutan agar variable otomatis terisi:

```text
03 login user          -> mengisi user_token dan user_id
06 me                  -> bukti token valid
07 me tanpa token      -> 401
08 katalog media       -> mengisi existing_media_id
09 detail media        -> 200
04 login creator       -> mengisi creator_token
10 creator tanpa token -> 401
11 creator + token user-> 403
12 creator + token creator -> 200
13 create + thumbnail  -> mengisi media_id dan thumbnail_url
14 detail konten       -> 200
15 patch konten        -> 200
16 koleksi user        -> 200
17 tambah ke koleksi   -> 201
18 duplikat koleksi    -> 409
19 hapus dari koleksi  -> 200
20 users + token user  -> 403
21 users + token creator -> 200
22 hapus konten        -> 200
23 logout user         -> 200
24 token lama          -> 401
25 logout creator      -> 200
```

Catatan: request 01 dan 02 boleh dijalankan lebih dulu untuk membuktikan role
default dan penolakan field `role`.

---

## 4. Peta rubrik penilaian Modul 5

| Aspek | Bobot | Bukti yang ditunjukkan |
|---|---:|---|
| Codelab 1–4 | 20% | Kode JWT, route group, RBAC, upload; `route:list`; test |
| **Demo** | **50%** | |
| — Autentikasi JWT | 10 | register, login, me, logout, token setelah logout |
| — Middleware & proteksi route | 10 | public vs protected, 401 tanpa token |
| — Otorisasi role (RBAC) | 10 | user vs creator, 403, seeder creator |
| — Creator Studio | 10 | CRUD `/api/creator/media` khusus creator |
| — File upload | 5 | validasi, disk public, URL publik |
| — Pengujian Postman | 5 | 25 request sukses + gagal |
| **Pemahaman** | **30%** | jawaban pertanyaan asisten |

---

## 5. Bank pertanyaan asisten + jawaban singkat

**1. Apa itu JWT dan apa saja tiga bagiannya?**
JSON Web Token: `header.payload.signature`, dipisahkan titik. Header berisi
algoritma, payload berisi klaim, signature memastikan token tidak diubah.

**2. Kenapa JWT cocok untuk REST API?**
Autentikasi stateless. Server tidak perlu menyimpan session; token dikirim
client lewat header `Authorization: Bearer <token>`.

**3. Apa beda guard `web` dan `api`?**
`web` memakai driver `session` (cookie), `api` memakai driver `jwt` (token).

**4. Bagaimana logout membuat token tidak valid?**
`auth('api')->logout()` memasukkan token ke blacklist. Dengan
`JWT_BLACKLIST_ENABLED=true`, token itu ditolak pada request berikutnya.

**5. Apa yang diperiksa middleware `auth:api`?**
Signature valid, token belum kedaluwarsa, dan token tidak ada di blacklist.
Jika gagal → `401 Unauthorized`.

**6. Kenapa middleware role harus setelah `auth:api`?**
`CheckRole` memanggil `auth('api')->user()`. Jika role dijalankan lebih dulu,
user belum dikenali sehingga tidak ada role yang bisa diperiksa.

**7. Apa beda 401 dan 403?**
`401` = identitas belum terautentikasi (tidak ada/tidak valid token).
`403` = sudah terautentikasi tetapi role tidak berhak.

**8. Kenapa role tidak boleh ditentukan dari request register?**
Mencegah privilege escalation. `role` tidak ada di `$fillable`, migration
memberi default `user`, dan `RegisterRequest` memakai aturan `prohibited`.

**9. Bagaimana akun creator dibuat?**
Lewat `CreatorSeeder` menggunakan `forceFill(['role' => 'creator'])`, lalu
dijalankan oleh `DatabaseSeeder`.

**10. Di mana role disimpan dan diperiksa?**
Kolom `users.role`. Diperiksa middleware `CheckRole` dari database.

**11. Apa fungsi route group?**
Mengelompokkan route agar berbagi prefix dan middleware. Di project ini
memisahkan public dan protected secara jelas.

**12. Bagaimana validasi file upload?**
`image`, `mimes:jpg,jpeg,png,webp`, `max:10240` (10 MB), dan `nullable`.

**13. Kenapa database menyimpan path, bukan isi file?**
Lebih efisien. File disimpan di storage, database hanya menyimpan
`thumbnail_path`.

**14. Apa fungsi `php artisan storage:link`?**
Membuat symlink `public/storage` → `storage/app/public` agar file bisa diakses
lewat URL `/storage/...`.

**15. Kenapa memakai disk `public`?**
Thumbnail memang harus bisa diakses browser. File sensitif tidak boleh
ditempatkan di disk public.

**16. Apa yang terjadi pada thumbnail lama saat update?**
File lama dihapus dari disk setelah thumbnail baru tersimpan.

**17. Kenapa upload saat PATCH memakai POST + `_method=PATCH`?**
PHP tidak mem-parsing multipart untuk method PATCH secara langsung. Method
spoofing membuat upload tetap terbaca.

**18. Bagaimana membuktikan token benar-benar tidak bisa dipakai setelah logout?**
Request 23 logout, lalu request 24 memakai token lama → `401`.

**19. Apa perbedaan `store()` dan `update()` pada thumbnail?**
`store()` menyimpan file baru. `update()` menyimpan file baru lalu menghapus
file lama jika ada.

**20. Mengapa katalog media tetap publik?**
Katalog hanya membaca data dan memang boleh dilihat siapa saja. Operasi tulis
dipindahkan ke Creator Studio yang dilindungi.

---

## 6. Troubleshooting saat demo

| Gejala | Penyebab | Solusi |
|---|---|---|
| Semua request `401` | token kosong/kedaluwarsa | jalankan ulang login 03/04 |
| Creator Studio `403` padahal creator | memakai `user_token` | pastikan Bearer memakai `creator_token` |
| `500` saat login | `JWT_SECRET` kosong | `php artisan jwt:secret` |
| Upload `422` | tipe/ukuran salah | pakai JPG/PNG/WEBP ≤ 10 MB, key `thumbnail` tipe File |
| `thumbnail_url` 404 | symlink belum ada | `php artisan storage:link` |
| `422` judul sudah terdaftar | judul duplikat | ubah judul; request 13 otomatis memakai timestamp |
| Postman tidak menemukan collection | belum diimpor | Import file `postman/FlipPlay_Modul5.postman_collection.json` |
| MySQL mati | Laragon berhenti | start MySQL di Laragon |

---

## 7. Pengujian otomatis (bukti tambahan untuk codelab)

Test feature sudah tersedia di `tests/Feature/FlipPlayApiTest.php` dan lulus
8 test dengan 34 assertion:

```bash
php artisan test --filter=FlipPlayApiTest --configuration=phpunit.mysql.xml
```

Hasil: `8 passed (34 assertions)`.

Catatan: mesin ini belum mengaktifkan ekstensi `pdo_sqlite`, sehingga test
memakai database MySQL terpisah `demomodul5_test` melalui
`phpunit.mysql.xml`. Buat database itu sekali dengan:

```bash
mysql -u root -e "CREATE DATABASE IF NOT EXISTS demomodul5_test"
```

Test memakai `RefreshDatabase`, jadi jangan arahkan ke database demo
`demomodul5`.

---

## 8. Kalimat penutup demo

> "Jadi alurnya: client login dan mendapat JWT. Setiap request protected
> membawa Bearer token. `auth:api` memverifikasi identitas, lalu `role:creator`
> memverifikasi hak akses. Creator dapat mengelola konten lewat Creator Studio,
> termasuk mengunggah thumbnail yang divalidasi dan disimpan di disk public.
> Seluruh skenario sukses dan gagal sudah diuji di Postman."
