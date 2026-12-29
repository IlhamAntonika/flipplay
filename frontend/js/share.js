// Halaman publik pembuka tautan berbagi (tanpa login): share.html?token=...
(function () {
    'use strict';

    const el = (id) => document.getElementById(id);

    function typeLabel(type) {
        if (!type) return 'Media';
        return type.charAt(0).toUpperCase() + type.slice(1);
    }

    function setState(state, message = '') {
        const loading = el('share-loading');
        const error = el('share-error');
        const content = el('share-content');
        if (loading) loading.hidden = state !== 'loading';
        if (error) error.hidden = state !== 'error';
        if (content) content.hidden = state !== 'ready';
        if (state === 'error' && el('share-error-text')) el('share-error-text').textContent = message;
    }

    function buildPosterFallback(media) {
        const fallback = document.createElement('div');
        fallback.className = 'poster-fallback';
        const type = document.createElement('span');
        type.className = 'poster-fallback-type label';
        type.textContent = typeLabel(media.type);
        const initial = document.createElement('strong');
        initial.textContent = (media.title || '?').charAt(0).toUpperCase();
        fallback.append(type, initial);
        return fallback;
    }

    function render(media) {
        document.title = `${media.title || 'Media'} — FlipPlay`;

        const thumbWrap = el('share-media');
        if (thumbWrap) {
            if (media.thumbnail_url) {
                const img = document.createElement('img');
                img.id = 'share-thumb';
                img.alt = `Poster ${media.title || 'media'}`;
                img.src = media.thumbnail_url;
                img.addEventListener('error', () => {
                    img.remove();
                    thumbWrap.prepend(buildPosterFallback(media));
                });
                thumbWrap.appendChild(img);
            } else {
                thumbWrap.appendChild(buildPosterFallback(media));
            }
        }
        if (el('share-badge')) el('share-badge').textContent = typeLabel(media.type);
        if (el('share-title')) el('share-title').textContent = media.title || 'Tanpa judul';
        if (el('share-meta')) {
            el('share-meta').textContent = [media.genre, media.release_year].filter(Boolean).join(' \u2022 ') || 'Media FlipPlay';
        }
        if (el('share-desc')) el('share-desc').textContent = media.description || 'Tidak ada deskripsi.';
        setState('ready');
    }

    async function load() {
        const token = new URLSearchParams(location.search).get('token');
        if (!token) {
            setState('error', 'Token tautan tidak ditemukan pada URL.');
            return;
        }
        setState('loading');
        try {
            const result = await apiFetch(`/links/${encodeURIComponent(token)}`);
            render(getResourceData(result));
        } catch (error) {
            const message = error.status === 410
                ? 'Tautan sudah kedaluwarsa dan tidak bisa dibuka lagi.'
                : error.status === 404
                    ? 'Tautan tidak ditemukan atau sudah dicabut.'
                    : (error.message || 'Tautan tidak dapat dibuka.');
            setState('error', message);
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        if (el('share-content')) load();
    });
})();
