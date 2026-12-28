// Halaman detail Anime (anime.html?id=...): memuat detail dari AniList + rekomendasi.
(function () {
    'use strict';

    const S = AnimeService;
    const el = (id) => document.getElementById(id);
    let currentId = null;

    function setState(state, message = '') {
        const loading = el('detail-loading');
        const error = el('detail-error');
        const content = el('detail-content');
        if (loading) loading.hidden = state !== 'loading';
        if (error) error.hidden = state !== 'error';
        if (content) content.hidden = state !== 'ready';
        if (state === 'error' && el('detail-error-message')) el('detail-error-message').textContent = message;
    }

    function addFact(list, label, value) {
        if (value === null || value === undefined || value === '') return;
        const row = S.element('div', 'fact-row');
        row.appendChild(S.element('dt', 'label', label));
        row.appendChild(S.element('dd', '', value));
        list.appendChild(row);
    }

    function renderDetail(media) {
        const title = S.mainTitle(media.title);
        document.title = `${title} — FlipPlay`;

        const banner = el('detail-banner');
        if (banner) {
            const src = S.bannerUrl(media) || S.posterUrl(media);
            banner.onload = () => banner.classList.add('is-loaded');
            banner.onerror = () => banner.classList.remove('is-loaded');
            if (src) {
                banner.src = src;
                banner.alt = `Backdrop ${title}`;
            }
        }
        const poster = el('detail-poster');
        if (poster) {
            poster.src = S.posterUrl(media) || '';
            poster.alt = `Poster ${title}`;
            poster.onerror = () => poster.classList.add('is-broken');
        }

        if (el('detail-eyebrow')) {
            el('detail-eyebrow').textContent = [
                'ANIME',
                S.formatLabel(media.format),
                S.yearOf(media),
            ].filter(Boolean).join(' · ');
        }
        if (el('detail-title')) el('detail-title').textContent = title;
        if (el('detail-alt')) el('detail-alt').textContent = S.altTitle(media.title);

        const scoreline = el('detail-scoreline');
        if (scoreline) {
            scoreline.replaceChildren();
            const score = S.element('span', 'score-block');
            score.id = 'detail-score';
            score.appendChild(S.element('span', 'score-value', `★ ${S.scoreText(media)}`));
            score.appendChild(S.element('span', 'label', 'RATING / 100'));
            scoreline.appendChild(score);
            const status = S.statusLabel(media.status);
            if (status) {
                const statusBadge = S.element('span', `status-pill label status-${S.statusCode(media.status)}`, status);
                scoreline.appendChild(statusBadge);
            }
            if (media.popularity) {
                const pop = S.element('span', 'status-pill label');
                pop.textContent = `${Number(media.popularity).toLocaleString('id-ID')} POPULARITAS`;
                scoreline.appendChild(pop);
            }
        }

        const genres = el('detail-genres');
        if (genres) {
            genres.replaceChildren();
            (media.genres || []).forEach((genre) => {
                const chip = S.element('a', 'genre-chip label', genre);
                chip.href = `index.html?genre=${encodeURIComponent(genre)}#anime-catalog`;
                genres.appendChild(chip);
            });
        }

        const trailer = el('detail-trailer');
        if (trailer) {
            const youtube = media.trailer?.site === 'youtube' && media.trailer.id;
            if (youtube) {
                trailer.hidden = false;
                trailer.href = `https://www.youtube.com/watch?v=${encodeURIComponent(media.trailer.id)}`;
            } else {
                trailer.hidden = true;
            }
        }
        const site = el('detail-site');
        if (site) {
            if (media.siteUrl) {
                site.hidden = false;
                site.href = media.siteUrl;
            } else {
                site.hidden = true;
            }
        }

        if (el('detail-synopsis')) {
            el('detail-synopsis').textContent = S.cleanDescription(media.description)
                || 'Sinopsis belum tersedia untuk anime ini.';
        }

        const facts = el('detail-facts');
        if (facts) {
            facts.replaceChildren();
            const scoreValue = S.score(media);
            addFact(facts, 'Rating', scoreValue !== null
                ? `${scoreValue} / 100${media.meanScore ? ` (mean ${Math.round(media.meanScore)})` : ''}`
                : 'Belum ada rating');
            addFact(facts, 'Status', S.statusLabel(media.status));
            addFact(facts, 'Episode', media.episodes ? `${media.episodes} episode` : (media.nextAiringEpisode ? `Sedang tayang (ep ${media.nextAiringEpisode.episode})` : ''));
            addFact(facts, 'Durasi', media.duration ? `${media.duration} menit / episode` : '');
            addFact(facts, 'Musim', S.seasonLabel(media.season, media.seasonYear));
            addFact(facts, 'Format', S.formatLabel(media.format));
            addFact(facts, 'Sumber', S.sourceLabel(media.source));
            const studios = (media.studios?.nodes || []).map((studio) => studio.name).filter(Boolean);
            addFact(facts, 'Studio', studios.join(', '));
            addFact(facts, 'Tayang', S.dateText(media.startDate));
            addFact(facts, 'Selesai', S.dateText(media.endDate));
            addFact(facts, 'Popularitas', media.popularity ? Number(media.popularity).toLocaleString('id-ID') : '');
            if (media.nextAiringEpisode) {
                addFact(facts, 'Episode berikutnya', `Ep ${media.nextAiringEpisode.episode} · ${S.countdown(media.nextAiringEpisode.airingAt)}`);
            }
        }

        const recommendations = el('detail-recommendations');
        const recSection = el('detail-recs');
        if (recommendations && recSection) {
            recommendations.replaceChildren();
            const items = Array.isArray(media.recommendations) ? media.recommendations : [];
            if (items.length) {
                recSection.hidden = false;
                items.forEach((item) => recommendations.appendChild(S.buildAnimeCard(item, { reveal: true })));
                flipReveal(recommendations);
            } else {
                recSection.hidden = true;
            }
        }

        setState('ready');
        window.scrollTo({ top: 0 });
    }

    async function loadDetail(id) {
        currentId = id;
        setState('loading');
        try {
            const media = await S.getAnimeDetail(id);
            if (currentId !== id) return;
            renderDetail(media);
        } catch (error) {
            if (currentId !== id) return;
            const message = error.code === 'NOT_FOUND'
                ? 'Anime tidak ditemukan di AniList. Mungkin ID salah atau judul sudah dihapus.'
                : S.errorMessage(error);
            setState('error', message);
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        if (!el('detail-content')) return;
        const id = Number(new URLSearchParams(location.search).get('id'));
        el('detail-retry')?.addEventListener('click', () => loadDetail(id));
        if (!Number.isInteger(id) || id <= 0) {
            setState('error', 'ID anime tidak valid. Buka halaman ini dari salah satu kartu anime.');
            return;
        }
        loadDetail(id);
    });
})();
