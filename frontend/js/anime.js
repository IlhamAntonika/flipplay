// Beranda FlipPlay: deretan katalog AniList (trending/popular/top rated/airing/upcoming)
// serta eksplorasi anime dengan search, filter genre/status, sorting, dan pagination.
// Hero interaktif (reel 3D) ditangani terpisah oleh animeHero.js.
(function () {
    'use strict';

    const S = AnimeService;
    const state = {
        page: 1,
        search: '',
        genre: '',
        status: '',
        sort: 'POPULARITY_DESC',
        lastPage: 1,
        requestId: 0,
    };

    const el = (id) => document.getElementById(id);

    function skeletonCards(count) {
        const nodes = [];
        for (let i = 0; i < count; i += 1) {
            const card = S.element('article', 'anime-card skeleton');
            const poster = S.element('div', 'anime-poster');
            const info = S.element('div', 'anime-info');
            info.append(S.element('div', 'sk-line sk-line--lg'), S.element('div', 'sk-line sk-line--sm'));
            card.append(poster, info);
            nodes.push(card);
        }
        return nodes;
    }

    function showSectionError(containerId, message) {
        const container = el(containerId);
        if (!container) return;
        container.replaceChildren();
        const box = S.element('div', 'empty-state empty-state--error');
        box.appendChild(S.element('strong', '', 'Gagal memuat data AniList'));
        box.appendChild(S.element('p', '', message));
        const retry = S.element('button', 'btn btn--ghost btn--sm', 'Coba Lagi');
        retry.type = 'button';
        retry.addEventListener('click', loadHome);
        box.appendChild(retry);
        container.appendChild(box);
    }

    function renderHomeSections(data) {
        if (window.AnimeHero) window.AnimeHero.setData(data.trending);

        const trendingTrack = el('trending-track');
        if (trendingTrack) {
            trendingTrack.replaceChildren();
            data.trending.forEach((media, index) => {
                trendingTrack.appendChild(S.buildAnimeCard(media, { rank: index + 1, reveal: true }));
            });
        }

        populateGenres(data.genres);
        flipReveal();
    }

    async function loadHome() {
        if (window.AnimeHero) window.AnimeHero.setLoading();
        const trendingTrack = el('trending-track');
        if (trendingTrack) trendingTrack.replaceChildren(...skeletonCards(6));
        const status = el('home-status');
        if (status) status.textContent = 'Menghubungi AniList...';

        try {
            const data = await S.getHomeSections(12);
            if (!data.trending.length) {
                throw new Error('AniList tidak mengembalikan data anime.');
            }
            renderHomeSections(data);
            if (status) status.textContent = `Data anime langsung dari AniList · ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
        } catch (error) {
            const message = S.errorMessage(error);
            if (window.AnimeHero) window.AnimeHero.setError(message);
            showSectionError('trending-track', message);
            if (status) status.textContent = 'Gagal memuat data AniList.';
        }
    }

    function populateGenres(genres) {
        const select = el('anime-genre');
        if (select) {
            const current = state.genre || select.value;
            select.replaceChildren(new Option('Semua Genre', ''));
            (genres || []).forEach((genre) => select.appendChild(new Option(genre, genre)));
            select.value = genres.includes(current) ? current : '';
        }
        const chips = el('genre-chips');
        if (chips && !chips.dataset.ready) {
            chips.replaceChildren();
            (genres || []).forEach((genre) => {
                const chip = S.element('button', 'genre-chip label', genre);
                chip.type = 'button';
                chip.dataset.genre = genre;
                chips.appendChild(chip);
            });
            chips.dataset.ready = '1';
        }
        syncControls();
    }

    function syncControls() {
        const input = el('anime-search-input');
        if (input) input.value = state.search;
        const genre = el('anime-genre');
        if (genre) genre.value = state.genre;
        const status = el('anime-status');
        if (status) status.value = state.status;
        const sort = el('anime-sort');
        if (sort) sort.value = state.sort;
        document.querySelectorAll('.genre-chip').forEach((chip) => {
            if (!chip.dataset.genre) return;
            const active = Boolean(state.genre) && chip.dataset.genre === state.genre;
            chip.classList.toggle('is-active', active);
            chip.setAttribute('aria-pressed', String(active));
        });
    }

    function renderExplorePagination(pageInfo) {
        const container = el('anime-pagination');
        if (!container) return;
        container.replaceChildren();
        if (!pageInfo || pageInfo.lastPage <= 1) return;

        const makeButton = (label, page, disabled) => {
            const button = S.element('button', 'btn btn--ghost btn--sm', label);
            button.type = 'button';
            button.disabled = disabled;
            if (!disabled) {
                button.addEventListener('click', () => {
                    state.page = page;
                    browseAnime();
                    el('anime-catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                });
            }
            return button;
        };
        const info = S.element('span', 'pagination-info label', `Halaman ${pageInfo.currentPage} dari ${pageInfo.lastPage}`);
        container.append(
            makeButton('Sebelumnya', pageInfo.currentPage - 1, pageInfo.currentPage <= 1),
            info,
            makeButton('Berikutnya', pageInfo.currentPage + 1, !pageInfo.hasNextPage)
        );
    }

    function renderExploreEmpty(message) {
        const grid = el('anime-grid');
        if (!grid) return;
        grid.replaceChildren();
        const box = S.element('div', 'empty-state');
        box.appendChild(S.element('strong', '', 'Tidak ada anime yang cocok'));
        box.appendChild(S.element('p', '', message || 'Coba ubah kata kunci, genre, atau status filter.'));
        const reset = S.element('button', 'btn btn--ghost btn--sm', 'Reset Filter');
        reset.type = 'button';
        reset.addEventListener('click', resetExplore);
        box.appendChild(reset);
        grid.appendChild(box);
    }

    function renderExploreError(message) {
        const grid = el('anime-grid');
        if (!grid) return;
        grid.replaceChildren();
        const box = S.element('div', 'empty-state empty-state--error');
        box.appendChild(S.element('strong', '', 'Gagal memuat katalog anime'));
        box.appendChild(S.element('p', '', message));
        const retry = S.element('button', 'btn btn--ghost btn--sm', 'Coba Lagi');
        retry.type = 'button';
        retry.addEventListener('click', browseAnime);
        box.appendChild(retry);
        grid.appendChild(box);
    }

    function updateUrl() {
        const params = new URLSearchParams();
        if (state.search) params.set('q', state.search);
        if (state.genre) params.set('genre', state.genre);
        if (state.status) params.set('status', state.status);
        if (state.sort && state.sort !== 'POPULARITY_DESC') params.set('sort', state.sort);
        if (state.page > 1) params.set('page', String(state.page));
        const query = params.toString();
        try {
            history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}${location.hash}`);
        } catch (_) { /* abaikan environment tanpa history */ }
    }

    async function browseAnime() {
        const grid = el('anime-grid');
        const statusEl = el('anime-status-message');
        const countEl = el('anime-count');
        if (!grid) return;

        const requestId = ++state.requestId;
        grid.setAttribute('aria-busy', 'true');
        grid.replaceChildren(...skeletonCards(8));
        if (el('anime-pagination')) el('anime-pagination').replaceChildren();
        if (statusEl) statusEl.textContent = 'Memuat hasil...';
        if (countEl) countEl.textContent = 'Memuat...';

        try {
            const result = await S.browse({
                page: state.page,
                perPage: 12,
                search: state.search,
                genre: state.genre,
                status: state.status,
                sort: state.sort,
            });
            if (requestId !== state.requestId) return;

            state.page = result.pageInfo.currentPage;
            state.lastPage = result.pageInfo.lastPage;

            if (!result.items.length) {
                if (statusEl) statusEl.textContent = '';
                if (countEl) countEl.textContent = '0 anime ditemukan';
                renderExploreEmpty(state.search
                    ? `Tidak ada anime berjudul "${state.search}" untuk filter ini.`
                    : 'Coba longgarkan filter yang dipakai.');
            } else {
                grid.replaceChildren();
                result.items.forEach((media) => {
                    const options = { reveal: true };
                    if (state.status === 'RELEASING' && media.nextAiringEpisode) {
                        options.metaExtra = `Ep ${media.nextAiringEpisode.episode} · ${S.countdown(media.nextAiringEpisode.airingAt)}`;
                    }
                    grid.appendChild(S.buildAnimeCard(media, options));
                });
                if (statusEl) statusEl.textContent = '';
                if (countEl) {
                    // AniList membatasi total pencarian tanpa filter di 5000; tampilkan total hanya jika sudah terfilter.
                    const total = result.pageInfo.total;
                    const totalText = total > 0 && total < 5000 ? `${total.toLocaleString('id-ID')} anime · ` : '';
                    countEl.textContent = `${totalText}Halaman ${result.pageInfo.currentPage} dari ${result.pageInfo.lastPage}`;
                }
                flipReveal();
            }
            renderExplorePagination(result.pageInfo);
        } catch (error) {
            if (requestId !== state.requestId) return;
            if (statusEl) statusEl.textContent = '';
            if (countEl) countEl.textContent = 'Gagal memuat';
            renderExploreError(S.errorMessage(error));
            flipReveal();
        } finally {
            if (requestId === state.requestId) grid.removeAttribute('aria-busy');
        }
        updateUrl();
    }

    function applyState(patch, options = {}) {
        Object.assign(state, { page: 1 }, patch);
        syncControls();
        browseAnime();
        if (options.scroll) {
            el('anime-catalog')?.scrollIntoView({ behavior: options.smooth === false ? 'auto' : 'smooth', block: 'start' });
        }
    }

    function resetExplore() {
        applyState({ search: '', genre: '', status: '', sort: 'POPULARITY_DESC' });
    }

    function readInitialState() {
        const params = new URLSearchParams(location.search);
        const sortAllowed = ['POPULARITY_DESC', 'SCORE_DESC', 'TRENDING_DESC', 'START_DATE_DESC', 'TITLE_ROMAJI'];
        const statusAllowed = ['RELEASING', 'FINISHED', 'NOT_YET_RELEASED', 'HIATUS'];
        state.search = (params.get('q') || '').trim();
        state.genre = (params.get('genre') || '').trim();
        state.status = statusAllowed.includes(params.get('status')) ? params.get('status') : '';
        state.sort = sortAllowed.includes(params.get('sort')) ? params.get('sort') : 'POPULARITY_DESC';
        state.page = Math.max(1, Number(params.get('page')) || 1);
        syncControls();
    }

    function bindEvents() {
        const form = el('anime-search-form');
        form?.addEventListener('submit', (event) => {
            event.preventDefault();
            applyState({ search: (el('anime-search-input')?.value || '').trim() });
        });
        el('anime-genre')?.addEventListener('change', (event) => applyState({ genre: event.target.value }));
        el('anime-status')?.addEventListener('change', (event) => applyState({ status: event.target.value }));
        el('anime-sort')?.addEventListener('change', (event) => applyState({ sort: event.target.value }));
        el('anime-reset')?.addEventListener('click', resetExplore);

        document.addEventListener('click', (event) => {
            const chip = event.target.closest('.genre-chip[data-genre]');
            if (chip) {
                event.preventDefault();
                const genre = chip.dataset.genre;
                applyState({ genre: state.genre === genre ? '' : genre }, { scroll: true });
                return;
            }
            const exploreLink = event.target.closest('[data-explore-sort]');
            if (exploreLink) {
                event.preventDefault();
                applyState({
                    sort: exploreLink.dataset.exploreSort || 'POPULARITY_DESC',
                    status: exploreLink.dataset.exploreStatus || '',
                    search: '',
                    genre: '',
                }, { scroll: true });
            }
        });

        document.querySelectorAll('[data-rail-dir]').forEach((button) => {
            button.addEventListener('click', () => {
                const track = el(button.dataset.railTarget);
                if (!track) return;
                const step = Math.max(280, track.clientWidth * 0.8);
                track.scrollBy({ left: step * Number(button.dataset.railDir || 1), behavior: 'smooth' });
            });
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        if (!el('anime-grid') && !el('hero')) return;
        if (window.AnimeHero) {
            window.AnimeHero.init();
            window.AnimeHero.setRetry(loadHome);
        }
        readInitialState();
        bindEvents();
        loadHome();
        browseAnime();
    });
})();
