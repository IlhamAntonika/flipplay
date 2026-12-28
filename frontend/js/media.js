// Katalog internal FlipPlay (Laravel `/api/media`) + tombol koleksi pengguna.
// Terpisah dari katalog Anime eksternal (animeService.js) agar kedua sumber data tidak saling merusak.

const libraryState = {
    page: 1,
    search: '',
    collectionIds: new Set(),
    userId: null,
};

function formatMediaType(type) {
    if (!type) return 'Media';
    return type.charAt(0).toUpperCase() + type.slice(1);
}

function buildMediaPosterFallback(media) {
    const fallback = document.createElement('div');
    fallback.className = 'poster-fallback';
    const type = document.createElement('span');
    type.className = 'poster-fallback-type label';
    type.textContent = formatMediaType(media.type);
    const initial = document.createElement('strong');
    initial.textContent = (media.title || '?').trim().charAt(0).toUpperCase() || '?';
    const genre = document.createElement('span');
    genre.className = 'poster-fallback-genre label';
    genre.textContent = media.genre || 'FlipPlay';
    fallback.append(type, initial, genre);
    return fallback;
}

function buildMediaPoster(media) {
    const poster = document.createElement('div');
    poster.className = 'poster';
    if (media.thumbnail_url) {
        const img = document.createElement('img');
        img.src = media.thumbnail_url;
        img.alt = `Poster ${media.title || 'konten'}`;
        img.loading = 'lazy';
        img.addEventListener('error', () => {
            img.remove();
            poster.prepend(buildMediaPosterFallback(media));
        });
        poster.appendChild(img);
    } else {
        poster.appendChild(buildMediaPosterFallback(media));
    }
    return poster;
}

function syncCollectionButton(button, mediaId) {
    const saved = libraryState.collectionIds.has(mediaId);
    button.textContent = saved ? '\u2713 Tersimpan' : '\uff0b Koleksi';
    button.classList.toggle('is-saved', saved);
    button.setAttribute('aria-pressed', String(saved));
    button.title = saved ? 'Hapus dari koleksi' : 'Tambahkan ke koleksi';
}

async function toggleLibraryCollection(media, button) {
    if (!localStorage.getItem('token')) {
        window.location.href = 'login.html';
        return;
    }
    button.disabled = true;
    try {
        const userId = libraryState.userId || await getCurrentUserId();
        libraryState.userId = userId;
        if (libraryState.collectionIds.has(media.id)) {
            await apiFetch(`/users/${userId}/collection/${media.id}`, { method: 'DELETE' });
            libraryState.collectionIds.delete(media.id);
            flipToast(`"${media.title}" dihapus dari koleksi.`, 'info');
        } else {
            try {
                await apiFetch(`/users/${userId}/collection`, {
                    method: 'POST',
                    body: JSON.stringify({ media_id: media.id }),
                });
            } catch (error) {
                if (error.status !== 409) throw error;
            }
            libraryState.collectionIds.add(media.id);
            flipToast(`"${media.title}" ditambahkan ke koleksi.`, 'success');
        }
        syncCollectionButton(button, media.id);
    } catch (error) {
        flipToast(error.message || 'Gagal memperbarui koleksi.', 'error');
    } finally {
        button.disabled = false;
    }
}

function makeMediaCard(media) {
    const card = document.createElement('article');
    card.className = 'media-card';
    card.setAttribute('data-reveal', '');

    const poster = buildMediaPoster(media);
    const badge = document.createElement('span');
    badge.className = 'card-badge label';
    badge.textContent = formatMediaType(media.type);
    poster.appendChild(badge);
    card.appendChild(poster);

    const body = document.createElement('div');
    body.className = 'card-body';

    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = media.title || 'Tanpa judul';

    const meta = document.createElement('p');
    meta.className = 'card-meta label';
    meta.textContent = [media.genre, media.release_year].filter(Boolean).join(' \u2022 ') || 'Tanpa genre';

    const description = document.createElement('p');
    description.className = 'card-desc';
    description.textContent = media.description || 'Belum ada deskripsi.';

    const foot = document.createElement('div');
    foot.className = 'card-foot';

    const collections = document.createElement('span');
    collections.className = 'card-collections label';
    collections.textContent = `${Number(media.collections_count) || 0} koleksi`;

    const action = document.createElement('button');
    action.type = 'button';
    if (localStorage.getItem('token')) {
        action.className = 'btn btn--ghost btn--sm collection-toggle';
        syncCollectionButton(action, media.id);
        action.addEventListener('click', () => toggleLibraryCollection(media, action));
    } else {
        action.className = 'btn btn--ghost btn--sm';
        action.textContent = 'Masuk untuk koleksi';
        action.addEventListener('click', () => { window.location.href = 'login.html'; });
    }

    foot.append(collections, action);
    body.append(title, meta, description, foot);
    card.appendChild(body);
    return card;
}

function makeMediaSkeletonCard() {
    const card = document.createElement('article');
    card.className = 'media-card skeleton';
    const poster = document.createElement('div');
    poster.className = 'poster';
    const body = document.createElement('div');
    body.className = 'card-body';
    ['sk-line--sm', 'sk-line--lg', 'sk-line', 'sk-line--sm'].forEach((modifier) => {
        const line = document.createElement('div');
        line.className = `sk-line ${modifier}`;
        body.appendChild(line);
    });
    card.append(poster, body);
    return card;
}

function makeMediaEmptyState(title, message) {
    const box = document.createElement('div');
    box.className = 'empty-state';
    const heading = document.createElement('strong');
    heading.textContent = title;
    const text = document.createElement('p');
    text.textContent = message;
    box.append(heading, text);
    return box;
}

function renderMediaPagination(meta) {
    const container = document.getElementById('pagination');
    if (!container) return;
    container.replaceChildren();
    if (!meta || !meta.last_page || meta.last_page <= 1) return;

    const makeButton = (label, page, disabled) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn btn--ghost btn--sm';
        button.textContent = label;
        button.disabled = disabled;
        if (!disabled) {
            button.addEventListener('click', () => {
                getLibraryMedia(page, libraryState.search);
                document.getElementById('library')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
        }
        return button;
    };

    const info = document.createElement('span');
    info.className = 'pagination-info label';
    info.textContent = `Halaman ${meta.current_page} dari ${meta.last_page}`;

    container.append(
        makeButton('Sebelumnya', meta.current_page - 1, meta.current_page <= 1),
        info,
        makeButton('Berikutnya', meta.current_page + 1, meta.current_page >= meta.last_page)
    );
}

async function getLibraryMedia(page = 1, search = libraryState.search) {
    libraryState.page = page;
    libraryState.search = search;

    const status = document.getElementById('status-message');
    const list = document.getElementById('media-list');
    const count = document.getElementById('catalog-count');
    if (!status || !list) return;

    status.textContent = 'Memuat katalog FlipPlay...';
    renderMediaPagination(null);
    list.setAttribute('aria-busy', 'true');
    list.replaceChildren(...Array.from({ length: 4 }, makeMediaSkeletonCard));

    try {
        const params = new URLSearchParams();
        params.set('page', String(page));
        if (search) params.set('search', search);

        const result = await apiFetch(`/media?${params.toString()}`);
        const items = getResourceData(result) || [];
        const total = result.meta?.total ?? items.length;

        if (count) {
            count.textContent = search
                ? `${total} hasil untuk \u201c${search}\u201d`
                : `${total} media tersedia`;
        }

        list.replaceChildren();
        if (!items.length) {
            status.textContent = search
                ? `Tidak ada media yang cocok dengan "${search}".`
                : 'Belum ada media yang tersedia.';
            list.appendChild(makeMediaEmptyState(
                search ? 'Pencarian tidak ditemukan' : 'Perpustakaan masih kosong',
                search
                    ? 'Coba kata kunci lain atau kosongkan pencarian.'
                    : 'Konten baru dari Creator Studio akan muncul di sini.'
            ));
        } else {
            status.textContent = '';
            items.forEach((item) => list.appendChild(makeMediaCard(item)));
            flipReveal(list);
        }

        renderMediaPagination(result.meta);
    } catch (error) {
        list.replaceChildren();
        status.textContent = `Gagal memuat katalog FlipPlay: ${error.message}`;
    } finally {
        list.removeAttribute('aria-busy');
    }
}

async function loadLibraryCollection() {
    if (!localStorage.getItem('token')) return;
    try {
        const userId = await getCurrentUserId();
        libraryState.userId = userId;
        const result = await apiFetch(`/users/${userId}/collection`);
        const user = getResourceData(result);
        const media = Array.isArray(user?.media) ? user.media : [];
        libraryState.collectionIds = new Set(media.map((item) => item.id));
    } catch (error) {
        console.warn('Koleksi tidak dapat dimuat:', error.message);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('search-form');
    const input = document.getElementById('search-input');

    if (form && input) {
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            getLibraryMedia(1, input.value.trim());
            document.getElementById('library')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    }

    document.getElementById('refresh-button')?.addEventListener('click', () => {
        loadLibraryCollection().finally(() => getLibraryMedia(libraryState.page, libraryState.search));
    });

    loadLibraryCollection().finally(() => getLibraryMedia(1, ''));
});
