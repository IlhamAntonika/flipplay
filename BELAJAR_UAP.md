# Belajar Ulang FlipPlay untuk UAP

Panduan belajar cepat seluruh project (backend Laravel, database, JWT/RBAC, upload file, frontend JS, katalog Anime AniList, Postman) + bank pertanyaan yang biasa ditanyakan asisten saat demo.

Cara pakai: baca bab 1–3 dulu untuk alur besar, lalu bab 4–9 sambil membuka file yang disebut. Bab 10–13 untuk latihan menjelaskan dan simulasi UAP.

---

## 1. Gambaran Besar

FlipPlay terdiri dari **tiga bagian**:

| Bagian | Teknologi | Lokasi |
|---|---|---|
| Backend REST API | Laravel 12 + MySQL `demomodul5` + JWT (`php-open-source-saver/jwt-auth`) | `app/`, `routes/api.php`, `database/` |
| Frontend | HTML + CSS + JavaScript murni (`fetch`), disajikan Live Server | `frontend/` |
| Katalog Anime eksternal | AniList GraphQL API (`https://graphql.anilist.co`) | `frontend/js/animeService.js` |

Katalog di website ada **dua sumber yang berbeda**:

1. **Anime live (AniList)** — hero reel, bagian Trending, Katalog Anime (search/filter/sorting/pagination), halaman detail `anime.html`. Tidak disimpan di MySQL.
2. **Media internal (MySQL)** — bagian **Library FlipPlay**, **Koleksi Saya**, **Creator Studio**. Datanya hasil `php artisan anime:sync` (12 anime terpopuler AniList) atau dibuat creator lewat Creator Studio.

Kenapa dipisah? AniList punya ribuan anime dan tidak boleh diubah; database dipakai untuk fitur yang butuh tulis (koleksi, CRUD creator, upload thumbnail). `anime:sync` menjembatani: menyalin anime populer ke tabel `media` agar isi HeidiSQL sinkron dengan katalog di website.

### Alur satu request dari browser ke database

```
Klik/aksi di frontend
  → apiFetch(endpoint, options)            (frontend/js/api.js)
      - ambil token dari localStorage
      - header Authorization: Bearer <token>
      - Content-Type JSON (kecuali FormData)
  → fetch(API_BASE_URL + endpoint)          (API_BASE_URL di frontend/config.js)
  → Laravel: routing (routes/api.php)
  → middleware (auth:api → role:creator) jika protected
  → FormRequest (validasi → 422 kalau gagal)
  → Controller (logika)
  → Model / Eloquent / Query Builder → MySQL
  → API Resource (format JSON konsisten)
  ← JSON + status code (200/201/401/403/404/409/422)
  ← apiFetch cek response.ok, 401 → handleExpiredSession()
  ← JS render DOM (textContent, bukan innerHTML)
```

---

## 2. Peta File Backend

| File | Isi |
|---|---|
| `routes/api.php` | Semua route `/api`. Grup public (auth register/login, media index/show) dan grup `auth:api` (me, logout, users, collection, creator). |
| `bootstrap/app.php` | Alias middleware `'role' => CheckRole::class`; error API selalu JSON. |
| `app/Http/Controllers/Api/AuthController.php` | `register`, `login`, `me`, `logout`. |
| `app/Http/Controllers/Api/MediaController.php` | `index` (search + pagination), `show`, `store`, `update`, `destroy` + thumbnail. |
| `app/Http/Controllers/Api/CollectionController.php` | `index`, `store` (attach), `destroy` (detach). |
| `app/Http/Controllers/Api/UserController.php` | `index` (creator saja), `show` (diri sendiri atau creator). |
| `app/Http/Middleware/CheckRole.php` | Cek role user dari JWT; 401 kalau belum login, 403 kalau role salah. |
| `app/Http/Requests/RegisterRequest.php` | Validasi register; `'role' => ['prohibited']`. |
| `app/Http/Requests/LoginRequest.php` | Validasi email & password. |
| `app/Http/Requests/SaveMediaRequest.php` | Validasi tambah/edit media; unique title + aturan thumbnail. |
| `app/Http/Requests/AddMediaToCollectionRequest.php` | `media_id` wajib & harus ada di tabel `media`. |
| `app/Http/Resources/MediaResource.php` | Bentuk JSON media + `thumbnail_url` + `users` (`whenLoaded`) + `collections_count` (`whenCounted`). |
| `app/Http/Resources/UserResource.php` | Bentuk JSON user + `media` (`whenLoaded`). |
| `app/Models/User.php`, `app/Models/Media.php` | Relasi `belongsToMany` lewat `media_user`. |
| `app/Console/Commands/SyncAnimeMedia.php` | `php artisan anime:sync` → impor anime AniList ke `media`. |
| `database/seeders/` | `DatabaseSeeder` (2 user + creator + anime), `CreatorSeeder`, `AnimeMediaSeeder`. |
| `tests/Feature/FlipPlayApiTest.php` | 8 test PHPUnit (auth, RBAC, CRUD creator, upload, koleksi). |

### Daftar route (`php artisan route:list --path=api`)

| Method | Endpoint | Middleware | Fungsi |
|---|---|---|---|
| POST | `/api/auth/register` | publik | Daftar, role default `user` |
| POST | `/api/auth/login` | publik | Login → JWT |
| GET | `/api/media` | publik | Katalog + `?search=` + pagination 10 |
| GET | `/api/media/{media}` | publik | Detail media + user pemilik koleksi |
| GET | `/api/auth/me` | `auth:api` | Profil dari token |
| POST | `/api/auth/logout` | `auth:api` | Blacklist token |
| GET | `/api/users` | `auth:api` + `role:creator` | Daftar semua user |
| GET | `/api/users/{user}` | `auth:api` | Profil sendiri / creator boleh semua |
| GET/POST | `/api/users/{user}/collection` | `auth:api` | Lihat / tambah koleksi |
| DELETE | `/api/users/{user}/collection/{media}` | `auth:api` | Hapus dari koleksi |
| GET/POST | `/api/creator/media` | `auth:api` + `role:creator` | List / tambah konten (upload) |
| GET/PATCH/DELETE | `/api/creator/media/{media}` | `auth:api` + `role:creator` | Detail / ubah / hapus konten |

Catatan: route `creator/media` memakai `MediaController` yang sama dengan `media` publik, tetapi khusus method tulis; sedangkan `media` publik hanya `index` & `show` (`only(['index','show'])`).

---

## 3. Database

Database: `demomodul5` (test: `demomodul5_test`).

| Tabel | Kolom penting |
|---|---|
| `users` | `id`, `name`, `email` (unik), `password` (hashed), `role` default `'user'`, timestamps |
| `media` | `id`, `title` (unik, 150), `type` (30), `genre` (100), `release_year` (nullable), `description` (text), `thumbnail_path` (nullable), timestamps |
| `media_user` | `media_id` + `user_id` (primary key gabungan), FK `cascadeOnDelete`, timestamps |
| lain | `cache`, `jobs`, `sessions`, `migrations`, `password_reset_tokens`, `personal_access_tokens` |

Relasi:

```
User (1) ────< media_user >──── (N) Media
User::media()  belongsToMany(Media::class, 'media_user', 'user_id', 'media_id')->withTimestamps()
Media::users() belongsToMany(User::class, 'media_user', 'media_id', 'user_id')->withTimestamps()
```

Poin penting:
- Pivot tanpa `id`; primary key gabungan `(media_id, user_id)` mencegah duplikat di level database.
- `cascadeOnDelete()`: media dihapus → baris pivot ikut terhapus (disebut di `MediaController::destroy`).
- `role` **tidak** ada di `$fillable` User → tidak bisa di-mass-assign dari request.

Isi data demo:
- Users: `alif@example.test/demo12345` (user), `nisrina@example.test/demo12345` (user), `creator@flipplay.test/creator12345` (creator).
- Media: 12 anime hasil `anime:sync` (Attack on Titan, Demon Slayer, JUJUTSU KAISEN, Death Note, My Hero Academia, Hunter x Hunter, One-Punch Man, ONE PIECE, Tokyo Ghoul, Attack on Titan S2, Fullmetal Alchemist: Brotherhood, Naruto) + poster di `storage/app/public/media/anime/`.

---

## 4. Autentikasi JWT

Alur:
1. `POST /api/auth/login` → `LoginRequest` validasi → `auth('api')->attempt($credentials)`.
2. Kalau cocok, dapat token JWT. Response: `{ message, data: UserResource, token, token_type: "bearer", expires_in }`.
3. Frontend menyimpan `token`, `userRole`, `userName`, `userId` di `localStorage`.
4. Request protected mengirim header `Authorization: Bearer <token>`; guard `api` (driver `jwt`, provider `users` di `config/auth.php`) memvalidasi signature, expiry, blacklist.
5. `POST /api/auth/logout` → `auth('api')->logout()` → token masuk **blacklist** (`JWT_BLACKLIST_ENABLED=true` di `.env`), sehingga token lama dipakai lagi → 401.
6. Token kedaluwarsa/tidak valid → 401 → `apiFetch` memanggil `handleExpiredSession()`: hapus localStorage, simpan pesan di `sessionStorage.flashMessage`, redirect `login.html`; halaman login menampilkan pesan di `#form-error`.

Kenapa login di frontend memakai `fetch` manual, bukan `apiFetch`? Karena sebelum login belum ada token; `apiFetch` otomatis melampirkan token dari localStorage.

Register:
- `RegisterRequest`: `name` required, `email` unik, `password` min 8 + `confirmed`, `role` **prohibited** (kalau client mengirim role → 422).
- `AuthController::register` hanya mengambil `name, email, password`, lalu `$user->refresh()` agar nilai default `role` dari database terbawa ke response 201.
- Cast `'password' => 'hashed'` di model User → password otomatis di-hash (tidak perlu `Hash::make`).

---

## 5. Middleware & RBAC

- `routes/api.php`: grup `Route::middleware('auth:api')->group(...)` → semua di dalamnya wajib token valid.
- Di dalamnya, grup `Route::prefix('creator')->middleware('role:creator')` → hanya creator.
- Alias `role` didaftarkan di `bootstrap/app.php`: `'role' => CheckRole::class`.
- `CheckRole::handle($request, $next, ...$roles)`:
  - `auth('api')->user()` null → 401 `Unauthenticated.`
  - role tidak ada di daftar → 403 `Anda tidak memiliki hak akses untuk resource ini.`
- Urutan penting: **`auth:api` dulu, baru `role:creator`**; kalau dibalik `auth('api')->user()` kosong dan error.
- 401 = belum login / token tidak valid. 403 = sudah login tapi role tidak berhak.
- Frontend: menu Creator Studio (`#creator-menu`) disembunyikan jika bukan creator (`common.js`), dan `creator.html` punya route guard `requireCreator()` yang redirect ke `login.html` dengan pesan. Ini hanya UX; proteksi sebenarnya tetap di backend.

Koleksi juga punya otorisasi sendiri di controller (bukan middleware): `canManage($user)` → `auth('api')->user()->role === 'creator'` **atau** id user sama dengan pemilik koleksi; kalau tidak → 403.

---

## 6. CRUD Media & Upload File

`SaveMediaRequest`:
- `$partial = $this->isMethod('patch')`; saat PATCH field wajib memakai `sometimes` agar boleh tidak dikirim.
- `title`: required (store) / sometimes (patch), string, max 150, unik **kecuali dirinya sendiri** (`Rule::unique('media','title')->ignore($mediaId)` — penting saat update tidak dianggap duplikat).
- `type`: `film|series|game|music`; `genre` max 100; `release_year` 1888–2100; `description` max 5000.
- `thumbnail`: `sometimes|nullable|image|mimes:jpg,jpeg,png,webp|max:10240` (10 MB).
- `messages()` berbahasa Indonesia → muncul di `errors` 422.

`MediaController`:
- `index`: validasi query `search`; `when()` untuk `where('title','like','%search%')`; `withCount('users')` → `collections_count`; `orderBy('id')`; `paginate(10)`; `withQueryString()` agar parameter search ikut di link halaman; dibungkus `MediaResource::collection`.
- `show`: `new MediaResource($media->load('users'))`.
- `store`: ambil data tervalidasi, `unset($data['thumbnail'])`, simpan file `$thumbnail->store('media/thumbnails','public')` ke disk **public**, simpan path ke `thumbnail_path`, `Media::create`, response 201 + message.
- `update`: kalau ada thumbnail baru → simpan path baru, update, lalu hapus file lama dari disk `public` (`Storage::disk('public')->delete($oldThumbnailPath)`) supaya tidak jadi sampah.
- `destroy`: simpan path lama, hapus baris media (pivot ikut cascade), hapus file thumbnail, response 200.

`MediaResource`: `thumbnail_url` = `url(Storage::disk('public')->url($this->thumbnail_path))` → URL publik `http://127.0.0.1:8000/storage/...`; `users` hanya muncul jika relasi di-load (`whenLoaded`); `collections_count` hanya jika dihitung (`whenCounted`).

Alur upload di frontend (`creator.js`):
- Form memakai `enctype="multipart/form-data"`; ambil `new FormData(form)`.
- `apiFetch('/creator/media', { method:'POST', body: data })` — apiFetch **tidak** menambah `Content-Type` kalau body `FormData` (biar browser menulis boundary sendiri).
- Edit: karena PHP tidak mem-parse multipart untuk PATCH, kirim `POST` + `data.append('_method','PATCH')` → Laravel membacanya sebagai PATCH (method spoofing).
- Error 422 → `showValidationErrors(form, error.body.errors)` isi `<small data-error="field">`.
- Tombol submit di-disable selama request (`finally` mengembalikan).

Kenapa upload perlu `php artisan storage:link`? Karena file ada di `storage/app/public`, sedangkan web root di `public/`; symlink `public/storage` → `storage/app/public` membuat file bisa diakses lewat `/storage/...`. Disk `local` bersifat privat, jadi file publik wajib eksplisit `'public'`.

---

## 7. Koleksi (Custom Action Many-to-Many)

- `GET /api/users/{user}/collection` → `UserResource($user->load('media'))`.
- `POST /api/users/{user}/collection` body `{ media_id }`:
  - `AddMediaToCollectionRequest`: `media_id` required, integer, `exists:media,id`.
  - Di dalam `DB::transaction`: `User::lockForUpdate()->findOrFail(...)` (row lock agar dua request bersamaan tidak dobel), cek relasi sudah ada → 409 `Media sudah ada di koleksi pengguna.`, kalau belum `attach($mediaId)` → 201.
- `DELETE /api/users/{user}/collection/{media}`: lock, cek ada di koleksi (kalau tidak → 404), `detach($mediaId)` → 200. Media **tidak** dihapus, hanya relasi.
- Frontend: tombol `＋ Koleksi / ✓ Tersimpan` di `media.js` (toggle via POST/DELETE, 409 dianggap sudah tersimpan), halaman `collection.html` + `collection.js` menampilkan dan menghapus koleksi.

---

## 8. Frontend per File

| File | Tanggung jawab |
|---|---|
| `config.js` | `window.FLIPPLAY_CONFIG.API_BASE_URL = 'http://127.0.0.1:8000/api'` (konfigurasi terpusat). |
| `js/api.js` | `apiFetch` (base URL, token Bearer, header JSON kecuali FormData, 401 → `handleExpiredSession`, error membawa `status` & `body`), `getResourceData`, `getCurrentUserId` (`/auth/me`), `showValidationErrors`/`clearValidationErrors`. |
| `js/auth.js` | Submit login (fetch manual) & register (`apiFetch`), simpan token/role/nama/id, flash toast, tampilkan flashMessage sesi berakhir. |
| `js/common.js` | `updateNavigation` (show/hide menu berdasar login & role), hamburger toggle overlay, `logout` (panggil API + bersihkan localStorage + redirect), toast global, tema terang/gelap (`data-theme` + View Transition), jam WIB, `flipReveal` (IntersectionObserver). |
| `js/creator.js` | Guard `requireCreator()`, muat `/creator/media?page=` + statistik + pagination, render kartu, simpan (FormData + `_method=PATCH`), hapus dengan `confirm()`, error 422 per field, 403 message. |
| `js/media.js` | Library publik `GET /api/media?page=&search=`: skeleton, empty, error, pagination; tombol koleksi (POST/DELETE `/users/{id}/collection`). |
| `js/collection.js` | Halaman Koleksi Saya: guard login, `getCurrentUserId`, `GET /users/{id}/collection`, hapus item. |
| `js/animeService.js` | Semua request ke AniList (GraphQL), cache, helper format & `buildAnimeCard`. |
| `js/animeHero.js` | Hero reel 3D: scroll-driven (pinned), tilt kursor, drag, tombol, index, marquee, partikel, auto-rotate di layar kecil. |
| `js/anime.js` | Section Trending + Katalog Anime (search, filter genre/status, sorting, pagination, URL query sync). |
| `js/animeDetail.js` | Halaman detail `anime.html?id=`: render detail + rekomendasi, error/retry. |
| `index.html`, `anime.html`, `collection.html`, `creator.html`, `login.html`, `register.html` | Halaman; header (hamburger + tema + jam) & footer dipakai konsisten. |
| `css/style.css` | Desain editorial gelap/terang, komponen, responsive, animasi. |

Catatan keamanan frontend: semua data dari API ditulis dengan `textContent`/`createElement` (bukan `innerHTML`), jadi judul/sinopsis tidak bisa menyisipkan HTML/script (mencegah XSS yang bisa mencuri token di localStorage).

---

## 9. Integrasi AniList (Katalog Anime)

- Endpoint: `POST https://graphql.anilist.co`, body `{ query, variables }`; tanpa API key; CORS `*`.
- Query di `animeService.js`:
  - `HomeSections`: `trending` (`sort: TRENDING_DESC`) + `GenreCollection` (satu request).
  - `BrowseAnime`: variabel `page, perPage, search, genre, status, sort`; `pageInfo` untuk pagination.
  - `AnimeDetail`: `Media(id)` + `studios`, `trailer`, `nextAiringEpisode`, `recommendations`.
- Semua query memakai `isAdult: false`; genre `Hentai` & `Ecchi` disaring dari daftar filter.
- Jawaban "kenapa AniList, bukan Jikan?": keduanya gratis tanpa API key; Jikan tidak bisa dihubungi dari jaringan saat pengembangan (timeout), AniList cepat (±0,5 s), CORS terbuka, GraphQL sehingga satu request bisa mengambil beberapa section.
- Caching: `localStorage` + memori, key `flipplay:anilist:v1:<key>`, TTL beranda 10 menit, browse 5 menit, detail 30 menit, genre 24 jam. Request identik yang bersamaan digabung (`inFlight`), jeda minimal 700 ms antar request, retry sekali bila 429 (`Retry-After` ≤ 8 s), timeout 20 s via `AbortController`.
- Error handling: kode `NETWORK`, `TIMEOUT`, `RATE_LIMITED`, `API`, `NOT_FOUND` → pesan Indonesia + tombol "Coba Lagi" di hero, katalog, dan detail.
- Detail: deskripsi AniList mengandung tag HTML (`<br>`, `<i>`) → `cleanDescription` menghapus tag dan men-decode entity.

### Sinkronisasi DB (`php artisan anime:sync`)

`app/Console/Commands/SyncAnimeMedia.php`:
- GraphQL `POPULARITY_DESC` (12 default, `--limit` maks 25) → `updateOrCreate(['title' => ...])`.
- Mapping: `title.english ?? title.romaji` → `title`; `format` MOVIE→film, MUSIC→music, lain→series; 2 genre pertama → `genre`; `seasonYear` → `release_year`; deskripsi dibersihkan → `description`; unduh `coverImage.extraLarge` → `media/anime/<id>.jpg` (fallback SVG) → `thumbnail_path`.
- Dipanggil `AnimeMediaSeeder` di `DatabaseSeeder` (setelah `CreatorSeeder`), jadi `migrate:fresh --seed` → 3 user + 12 anime.
- Hapus/ubah media lewat Creator Studio hanya mengubah salinan DB, bukan AniList.

### Hero reel (`animeHero.js`)

- State `pos` (float, posisi reel) & `target`; tiap frame rAF: `pos += (target - pos) * 0.1` (lerp) lalu `applyScene()` menghitung `offset = index - pos` (dibungkus modulo) → `translate3d`, `rotateX`, `scale`, opacity, blur, zIndex.
- Desktop (`width ≥ 901`): `#hero-scroll` dibuat tinggi `innerHeight + (n-1)*step`; `.hero-reel` `position: sticky; top: 0`; scroll progress → `target = progress * (n - 1)`. Tombol/index memanggil `window.scrollTo` ke posisi progress frame tujuan.
- Kursor: `pointermove` → `tilt.tx/ty` → reel `rotateX/rotateY/translate3d` + `#hero-word` parallax.
- Layar kecil: tanpa pin, auto-rotate tiap 5,6 detik.
- Auto/scroll tidak memakai `scrollIntoView` untuk index list (menyebabkan bug halaman ditarik ke atas); daftar index hanya `list.scrollTop`.

---

## 10. Dokumentasi & Pengujian

- `README.md`: deskripsi, teknologi, fitur + cara penggunaan, struktur, instalasi, menjalankan backend/frontend, akun demo, data demo + `anime:sync`, ringkasan endpoint, Postman, test, keamanan.
- `API.md`: tabel endpoint (Method, Endpoint, Auth, Role, Deskripsi), upload thumbnail, status error.
- `ANIME_API.md`: alasan memilih AniList, query, caching/rate limit, mapping sinkronisasi.
- `PANDUAN_DEMO_PRESENTASI.md`: skenario demo & Postman.
- `.env.example`: placeholder tanpa secret; `.env` di-`.gitignore`.
- Postman: `postman/FlipPlay_Modul4.postman_collection.json`, `FlipPlay_Modul5.postman_collection.json` (25 request, variabel terisi otomatis oleh test script; request 13 pilih file `demo-assets/thumbnail-flipplay.jpg`).
- PHPUnit: `php artisan test --filter=FlipPlayApiTest --configuration=phpunit.mysql.xml` → 8 test (register/login/me/logout, role ditolak, login salah, RBAC creator, CRUD + upload, validasi tipe file, kepemilikan koleksi).

---

## 11. Bank Pertanyaan & Jawaban (Pemahaman 40%)

**1. Jelaskan alur login sampai bisa akses Creator Studio.**
Login → `auth('api')->attempt` → JWT dikembalikan → frontend simpan token & role di localStorage → request berikutnya `apiFetch` melampirkan `Authorization: Bearer` → middleware `auth:api` memvalidasi token → `role:creator` mengecek role → controller. Kalau role user, 403; tanpa token, 401.

**2. Kenapa ada 401 dan 403? Bedanya?**
401 = identitas belum terbukti (tanpa/token tidak valid/kedaluwarsa/blacklist). 403 = identitas sah tapi tidak punya hak (role atau bukan pemilik koleksi).

**3. Apa gunanya middleware `CheckRole`? Kenapa tidak cek role di controller?**
Supaya pemeriksaan akses terpusat di route dan tidak diulang di tiap method. Didaftarkan sebagai alias `role` di `bootstrap/app.php`; urutannya setelah `auth:api`.

**4. Kenapa `role` tidak boleh masuk `$fillable` dan ada `'role' => 'prohibited'`?**
Mencegah mass assignment: kalau `role` fillable dan register tidak memfilter, user bisa mengirim `role: creator` dan langsung jadi creator. Sekarang request yang mencoba mengirim role ditolak 422; role creator hanya via seeder.

**5. Kenapa password tidak perlu `Hash::make`?**
Karena model User punya cast `'password' => 'hashed'`; saat assign nilai, Laravel otomatis meng-hash.

**6. Kenapa logout memanggil API, bukan hanya hapus localStorage?**
Menghapus localStorage hanya di sisi browser; token masih valid di server. `auth('api')->logout()` memasukkan token ke blacklist (`JWT_BLACKLIST_ENABLED=true`) sehingga token lama dipakai lagi → 401. Karena itu ada test request 24.

**7. Apa fungsi FormRequest? Kenapa bukan validasi di controller?**
Memisahkan validasi, otomatis mengembalikan 422 JSON dengan `errors` per field. `SaveMediaRequest` membedakan store vs PATCH (`sometimes`), dan `Rule::unique()->ignore($mediaId)` agar edit judul sendiri tidak dianggap duplikat.

**8. Kenapa edit dengan file memakai `_method=PATCH`?**
PHP hanya mem-parse multipart untuk method POST; jadi browser kirim POST + field `_method=PATCH` (method spoofing Laravel), dan Laravel memperlakukannya sebagai PATCH. thumbnail opsional; kalau tidak dikirim, path lama dipertahankan.

**9. Kenapa `FormData` tidak boleh diberi header `Content-Type` manual?**
Browser harus menulis `multipart/form-data; boundary=...` sendiri; kalau kita set manual, boundary-nya hilang sehingga server tidak bisa mem-parse.

**10. Bagaimana file upload bisa diakses lewat URL?**
`$file->store('media/thumbnails','public')` menyimpan di `storage/app/public/...` dan mengembalikan path relatif yang disimpan di `thumbnail_path`. `storage:link` menghubungkan `public/storage` → `storage/app/public`. `MediaResource` menyusun `thumbnail_url` dengan `Storage::disk('public')->url()` + `url()`.

**11. Kenapa saat update thumbnail file lama dihapus?**
Supaya tidak menumpuk file tak terpakai; `Storage::disk('public')->delete($oldThumbnailPath)` setelah update berhasil. Saat media dihapus, file thumbnail juga dihapus.

**12. Kenapa API pakai Resource?**
Agar format JSON konsisten dan tidak membocorkan field sensitif (password sudah `$hidden`); mendukung `whenLoaded` (relasi users hanya muncul jika di-load) dan `whenCounted` (collections_count).

**13. Jelaskan relasi dan cara kerja koleksi.**
Many-to-many `User` ↔ `Media` lewat pivot `media_user` (PK gabungan `media_id,user_id`, cascade delete). `attach` menambah baris pivot, `detach` menghapus. Duplikat dicegah di controller (409) dan PK gabungan. `DB::transaction` + `lockForUpdate` mencegah dua request bersamaan menambah media yang sama.

**14. Kenapa `whenCounted`/`withCount` dipakai di index?**
Menghitung jumlah koleksi per media tanpa query N+1.

**15. Kenapa `search` divalidasi dan pakai `when`?**
Membatasi input (string max 100) dan membuat filter opsional; `LIKE` mencari judul. `withQueryString()` menjaga `?search=` saat pindah halaman pagination.

**16. Apa itu CORS dan kenapa perlu diatur?**
Browser mengizinkan fetch lintas origin hanya jika backend mengirim header CORS yang benar. `config/cors.php` mengizinkan `http://127.0.0.1:5500` dan `http://localhost:5500` (Live Server); `supports_credentials=false` karena JWT dikirim manual via header, bukan cookie. Setelah ubah config jalankan `php artisan config:clear`.

**17. Bagaimana frontend menangani token kedaluwarsa?**
`apiFetch` mengecek `response.status === 401` → `handleExpiredSession()` → hapus token/role/nama/id → simpan pesan di sessionStorage → redirect `login.html` → halaman login menampilkan pesan di `#form-error`. Halaman tidak crash.

**18. Bagaimana frontend menyembunyikan menu creator?**
`common.js` membaca `localStorage.userRole`; `#creator-menu` hanya ditampilkan jika token ada dan role `creator`. Ini kosmetik; backend tetap menolak 403. Route guard `requireCreator()` di `creator.js` mengalihkan tamu/user dari `creator.html` ke login.

**19. Bagaimana data anime diambil dan kenapa ada dua sumber data?**
Katalog anime (hero, Trending, Katalog, detail) dari AniList GraphQL live; Library/Koleksi/Creator Studio dari MySQL. Pemisahan karena AniList read-only & sangat besar, sedangkan fitur koleksi/CRUD/upload butuh database sendiri. `anime:sync` menyalin 12 anime populer ke `media` agar DB sinkron dan bisa dipakai modul internal.

**20. Bagaimana caching dan rate limit AniList ditangani?**
Cache localStorage + memori dengan TTL (beranda 10 mnt, browse 5 mnt, detail 30 mnt, genre 24 jam), `inFlight` untuk dedupe request sama, jeda 700 ms antar request, retry 429 dengan `Retry-After`, timeout 20 detik. Tidak ada API key sehingga tidak ada rahasia di frontend.

**21. Kenapa memilih AniList, bukan Jikan?**
Jikan tidak dapat dihubungi (timeout) saat riset; AniList cepat, CORS terbuka, tanpa key, GraphQL (bisa beberapa section sekaligus) dan datanya lengkap (poster, banner, skor, genre, status, studio, trailer, rekomendasi).

**22. Bagaimana hero reel bekerja?**
Posisi reel disimpan sebagai angka desimal `pos`; scroll (desktop, hero pinned/sticky) menentukan `target`, lalu tiap frame rAF `pos` di-lerp ke `target`; tiap kartu ditransform berdasarkan selisih `index - pos` (translateY/translateZ/rotateX/scale/opacity/blur). Kursor mengubah tilt/parallax; di layar kecil reel berputar otomatis.

**23. Bagaimana keamanan XSS di frontend?**
Data dari API tidak pernah dimasukkan lewat `innerHTML`; semua dirender dengan `textContent` dan `document.createElement`. Ini penting karena token disimpan di localStorage (kalau XSS, token bisa dicuri).

**24. Kenapa `email` dan `title` unik?**
Mencegah akun ganda dan judul media ganda; divalidasi di FormRequest `unique` dan dijamin juga oleh constraint unique di database.

**25. Kenapa test memakai database `demomodul5_test`?**
Test memakai `RefreshDatabase` yang menghapus/migrasi ulang database; dipisah dari `demomodul5` agar data demo tidak rusak. Konfigurasi di `phpunit.mysql.xml`.

---

## 12. Simulasi UAP: Challenge Contoh "Rating" (pola umum)

Challenge bisa berbeda saat UAP, tapi polanya sama. Contoh jika diminta **rating 1–5 per user per media**:

1. **Migration**: `php artisan make:migration create_ratings_table` → kolom `user_id`, `media_id`, `score` (unsignedTinyInteger 1–5), timestamps, `unique(['user_id','media_id'])`, FK cascade. Lalu `php artisan migrate`.
2. **Model**: `app/Models/Rating.php` (`fillable`, relasi `user()`, `media()`), tambah `ratings()` di User & Media.
3. **FormRequest**: `StoreRatingRequest` → `media_id` required exists, `score` required integer between 1,5.
4. **Controller**: `RatingController` → `index(Media $media)` daftar rating, `store` ambil `user_id = auth('api')->id()` (jangan dari body!), cek duplikat → 409, create → 201; `update/destroy` cek pemilik → 403.
5. **Route**: di grup `auth:api` (`/api/media/{media}/ratings`, dsb); route publik jika index boleh public.
6. **Resource**: `RatingResource` (id, score, user saat whenLoaded, timestamps).
7. **Frontend**: di `anime.html`/`media` tambahkan form rating, panggil `apiFetch`, tampilkan error per field; tombol hanya untuk user login.
8. **Postman**: tambahkan request baru (sukses, tanpa token 401, user lain 403, duplikat 409, nilai 422) — **wajib**, dinilai 10%.
9. **Test cepat** dan `README` pasca-UAP: tulis fitur baru + bagian belum selesai, lalu commit & push.

### Rencana 45 menit saat UAP

| Menit | Kegiatan |
|---|---|
| 0–3 | Baca challenge, tulis cut list fitur & aturan bisnis, cek route/DB existing |
| 3–8 | Migration + model + relasi |
| 8–15 | FormRequest + Controller + Resource + route |
| 15–22 | Uji cepat dengan Postman (tambah request baru ke collection) |
| 22–32 | Frontend: tombol/form + apiFetch + tampilkan data |
| 32–38 | Uji end-to-end + kasus gagal (401/403/409/422) |
| 38–42 | Update README (fitur baru + belum selesai) |
| 42–45 | Commit & push, cek ulang `route:list` dan error console |

Tips: commit kecil tiap tahap; jangan lupa `php artisan migrate` setelah membuat migration; kalau ubah `config` jalankan `config:clear`; jika API hang cek MySQL Laragon; jangan commit `.env`.

---

## 13. Checklist Sebelum UAP

- [ ] Laragon Start All → MySQL hijau; API `php artisan serve` jalan; Live Server port 5500.
- [ ] `php artisan route:list --path=api` terbaca.
- [ ] Login demo: user `alif@example.test/demo12345`, creator `creator@flipplay.test/creator12345`.
- [ ] Bisa menjelaskan: route → middleware → FormRequest → Controller → Model → Resource.
- [ ] Bisa menunjukkan di Postman: buat media + upload (request 13), koleksi tambah/hapus, 401/403/409/422.
- [ ] Tahu bedanya katalog AniList (live) vs Library (database) dan fungsi `anime:sync`.
- [ ] Punya template jawaban untuk pertanyaan bab 11 tanpa membaca.
- [ ] Perubahan terbaru sudah di-push ke GitHub (`git status` bersih).
