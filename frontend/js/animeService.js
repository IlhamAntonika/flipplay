// Layanan data katalog Anime eksternal (AniList GraphQL API).
// AniList dipilih karena gratis, tanpa API key, mendukung CORS, dan cepat.
// Modul ini hanya menangani pengambilan data + cache + helper format; tidak menyentuh API Laravel FlipPlay.
(function (global) {
    'use strict';

    const API_URL = 'https://graphql.anilist.co';
    const CACHE_PREFIX = 'flipplay:anilist:v1:';
    const TTL = {
        home: 10 * 60 * 1000,
        browse: 5 * 60 * 1000,
        detail: 30 * 60 * 1000,
        genres: 24 * 60 * 60 * 1000,
    };
    const REQUEST_GAP_MS = 700;
    const REQUEST_TIMEOUT_MS = 20000;
    const MAX_RATE_LIMIT_RETRY = 8000;

    const FALLBACK_GENRES = [
        'Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Horror', 'Mecha', 'Music',
        'Mystery', 'Psychological', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports',
        'Supernatural', 'Thriller',
    ];
    const HIDDEN_GENRES = ['Hentai', 'Ecchi'];

    const memoryCache = new Map();
    const inFlight = new Map();
    let lastRequestAt = 0;

    const CARD_FIELDS = `
        id
        title { romaji english native }
        description(asHtml: false)
        coverImage { extraLarge large }
        bannerImage
        averageScore
        meanScore
        popularity
        status
        season
        seasonYear
        episodes
        duration
        format
        genres
        nextAiringEpisode { episode airingAt }
    `;

    const HOME_QUERY = `
        query HomeSections($perPage: Int) {
            trending: Page(page: 1, perPage: $perPage) {
                media(type: ANIME, sort: TRENDING_DESC, isAdult: false) { ${CARD_FIELDS} }
            }
            genres: GenreCollection
        }
    `;

    const BROWSE_QUERY = `
        query BrowseAnime($page: Int, $perPage: Int, $search: String, $genre: String, $status: MediaStatus, $sort: [MediaSort]) {
            Page(page: $page, perPage: $perPage) {
                pageInfo { currentPage lastPage hasNextPage total perPage }
                media(type: ANIME, isAdult: false, search: $search, genre: $genre, status: $status, sort: $sort) {
                    ${CARD_FIELDS}
                }
            }
        }
    `;

    const DETAIL_QUERY = `
        query AnimeDetail($id: Int) {
            Media(id: $id, type: ANIME) {
                id
                title { romaji english native }
                description(asHtml: false)
                averageScore
                meanScore
                popularity
                status
                season
                seasonYear
                episodes
                duration
                format
                source
                genres
                isAdult
                siteUrl
                coverImage { extraLarge large }
                bannerImage
                startDate { year month day }
                endDate { year month day }
                studios { nodes { name } }
                trailer { id site }
                nextAiringEpisode { episode airingAt }
                recommendations(perPage: 6, sort: RATING_DESC) {
                    nodes {
                        mediaRecommendation {
                            id
                            title { romaji english native }
                            coverImage { extraLarge large }
                            averageScore
                            seasonYear
                            format
                            status
                        }
                    }
                }
            }
        }
    `;

    const GENRES_QUERY = `
        query GenreList {
            GenreCollection
        }
    `;

    function createError(code, message, status) {
        const error = new Error(message);
        error.code = code;
        if (status) error.status = status;
        return error;
    }

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    function readCache(key) {
        const fullKey = CACHE_PREFIX + key;
        if (memoryCache.has(fullKey)) return memoryCache.get(fullKey);
        try {
            const raw = global.localStorage.getItem(fullKey);
            if (!raw) return null;
            const entry = JSON.parse(raw);
            if (!entry || typeof entry.e !== 'number' || entry.e < Date.now()) {
                global.localStorage.removeItem(fullKey);
                return null;
            }
            memoryCache.set(fullKey, entry.v);
            return entry.v;
        } catch (_) {
            return null;
        }
    }

    function writeCache(key, value, ttl) {
        const fullKey = CACHE_PREFIX + key;
        memoryCache.set(fullKey, value);
        try {
            global.localStorage.setItem(fullKey, JSON.stringify({ v: value, e: Date.now() + ttl }));
        } catch (_) {
            // localStorage penuh atau diblokir: cache memori tetap dipakai.
        }
    }

    async function waitForSlot() {
        const elapsed = Date.now() - lastRequestAt;
        if (elapsed < REQUEST_GAP_MS) await sleep(REQUEST_GAP_MS - elapsed);
        lastRequestAt = Date.now();
    }

    async function execute(query, variables) {
        await waitForSlot();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
        let response;
        try {
            response = await fetch(API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ query, variables }),
                signal: controller.signal,
            });
        } catch (error) {
            if (error && error.name === 'AbortError') {
                throw createError('TIMEOUT', 'Permintaan ke AniList terlalu lama. Coba lagi.');
            }
            throw createError('NETWORK', 'Tidak dapat terhubung ke AniList. Periksa koneksi internet lalu coba lagi.');
        } finally {
            clearTimeout(timer);
        }

        if (response.status === 429) {
            const retryAfter = Number(response.headers.get('Retry-After')) * 1000 || 2500;
            if (retryAfter <= MAX_RATE_LIMIT_RETRY) {
                await sleep(retryAfter);
                return execute(query, variables);
            }
            throw createError('RATE_LIMITED', 'Batas permintaan AniList tercapai. Tunggu beberapa detik lalu coba lagi.', 429);
        }

        const payload = await response.json().catch(() => null);
        if (!response.ok) {
            const apiMessage = payload?.errors?.[0]?.message || `HTTP ${response.status}`;
            const code = response.status === 404 ? 'NOT_FOUND' : (response.status >= 500 ? 'NETWORK' : 'API');
            throw createError(code, `AniList menolak permintaan (${apiMessage}).`, response.status);
        }
        if (payload?.errors?.length) {
            throw createError('API', `AniList mengembalikan error: ${payload.errors[0].message}`);
        }
        if (!payload || !payload.data) {
            throw createError('API', 'Respons AniList tidak dapat dibaca.');
        }
        return payload.data;
    }

    function cachedRequest(key, ttl, query, variables) {
        const hit = readCache(key);
        if (hit !== null) return Promise.resolve(hit);
        if (inFlight.has(key)) return inFlight.get(key);
        const promise = execute(query, variables)
            .then((data) => {
                writeCache(key, data, ttl);
                return data;
            })
            .finally(() => inFlight.delete(key));
        inFlight.set(key, promise);
        return promise;
    }

    function cleanList(list) {
        return Array.isArray(list) ? list.filter((item) => item && item.id) : [];
    }

    async function getHomeSections(perPage = 12) {
        const data = await cachedRequest(`home:${perPage}`, TTL.home, HOME_QUERY, { perPage });
        const genres = cleanGenres(data.genres);
        if (genres.length) writeCache('genres', genres, TTL.genres);
        return {
            trending: cleanList(data.trending?.media),
            genres,
        };
    }

    function cleanGenres(list) {
        return (Array.isArray(list) ? list : []).filter((genre) => !HIDDEN_GENRES.includes(genre));
    }

    async function getGenres() {
        const cached = readCache('genres');
        if (cached) return cached;
        try {
            const data = await cachedRequest('genres', TTL.genres, GENRES_QUERY, {});
            return cleanGenres(data.GenreCollection);
        } catch (_) {
            return FALLBACK_GENRES.slice();
        }
    }

    async function browse(options = {}) {
        const page = Math.max(1, Number(options.page) || 1);
        const perPage = Math.min(24, Math.max(4, Number(options.perPage) || 12));
        const search = String(options.search || '').trim();
        const genre = String(options.genre || '').trim();
        const status = String(options.status || '').trim();
        const sort = String(options.sort || 'POPULARITY_DESC').trim();
        const variables = { page, perPage, sort: [sort] };
        if (search) variables.search = search;
        if (genre) variables.genre = genre;
        if (status) variables.status = status;

        const key = `browse:${page}:${perPage}:${search}:${genre}:${status}:${sort}`;
        const data = await cachedRequest(key, TTL.browse, BROWSE_QUERY, variables);
        const pageData = data.Page || {};
        return {
            items: cleanList(pageData.media),
            pageInfo: {
                currentPage: pageData.pageInfo?.currentPage ?? page,
                lastPage: pageData.pageInfo?.lastPage ?? page,
                hasNextPage: Boolean(pageData.pageInfo?.hasNextPage),
                total: pageData.pageInfo?.total ?? 0,
                perPage,
            },
        };
    }

    async function getAnimeDetail(id) {
        const numericId = Number(id);
        if (!Number.isInteger(numericId) || numericId <= 0) {
            throw createError('INVALID_ID', 'ID anime tidak valid.');
        }
        const data = await cachedRequest(`detail:${numericId}`, TTL.detail, DETAIL_QUERY, { id: numericId });
        const media = data.Media;
        if (!media) throw createError('NOT_FOUND', 'Anime tidak ditemukan di AniList.', 404);
        const recommendations = (media.recommendations?.nodes || [])
            .map((node) => node?.mediaRecommendation)
            .filter((item) => item && item.id);
        return { ...media, recommendations };
    }

    // ---- Helper format & tampilan ----

    function mainTitle(title) {
        if (!title) return 'Tanpa judul';
        return title.english || title.romaji || title.native || 'Tanpa judul';
    }

    function altTitle(title) {
        if (!title) return '';
        const main = mainTitle(title);
        return [title.romaji, title.native].find((value) => value && value !== main) || '';
    }

    function posterUrl(media) {
        return media?.coverImage?.extraLarge || media?.coverImage?.large || '';
    }

    function bannerUrl(media) {
        return media?.bannerImage || '';
    }

    function score(media) {
        const value = media?.averageScore ?? media?.meanScore;
        return typeof value === 'number' && value > 0 ? Math.round(value) : null;
    }

    function scoreText(media) {
        const value = score(media);
        return value === null ? '—' : String(value);
    }

    const STATUS_LABELS = {
        RELEASING: 'Tayang',
        FINISHED: 'Selesai',
        NOT_YET_RELEASED: 'Akan Datang',
        HIATUS: 'Hiatus',
        CANCELLED: 'Dibatalkan',
    };
    const STATUS_CODES = {
        'Tayang': 'releasing',
        'Selesai': 'finished',
        'Akan Datang': 'upcoming',
        'Hiatus': 'hiatus',
        'Dibatalkan': 'cancelled',
    };
    const FORMAT_LABELS = {
        TV: 'TV',
        TV_SHORT: 'TV Short',
        MOVIE: 'Film',
        SPECIAL: 'Spesial',
        OVA: 'OVA',
        ONA: 'ONA',
        MUSIC: 'Musik',
    };
    const SEASON_LABELS = {
        WINTER: 'Musim Dingin',
        SPRING: 'Musim Semi',
        SUMMER: 'Musim Panas',
        FALL: 'Musim Gugur',
    };
    const SOURCE_LABELS = {
        ORIGINAL: 'Karya Orisinal',
        MANGA: 'Manga',
        LIGHT_NOVEL: 'Light Novel',
        VISUAL_NOVEL: 'Visual Novel',
        VIDEO_GAME: 'Video Game',
        NOVEL: 'Novel',
        BOOK: 'Buku',
        WEB_NOVEL: 'Web Novel',
        MUSIC: 'Musik',
        OTHER: 'Lainnya',
        ANIME: 'Anime',
    };

    function statusLabel(status) {
        return STATUS_LABELS[status] || status || '';
    }

    function statusCode(status) {
        const label = statusLabel(status);
        return STATUS_CODES[label] || 'default';
    }

    function formatLabel(format) {
        return FORMAT_LABELS[format] || format || '';
    }

    function seasonLabel(season, year) {
        const parts = [];
        if (season && SEASON_LABELS[season]) parts.push(SEASON_LABELS[season]);
        if (year) parts.push(String(year));
        return parts.join(' ');
    }

    function sourceLabel(source) {
        return SOURCE_LABELS[source] || source || '';
    }

    function yearOf(media) {
        return media?.seasonYear || media?.startDate?.year || null;
    }

    function genresText(media, limit = 2) {
        const genres = Array.isArray(media?.genres) ? media.genres : [];
        return genres.slice(0, limit).join(' / ');
    }

    function episodeText(media) {
        const episodes = media?.episodes;
        if (episodes) return `${episodes} eps`;
        if (media?.nextAiringEpisode?.episode) return `Ep ${media.nextAiringEpisode.episode}`;
        return '';
    }

    function countdown(airingAt) {
        if (!airingAt) return '';
        const diff = airingAt * 1000 - Date.now();
        if (diff <= 0) return 'Segera';
        const days = Math.floor(diff / 86400000);
        const hours = Math.floor((diff % 86400000) / 3600000);
        const minutes = Math.floor((diff % 3600000) / 60000);
        if (days > 0) return `${days} hari ${hours} jam`;
        if (hours > 0) return `${hours} jam ${minutes} menit`;
        return `${minutes} menit`;
    }

    function cleanDescription(text) {
        if (!text) return '';
        let value = String(text).replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '');
        const decoder = document.createElement('textarea');
        decoder.innerHTML = value;
        return (decoder.value || '').replace(/\n{3,}/g, '\n\n').trim();
    }

    function dateText(date) {
        if (!date || !date.year) return '';
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        const month = date.month ? months[date.month - 1] : '';
        return [date.day, month, date.year].filter(Boolean).join(' ');
    }

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    // Membuat kartu anime (poster, judul, tahun, rating, genre, status). Dipakai di home, detail, dan rekomendasi.
    function buildAnimeCard(media, options = {}) {
        const card = element('article', 'anime-card');
        if (options.reveal) card.setAttribute('data-reveal', '');
        const link = element('a', 'anime-card-link');
        link.href = `anime.html?id=${encodeURIComponent(media.id)}`;
        link.setAttribute('aria-label', `Lihat detail ${mainTitle(media.title)}`);

        const poster = element('div', 'anime-poster');
        const image = element('img');
        image.loading = 'lazy';
        image.decoding = 'async';
        image.alt = `Poster ${mainTitle(media.title)}`;
        image.src = posterUrl(media) || 'img/poster-placeholder.svg';
        image.addEventListener('error', () => {
            image.classList.add('is-broken');
            image.alt = '';
        });
        poster.appendChild(image);

        const rating = score(media);
        if (rating !== null) {
            const scoreBadge = element('span', 'anime-badge anime-badge--score label');
            scoreBadge.textContent = `★ ${rating}`;
            poster.appendChild(scoreBadge);
        }
        if (options.rank) {
            const rank = element('span', 'anime-rank label');
            rank.textContent = String(options.rank).padStart(2, '0');
            poster.appendChild(rank);
        }
        const status = statusLabel(media.status);
        if (status) {
            const statusBadge = element('span', `anime-badge anime-badge--status label status-${statusCode(media.status)}`);
            statusBadge.textContent = status;
            poster.appendChild(statusBadge);
        }

        const info = element('div', 'anime-info');
        info.appendChild(element('h3', 'anime-title', mainTitle(media.title)));

        const metaParts = [];
        const year = yearOf(media);
        if (year) metaParts.push(String(year));
        const episodes = episodeText(media);
        if (episodes) metaParts.push(episodes);
        const format = formatLabel(media.format);
        if (format) metaParts.push(format);
        if (options.metaExtra) metaParts.push(options.metaExtra);
        info.appendChild(element('p', 'anime-meta label', metaParts.join(' · ') || 'Anime'));

        const genres = genresText(media, 3);
        if (genres) info.appendChild(element('p', 'anime-genres label', genres));

        link.append(poster, info);
        card.appendChild(link);
        return card;
    }

    global.AnimeService = {
        getHomeSections,
        browse,
        getAnimeDetail,
        getGenres,
        errorMessage(error) {
            if (!error) return 'Terjadi kesalahan tidak diketahui.';
            return error.message || 'Terjadi kesalahan tidak diketahui.';
        },
        mainTitle,
        altTitle,
        posterUrl,
        bannerUrl,
        score,
        scoreText,
        statusLabel,
        statusCode,
        formatLabel,
        seasonLabel,
        sourceLabel,
        yearOf,
        genresText,
        episodeText,
        countdown,
        cleanDescription,
        dateText,
        element,
        buildAnimeCard,
    };
})(window);
