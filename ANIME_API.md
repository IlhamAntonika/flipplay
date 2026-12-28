# Integrasi Anime API — FlipPlay

Dokumen ini menjelaskan API Anime eksternal yang dipakai FlipPlay, alasan pemilihannya, query yang dijalankan, strategi caching/rate-limit, serta sinkronisasi data ke database Laravel.

## 1. API yang Dipilih: AniList GraphQL API

| Kriteria | Jikan API (MyAnimeList tidak resmi) | **AniList GraphQL API (dipilih)** |
|---|---|---|
| Gratis, tanpa pembayaran | Ya | **Ya** |
| Tanpa API key | Ya | **Ya** |
| Ketersediaan jaringan saat riset (29 Des 2026) | Koneksi ke `api.jikan.moe` gagal/timeout dari jaringan pengembang | **Berhasil, respons ±0,5 detik** |
| Format data | REST | **GraphQL (satu request bisa banyak section)** |
| Poster berkualitas | Ya | **Ya (`coverImage.extraLarge/large` + `bannerImage`)** |
| Judul, sinopsis, rating, genre | Ya | **Ya** |
| Pencarian, filter, sorting | Ya | **Ya (`search`, `genre`, `status`, `sort`)** |
| CORS untuk browser | — | **`Access-Control-Allow-Origin: *`** |
| Batas penggunaan | 3 req/detik, 60 req/menit | **30 req/menit (saat mode degraded)**, header `X-RateLimit-*` |
| Dokumentasi | `docs.api.jikan.moe` | `anilist.gitbook.io/anilist-apiv2-docs` |

**Keputusan:** memakai **AniList GraphQL API** (`https://graphql.anilist.co`) karena dapat diakses dari jaringan pengguna, cepat, mendukung CORS, tanpa API key (tidak ada rahasia di frontend), dan satu query GraphQL bisa mengambil seluruh section beranda sekaligus sehingga kecil kemungkinan terkena rate limit.

## 2. Query yang Digunakan

Semua query dijalankan dari `frontend/js/animeService.js` dengan metode `POST` JSON `{ query, variables }`.

### a. Beranda — `getHomeSections(perPage = 12)` (satu request: trending + genres)

```graphql
query HomeSections($perPage: Int) {
  trending: Page(page: 1, perPage: $perPage) {
    media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { ...AnimeCardFields }
  }
  genres: GenreCollection
}
```

> Beranda hanya menampilkan bagian **Trending** (plus hero reel dari data yang sama). Section Popular, Top Rated, Currently Airing, dan Upcoming sudah dihapus; katalog lain diakses lewat **Katalog Anime** (search, filter genre/status, sorting, pagination).

`AnimeCardFields`: `id`, `title { romaji english native }`, `description(asHtml: false)`, `coverImage { extraLarge large }`, `bannerImage`, `averageScore`, `meanScore`, `popularity`, `status`, `season`, `seasonYear`, `episodes`, `duration`, `format`, `genres`, `nextAiringEpisode { episode airingAt }`.

### b. Katalog / Pencarian / Filter — `browse({ page, perPage, search, genre, status, sort })`

```graphql
query BrowseAnime($page: Int, $perPage: Int, $search: String, $genre: String, $status: MediaStatus, $sort: [MediaSort]) {
  Page(page: $page, perPage: $perPage) {
    pageInfo { currentPage lastPage hasNextPage total perPage }
    media(type: ANIME, isAdult: false, search: $search, genre: $genre, status: $status, sort: $sort) { ...AnimeCardFields }
  }
}
```

- Sort: `POPULARITY_DESC`, `SCORE_DESC`, `TRENDING_DESC`, `START_DATE_DESC`, `TITLE_ROMAJI`.
- Status: `RELEASING`, `FINISHED`, `NOT_YET_RELEASED`, `HIATUS`.
- Parameter kosong (`search`/`genre`/`status`) tidak dikirim ke variabel GraphQL.
- `total` dari AniList dibatasi 5000 untuk query tanpa filter; UI hanya menampilkan total bila < 5000.

### c. Detail Anime — `getAnimeDetail(id)`

```graphql
query AnimeDetail($id: Int) {
  Media(id: $id, type: ANIME) {
    id title { romaji english native } description(asHtml: false)
    averageScore meanScore popularity status season seasonYear
    episodes duration format source genres isAdult siteUrl
    coverImage { extraLarge large } bannerImage
    startDate { year month day } endDate { year month day }
    studios { nodes { name } }
    trailer { id site }
    nextAiringEpisode { episode airingAt }
    recommendations(perPage: 6, sort: RATING_DESC) {
      nodes { mediaRecommendation { id title { romaji english native } coverImage { extraLarge large } averageScore seasonYear format status } }
    }
  }
}
```

### d. Genre — diambil dari field `genres: GenreCollection` pada query beranda (fallback query `GenreList`), disaring tanpa `Hentai` dan `Ecchi`.

## 3. Caching, Rate Limit, dan Error Handling

- **Cache:** `localStorage` + memori (`flipplay:anilist:v1:<key>`) dengan TTL: beranda 10 menit, browse 5 menit, detail 30 menit, genre 24 jam.
- **Anti-duplikasi request:** `inFlight` map menggabungkan request yang sama; jarak minimal antar-request 700 ms (`REQUEST_GAP_MS`).
- **Rate limit:** jika HTTP 429 dengan `Retry-After` ≤ 8 detik, request diulang sekali setelah menunggu; jika lebih lama, muncul error `RATE_LIMITED`.
- **Timeout:** `AbortController` 20 detik; error jaringan → pesan `Tidak dapat terhubung ke AniList...`.
- **Error state:** hero menampilkan kotak error + tombol **Coba Lagi**; section menampilkan state error; katalog menampilkan tombol **Coba Lagi**; detail menampilkan tombol **Coba Lagi** + kembali ke katalog.
- **Empty state:** pencarian/filter tanpa hasil menampilkan pesan + tombol **Reset Filter**.
- **Keamanan render:** semua data API ditulis lewat `textContent`; deskripsi dibersihkan dari tag HTML (`cleanDescription`).

## 4. Sinkronisasi ke Database Laravel

Katalog utama bersifat live dari AniList dan **tidak** disimpan di MySQL. Agar data di website dan database sinkron, disediakan:

```bash
php artisan anime:sync          # default 12 anime terpopuler
php artisan anime:sync --limit=20
```

Perintah: `app/Console/Commands/SyncAnimeMedia.php` (dipanggil juga oleh `database/seeders/AnimeMediaSeeder.php` di `DatabaseSeeder`).

Pemetaan ke tabel `media`:

| Kolom `media` | Sumber AniList |
|---|---|
| `title` (unik, maks 150) | `title.english` → fallback `title.romaji` |
| `type` | `format`: `MOVIE` → `film`, `MUSIC` → `music`, lainnya → `series` |
| `genre` (maks 100) | maksimal 2 genre pertama, dipisah `, ` |
| `release_year` | `seasonYear` |
| `description` | deskripsi dibersihkan, dipotong 1200 karakter |
| `thumbnail_path` | unduh `coverImage.extraLarge/large` → `media/anime/<id>.jpg` (fallback SVG `media/anime/<id>.svg`) |

- 12 anime terpopuler saat sinkronisasi terakhir sama dengan halaman pertama **Katalog Anime** pada urutan default *Paling Populer* (termasuk **ONE PIECE**, **Attack on Titan**, **Fullmetal Alchemist: Brotherhood**, dll.).
- `anime:sync` idempoten (`updateOrCreate` berdasarkan `title`).
- File poster hasil sinkronisasi ada di `storage/app/public/media/anime/`.

## 5. Pemisahan Tanggung Jawab

| Bagian | Sumber data | File utama |
|---|---|---|
| Hero reel + bagian Trending | AniList (live) | `index.html`, `js/animeHero.js`, `js/anime.js`, `js/animeService.js` |
| Katalog anime: search, filter genre/status, sorting, pagination | AniList (live) | `index.html`, `js/anime.js` |
| Detail anime + rekomendasi | AniList (live) | `anime.html`, `js/animeDetail.js` |
| Library FlipPlay (`/api/media`), Creator Studio, Koleksi Saya | Database Laravel (hasil `anime:sync` + CRUD creator) | `js/media.js`, `js/creator.js`, `js/collection.js` |
| Autentikasi & role | Laravel JWT existing | `js/api.js`, `js/auth.js`, `js/common.js` |

Tidak ada API key yang disimpan di frontend karena AniList tidak memerlukannya.
