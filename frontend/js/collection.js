// Halaman Koleksi Saya: memakai endpoint koleksi Laravel yang sama (media_user many-to-many).
(function () {
    'use strict';

    const el = (id) => document.getElementById(id);
    let collectionItems = [];
    let userId = null;

    function requireLogin() {
        if (!localStorage.getItem('token')) {
            sessionStorage.setItem('flashMessage', 'Silakan login untuk melihat koleksi pribadi Anda.');
            window.location.href = 'login.html';
            return false;
        }
        return true;
    }

    function typeLabel(type) {
        if (!type) return 'Media';
        return type.charAt(0).toUpperCase() + type.slice(1);
    }

    function buildPoster(media) {
        const poster = document.createElement('div');
        poster.className = 'poster';
        if (media.thumbnail_url) {
            const img = document.createElement('img');
            img.src = media.thumbnail_url;
            img.alt = `Poster ${media.title || 'konten'}`;
            img.loading = 'lazy';
            img.addEventListener('error', () => {
                img.remove();
                poster.prepend(buildFallback(media));
            });
            poster.appendChild(img);
        } else {
            poster.appendChild(buildFallback(media));
        }
        const badge = document.createElement('span');
        badge.className = 'card-badge label';
        badge.textContent = typeLabel(media.type);
        poster.appendChild(badge);
        return poster;
    }

    function buildFallback(media) {
        const fallback = document.createElement('div');
        fallback.className = 'poster-fallback';
        const strong = document.createElement('strong');
        strong.textContent = (media.title || '?').trim().charAt(0).toUpperCase() || '?';
        const span = document.createElement('span');
        span.className = 'poster-fallback-genre label';
        span.textContent = media.genre || 'FlipPlay';
        fallback.append(strong, span);
        return fallback;
    }

    function makeCollectionCard(media) {
        const card = document.createElement('article');
        card.className = 'media-card';
        card.appendChild(buildPoster(media));

        const body = document.createElement('div');
        body.className = 'card-body';
        const title = document.createElement('h3');
        title.className = 'card-title';
        title.textContent = media.title || 'Tanpa judul';
        const meta = document.createElement('p');
        meta.className = 'card-meta label';
        meta.textContent = [media.genre, media.release_year].filter(Boolean).join(' \u2022 ') || 'Tanpa genre';
        const desc = document.createElement('p');
        desc.className = 'card-desc';
        desc.textContent = media.description || 'Belum ada deskripsi.';

        const foot = document.createElement('div');
        foot.className = 'card-foot';
        const count = document.createElement('span');
        count.className = 'card-collections label';
        count.textContent = `${Number(media.collections_count) || 0} koleksi`;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'btn btn--danger btn--sm';
        remove.textContent = 'Hapus';
        remove.addEventListener('click', () => removeFromCollection(media, remove));
        foot.append(count, remove);

        body.append(title, meta, desc, foot);
        card.appendChild(body);
        return card;
    }

    function renderSkeletons(count = 4) {
        const nodes = [];
        for (let i = 0; i < count; i += 1) {
            const card = document.createElement('article');
            card.className = 'media-card skeleton';
            const poster = document.createElement('div');
            poster.className = 'poster';
            const body = document.createElement('div');
            body.className = 'card-body';
            body.innerHTML = '<div class="sk-line sk-line--sm"></div><div class="sk-line sk-line--lg"></div><div class="sk-line"></div>';
            card.append(poster, body);
            nodes.push(card);
        }
        return nodes;
    }

    function renderCollection() {
        const list = el('collection-list');
        const status = el('collection-status');
        const count = el('collection-count');
        if (!list) return;

        if (count) count.textContent = `${collectionItems.length} media tersimpan`;
        list.replaceChildren();

        if (!collectionItems.length) {
            if (status) status.textContent = '';
            const empty = document.createElement('div');
            empty.className = 'empty-state';
            const heading = document.createElement('strong');
            heading.textContent = 'Koleksi masih kosong';
            const text = document.createElement('p');
            text.textContent = 'Buka perpustakaan FlipPlay dan tekan "Koleksi" pada media yang ingin disimpan.';
            const link = document.createElement('a');
            link.className = 'btn btn--sm';
            link.href = 'index.html#library';
            link.textContent = 'Jelajahi Library';
            empty.append(heading, text, link);
            list.appendChild(empty);
            return;
        }

        if (status) status.textContent = '';
        collectionItems.forEach((media) => list.appendChild(makeCollectionCard(media)));
    }

    async function removeFromCollection(media, button) {
        button.disabled = true;
        try {
            const id = userId || await getCurrentUserId();
            userId = id;
            await apiFetch(`/users/${id}/collection/${media.id}`, { method: 'DELETE' });
            collectionItems = collectionItems.filter((item) => item.id !== media.id);
            flipToast(`"${media.title}" dihapus dari koleksi.`, 'info');
            renderCollection();
        } catch (error) {
            button.disabled = false;
            flipToast(error.message || 'Gagal menghapus media dari koleksi.', 'error');
        }
    }

    async function loadCollection() {
        const status = el('collection-status');
        const list = el('collection-list');
        if (!list) return;
        if (status) status.textContent = 'Memuat koleksi...';
        list.setAttribute('aria-busy', 'true');
        list.replaceChildren(...renderSkeletons(4));
        try {
            userId = await getCurrentUserId();
            const result = await apiFetch(`/users/${userId}/collection`);
            const user = getResourceData(result);
            collectionItems = Array.isArray(user?.media) ? user.media : [];
            if (el('collection-user')) {
                el('collection-user').textContent = `${(user?.name || localStorage.getItem('userName') || 'Pengguna').toUpperCase()} · ${(user?.role || localStorage.getItem('userRole') || 'user').toUpperCase()}`;
            }
            renderCollection();
        } catch (error) {
            list.replaceChildren();
            if (status) status.textContent = `Gagal memuat koleksi: ${error.message}`;
            flipToast(error.message || 'Gagal memuat koleksi.', 'error');
        } finally {
            list.removeAttribute('aria-busy');
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        if (!el('collection-list')) return;
        if (!requireLogin()) return;
        el('collection-refresh')?.addEventListener('click', loadCollection);
        loadCollection();
    });
})();
