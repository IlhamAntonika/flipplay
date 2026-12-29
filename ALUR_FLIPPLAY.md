# Alur & Diagram FlipPlay

Diagram Mermaid untuk memahami alur project (GitHub merender diagram ini otomatis). Versi visual interaktif ada di `ALUR_FLIPPLAY.html`, penjelasan lengkap di [`BELAJAR_UAP.md`](BELAJAR_UAP.md).

Cara baca: kotak = proses, belah ketupat = keputusan/status, silinder = data, panah = arah alur. Status penting: **401** belum login/token tidak valid, **403** tidak berhak, **409** duplikat, **422** validasi gagal.

## 1. Arsitektur besar

```mermaid
flowchart TD
  UI["Browser · halaman HTML + CSS"] --> JS["JS modul + apiFetch<br/>token Bearer dari localStorage"]
  JS -->|"fetch JSON"| R["Laravel · routes/api.php"]
  R --> MW["middleware<br/>auth:api → role:creator"]
  MW --> FR["FormRequest · validasi 422"]
  FR --> C["Controller Api"]
  C --> M["Model Eloquent"]
  M --> DB[("MySQL demomodul5<br/>users · media · media_user")]
  C --> RS["API Resource"] -->|"JSON + status"| JS
  JS -->|"katalog anime live"| ANI["AniList GraphQL<br/>graphql.anilist.co"]
  ANI -->|"poster CDN"| UI
  ANI -.-> SYNC["php artisan anime:sync"] -->|"upsert + unduh poster"| M
  M --> ST[("storage/app/public<br/>media/anime · media/thumbnails")]
```

## 2. Satu request: dari klik sampai JSON kembali

```mermaid
flowchart TD
  A["Aksi pengguna<br/>klik / submit / muat halaman"] --> B["apiFetch(endpoint, options)<br/>base URL config.js + Bearer token"]
  B --> C{"Rute dilindungi?"}
  C -->|"Publik"| H["Controller"]
  C -->|"Dilindungi"| D{"auth:api<br/>token valid?"}
  D -->|"Tidak"| E1["401 Unauthorized"] --> E2["handleExpiredSession()<br/>hapus token · redirect login"]
  D -->|"Ya"| F{"role:creator<br/>role sesuai?"}
  F -->|"Tidak"| F1["403 Forbidden"]
  F -->|"Ya / tanpa cek role"| G{"FormRequest valid?"}
  G -->|"Tidak"| G1["422 · errors per field"]
  G -->|"Ya"| H
  H --> I["Model / Query Builder"] --> J[("MySQL")]
  J --> K["API Resource"] --> L["JSON + status 200/201"] --> M["Render DOM · textContent"]
```

## 3. Login, JWT, dan logout

```mermaid
sequenceDiagram
  participant U as Pengguna
  participant F as Frontend
  participant A as Laravel API
  participant DB as MySQL
  U->>F: Isi form register / login
  F->>A: POST /api/auth/register
  A->>A: RegisterRequest<br/>role prohibited → 422
  A->>DB: INSERT users<br/>role default user
  A-->>F: 201 UserResource
  F->>A: POST /api/auth/login
  A->>DB: attempt(email, password)
  A-->>F: 200 data + token
  F->>F: simpan localStorage<br/>token · role · name · id
  U->>F: Buka Creator Studio
  F->>A: GET /api/creator/media<br/>+ Bearer token
  A->>A: auth:api + role:creator
  A-->>F: 200 data / 401 / 403
  U->>F: Logout
  F->>A: POST /api/auth/logout
  A->>A: logout() → blacklist token
  A-->>F: 200
  F->>F: hapus localStorage → login
  F->>A: token lama dipakai lagi
  A-->>F: 401 Unauthorized
```

## 4. Peta akses route (RBAC)

```mermaid
flowchart TD
  REQ["Request ke /api/..."] --> P{"Ada di grup auth:api?"}
  P -->|"Tidak"| PUB["Public · register, login<br/>GET media, GET media/{id}"]
  P -->|"Ya"| T{"Token Bearer valid?"}
  T -->|"Tidak"| U401["401 Unauthorized"]
  T -->|"Ya"| R{"Grup role:creator?"}
  R -->|"Tidak"| OWN{"Milik sendiri<br/>atau creator?"}
  OWN -->|"Tidak"| F403["403 Forbidden"]
  OWN -->|"Ya"| OK["Controller dijalankan"]
  R -->|"Ya"| C{"role == creator?"}
  C -->|"Tidak"| F403
  C -->|"Ya"| OK
```

## 5. Upload thumbnail, update, dan hapus

```mermaid
flowchart TD
  A["Creator isi form<br/>FormData + thumbnail"] --> B["apiFetch POST /api/creator/media<br/>tanpa Content-Type manual"]
  B --> C["auth:api + role:creator"]
  C --> D{"SaveMediaRequest valid?"}
  D -->|"Tidak"| D1["422 errors per field<br/>tampil di data-error"]
  D -->|"Ya"| E["store('media/thumbnails', 'public')"]
  E --> F[("storage/app/public/...<br/>nama-acak.jpg")]
  F --> G["DB media.thumbnail_path<br/>path relatif"]
  G --> H["MediaResource<br/>thumbnail_url = url(Storage::url())"]
  H --> I["Browser buka /storage/...<br/>lewat symlink storage:link"]
  G --> J{"Aksi berikutnya"}
  J -->|"Edit: POST + _method=PATCH"| K["Simpan file baru · update path<br/>hapus file lama dari disk"]
  J -->|"Hapus media"| M["Hapus baris media (pivot cascade)<br/>+ hapus file thumbnail"]
```

## 6. Koleksi many-to-many (attach / detach)

```mermaid
flowchart TD
  A["Klik + Koleksi di Library"] --> B{"Ada token?"}
  B -->|"Tidak"| B1["Redirect login.html"]
  B -->|"Ya"| C["getCurrentUserId()<br/>localStorage atau GET /auth/me"]
  C --> D["POST /api/users/{id}/collection<br/>body: media_id"]
  D --> E{"auth:api · canManage<br/>FormRequest media_id valid?"}
  E -->|"Gagal"| E1["401 / 403 / 422"]
  E -->|"Lolos"| H["DB::transaction + lockForUpdate"]
  H --> I{"Relasi sudah ada?"}
  I -->|"Ya"| I1["409 Conflict"]
  I -->|"Tidak"| J["attach → baris media_user<br/>201 + UserResource"]
  L["Hapus dari Koleksi Saya"] --> M["DELETE /api/users/{id}/collection/{media}"]
  M --> N{"auth:api · canManage<br/>Ada di koleksi?"}
  N -->|"Tidak"| N1["401 / 403 / 404"]
  N -->|"Ya"| O["detach → 200<br/>media tidak dihapus"]
```

## 7. Struktur database (ERD)

```mermaid
erDiagram
  USERS {
    bigint id PK
    string name
    string email UK
    string password "hashed via cast"
    string role "default user"
    timestamp created_at
  }
  MEDIA {
    bigint id PK
    string title UK "max 150"
    string type "film series game music"
    string genre "max 100"
    int release_year "nullable"
    text description "nullable"
    string thumbnail_path "nullable"
  }
  MEDIA_USER {
    bigint media_id PK,FK
    bigint user_id PK,FK
    timestamp created_at
  }
  USERS ||--o{ MEDIA_USER : "koleksi"
  MEDIA ||--o{ MEDIA_USER : "dikoleksi"
```

## 8. Peta file frontend per halaman

```mermaid
flowchart TD
  CFG["config.js · API_BASE_URL"] --> APIJS["api.js<br/>apiFetch · getCurrentUserId · error 422"]
  COM["common.js · menu role · logout<br/>tema · jam · toast"] --> PAGES["Dipakai semua halaman"]
  APIJS --> AUTH["auth.js<br/>login / register"]
  APIJS --> CRE["creator.js<br/>guard · CRUD · upload"]
  APIJS --> MED["media.js<br/>Library + koleksi"]
  APIJS --> COLJS["collection.js<br/>Koleksi Saya"]
  APIJS --> ANISVC["animeService.js<br/>GraphQL · cache · format"]
  ANISVC --> HERO["animeHero.js<br/>reel hero"]
  ANISVC --> ANIJS["anime.js<br/>Trending + Katalog"]
  ANISVC --> DET["animeDetail.js<br/>detail anime"]
```

## 9. Katalog anime live vs sinkronisasi database

```mermaid
flowchart TD
  ANI["AniList GraphQL<br/>POST graphql.anilist.co"] --> SVC["animeService.js<br/>cache + inFlight + jeda 700ms<br/>retry 429 · timeout 20s"]
  SVC --> H1["animeHero.js<br/>hero reel"]
  SVC --> H2["anime.js<br/>Trending + Katalog"]
  SVC --> H3["animeDetail.js<br/>anime.html?id=..."]
  ANI -.-> CMD["php artisan anime:sync --limit=12"]
  CMD -->|"updateOrCreate per judul"| MEDIA[("MySQL media<br/>12 anime populer")]
  CMD -->|"unduh poster"| POSTER[("storage/app/public<br/>media/anime")]
  MEDIA --> LIB["media.js<br/>Library FlipPlay"]
  MEDIA --> COL["collection.js<br/>Koleksi Saya"]
  MEDIA --> CRE["creator.js<br/>Creator Studio"]
```

## 10. Hero reel: state dan loop animasi

```mermaid
flowchart TD
  A["Data 12 anime Trending"] --> B["buildReel + buildIndexList<br/>pos = 0, target = 0"]
  B --> C["rAF tick · hanya saat hero terlihat"]
  TRIG["Pemicu target<br/>1. Scroll desktop (hero pinned) → progress × (n-1)<br/>2. Tombol ↑/↓ · drag · klik index/frame → goTo(index)<br/>3. Auto-rotate 5,6 detik (layar kecil)<br/>4. Kursor di hero → tilt.tx / tilt.ty"] --> C
  C --> D["pos += (target - pos) × 0.1<br/>(lerp halus)"]
  D --> E["applyScene()<br/>offset = index - pos (wrap)<br/>translateY/Z · rotateX · scale<br/>opacity · blur · zIndex"]
  D --> F["tilt lerp → rotate reel<br/>+ parallax #hero-word"]
  E --> G{"round(pos) berubah?"}
  G -->|"Ya"| H["renderInfo · judul, meta, genre, CTA<br/>tag label · marquee · index aktif"]
  H --> C
  G -->|"Tidak"| C
```

## 11. Alur Postman collection 01→25

```mermaid
flowchart TD
  A["01–05 Register & login<br/>user_token · creator_token"] --> B["06–12 Cek me, katalog,<br/>RBAC Creator Studio"]
  B --> C["13–15 CRUD + upload<br/>media_id · thumbnail_url"]
  C --> D["16–19 Koleksi user<br/>tambah · duplikat 409 · hapus"]
  D --> E["20–25 Akses user · hapus media<br/>logout · token lama 401"]
```

## 12. Alur 45 menit saat UAP

```mermaid
flowchart TD
  A["0–3 mnt · Baca challenge<br/>cut fitur + aturan bisnis"] --> B["3–8 mnt · Migration + Model + relasi"]
  B --> C["8–15 mnt · FormRequest + Controller<br/>+ Resource + route"]
  C --> D["15–22 mnt · Uji Postman<br/>+ request baru"]
  D --> E["22–32 mnt · Frontend<br/>form/tombol + apiFetch + render"]
  E --> F["32–38 mnt · Uji end-to-end<br/>200/201/401/403/409/422"]
  F --> G["38–42 mnt · Update README pasca-UAP"]
  G --> H["42–45 mnt · Commit + push<br/>cek route:list & console"]
```

## 13. Pola menambah fitur baru saat challenge

```mermaid
flowchart TD
  Q["Paket soal UAP · kebutuhan + aturan bisnis"] --> A["1. Migration · tabel/kolom baru<br/>+ FK + unique"]
  A --> B["2. Model · fillable, cast<br/>relasi ke User/Media"]
  B --> C["3. FormRequest · aturan validasi + pesan"]
  C --> D["4. Controller · user_id dari auth('api')->id()<br/>cek duplikat 409 · cek pemilik 403"]
  D --> E["5. Resource · bentuk JSON konsisten"]
  E --> F["6. Route · grup auth:api / role:creator"]
  F --> G["7. Postman · request baru<br/>(sukses + gagal)"]
  G --> H["8. Frontend · form/tombol<br/>+ apiFetch + error per field"]
  H --> I["9. Uji end-to-end<br/>200/201/401/403/409/422"]
  I --> J["10. README pasca-UAP + commit + push"]
```
