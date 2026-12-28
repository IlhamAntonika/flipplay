let editingMediaId = null;
let creatorPage = 1;
let creatorLastPage = 1;

function formatType(type) {
    if (!type) return 'Media';
    return type.charAt(0).toUpperCase() + type.slice(1);
}

function requireCreator() {
    const token = localStorage.getItem('token');
    const role = localStorage.getItem('userRole');
    if (!token || role !== 'creator') {
        sessionStorage.setItem('flashMessage', !token
            ? 'Silakan login sebagai creator untuk membuka Creator Studio.'
            : 'Akses ditolak. Halaman ini hanya untuk creator.');
        window.location.href = 'login.html';
        return false;
    }
    return true;
}

function updateStats(items = [], meta = null) {
    const total = document.getElementById('stat-total');
    const shown = document.getElementById('stat-page');
    const collections = document.getElementById('stat-collections');

    if (total) total.textContent = String(meta?.total ?? items.length);
    if (shown) shown.textContent = String(items.length);
    if (collections) {
        collections.textContent = String(
            items.reduce((sum, item) => sum + (Number(item.collections_count) || 0), 0)
        );
    }
}

function creatorThumbFallback(media) {
    const fallback = document.createElement('div');
    fallback.className = 'creator-thumb-fallback';
    fallback.textContent = (media.title || '?').trim().charAt(0).toUpperCase() || '?';
    return fallback;
}

function buildCreatorThumb(media) {
    const wrap = document.createElement('div');
    wrap.className = 'creator-thumb';
    if (media.thumbnail_url) {
        const img = document.createElement('img');
        img.src = media.thumbnail_url;
        img.alt = `Thumbnail ${media.title || 'konten'}`;
        img.loading = 'lazy';
        img.addEventListener('error', () => {
            img.remove();
            wrap.appendChild(creatorThumbFallback(media));
        });
        wrap.appendChild(img);
    } else {
        wrap.appendChild(creatorThumbFallback(media));
    }
    return wrap;
}

function renderCreatorItem(media) {
    const item = document.createElement('article');
    item.className = 'creator-item';
    item.appendChild(buildCreatorThumb(media));

    const info = document.createElement('div');
    info.className = 'item-info';

    const title = document.createElement('h3');
    title.textContent = media.title || 'Tanpa judul';

    const meta = document.createElement('p');
    meta.className = 'item-meta';
    meta.textContent = [
        formatType(media.type),
        media.genre,
        media.release_year ? String(media.release_year) : null,
        `${Number(media.collections_count) || 0} koleksi`,
    ].filter(Boolean).join(' \u2022 ');

    const description = document.createElement('p');
    description.className = 'item-desc';
    description.textContent = media.description || 'Belum ada deskripsi.';

    info.append(title, meta, description);

    const actions = document.createElement('div');
    actions.className = 'actions';

    const edit = document.createElement('button');
    edit.className = 'btn btn--ghost btn--sm';
    edit.textContent = 'Edit';
    edit.type = 'button';
    edit.addEventListener('click', () => fillEditForm(media));

    const remove = document.createElement('button');
    remove.className = 'btn btn--danger btn--sm';
    remove.textContent = 'Hapus';
    remove.type = 'button';
    remove.addEventListener('click', () => deleteMedia(media.id));

    actions.append(edit, remove);
    item.append(info, actions);
    return item;
}

function renderCreatorSkeletons(count = 3) {
    const nodes = [];
    for (let i = 0; i < count; i += 1) {
        const item = document.createElement('article');
        item.className = 'creator-item skeleton';
        const thumb = document.createElement('div');
        thumb.className = 'creator-thumb';
        const info = document.createElement('div');
        info.className = 'item-info';
        const line = document.createElement('div');
        line.className = 'sk-line sk-line--lg';
        const line2 = document.createElement('div');
        line2.className = 'sk-line sk-line--sm sk-gap';
        info.append(line, line2);
        item.append(thumb, info);
        nodes.push(item);
    }
    return nodes;
}

function renderCreatorPagination(meta) {
    const container = document.getElementById('creator-pagination');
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
                loadCreatorMedia(page);
                document.getElementById('creator-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

async function loadCreatorMedia(page = creatorPage) {
    const status = document.getElementById('creator-status');
    const list = document.getElementById('creator-list');
    if (!status || !list) return;

    creatorPage = Math.max(1, Number(page) || 1);
    status.textContent = 'Memuat konten...';
    list.setAttribute('aria-busy', 'true');
    list.replaceChildren(...renderCreatorSkeletons(3));

    try {
        const result = await apiFetch(`/creator/media?page=${creatorPage}`);
        const items = getResourceData(result) || [];
        creatorLastPage = result.meta?.last_page || 1;
        // Jika halaman saat ini kosong (mis. setelah hapus), mundur ke halaman sebelumnya.
        if (!items.length && creatorPage > 1 && creatorLastPage >= 1) {
            list.removeAttribute('aria-busy');
            await loadCreatorMedia(Math.min(creatorLastPage, creatorPage - 1));
            return;
        }
        updateStats(items, result.meta || null);
        status.textContent = items.length ? '' : 'Belum ada konten. Tambahkan konten pertama lewat form.';
        list.replaceChildren();

        if (items.length) {
            items.forEach((media) => list.appendChild(renderCreatorItem(media)));
        } else {
            const empty = document.createElement('div');
            empty.className = 'empty-state';
            const heading = document.createElement('strong');
            heading.textContent = 'Konten masih kosong';
            const text = document.createElement('p');
            text.textContent = 'Isi form Tambah Konten untuk mulai mengisi katalog FlipPlay.';
            empty.append(heading, text);
            list.appendChild(empty);
        }
        renderCreatorPagination(result.meta || null);
    } catch (error) {
        updateStats([], null);
        list.replaceChildren();
        renderCreatorPagination(null);
        if (error.status === 403) status.textContent = 'Akses ditolak. Akun ini bukan creator.';
        else status.textContent = `Gagal memuat Creator Studio: ${error.message}`;
    } finally {
        list.removeAttribute('aria-busy');
    }
}

function fillEditForm(media) {
    editingMediaId = media.id;
    const form = document.getElementById('media-form');
    ['title', 'type', 'genre', 'release_year', 'description'].forEach((key) => {
        form.elements[key].value = media[key] ?? '';
    });
    document.getElementById('form-title').textContent = 'Ubah Konten';
    document.getElementById('submit-button').textContent = 'Simpan Perubahan';
    document.getElementById('cancel-edit').classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetMediaForm() {
    editingMediaId = null;
    const form = document.getElementById('media-form');
    form.reset();
    clearValidationErrors(form);
    document.getElementById('form-error').textContent = '';
    document.getElementById('form-title').textContent = 'Tambah Konten';
    document.getElementById('submit-button').textContent = 'Simpan Konten';
    document.getElementById('cancel-edit').classList.add('hidden');
}

async function saveMedia(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const button = document.getElementById('submit-button');
    const errorEl = document.getElementById('form-error');
    const data = new FormData(form);
    const wasEditing = Boolean(editingMediaId);

    clearValidationErrors(form);
    errorEl.textContent = '';
    button.disabled = true;
    button.textContent = 'Menyimpan...';

    try {
        if (wasEditing) {
            // Laravel/PHP membaca multipart melalui POST; _method melakukan method spoofing PATCH.
            data.append('_method', 'PATCH');
            await apiFetch(`/creator/media/${editingMediaId}`, { method: 'POST', body: data });
        } else {
            await apiFetch('/creator/media', { method: 'POST', body: data });
        }
        resetMediaForm();
        flipToast(wasEditing ? 'Konten berhasil diperbarui.' : 'Konten berhasil ditambahkan.', 'success');
        if (wasEditing) {
            await loadCreatorMedia(creatorPage);
        } else {
            // Konten baru berada di halaman terakhir (urut ID); muat dulu halaman 1 untuk membaca meta, lalu ke halaman terakhir.
            await loadCreatorMedia(1);
            if (creatorLastPage > 1) await loadCreatorMedia(creatorLastPage);
        }
    } catch (error) {
        if (error.status === 422) showValidationErrors(form, error.body?.errors);
        else if (error.status === 403) errorEl.textContent = 'Akses ditolak. Hanya creator yang dapat mengelola konten.';
        else errorEl.textContent = error.message;
        flipToast(error.status === 422 ? 'Periksa kembali isian form.' : (errorEl.textContent || error.message), 'error');
    } finally {
        button.disabled = false;
        button.textContent = editingMediaId ? 'Simpan Perubahan' : 'Simpan Konten';
    }
}

async function deleteMedia(id) {
    if (!confirm('Yakin ingin menghapus konten ini? Tindakan ini tidak dapat dibatalkan.')) return;
    try {
        await apiFetch(`/creator/media/${id}`, { method: 'DELETE' });
        flipToast('Konten berhasil dihapus.', 'success');
        await loadCreatorMedia(creatorPage);
    } catch (error) {
        const status = document.getElementById('creator-status');
        status.textContent = error.status === 403
            ? 'Akses ditolak. Hanya creator yang dapat menghapus konten.'
            : `Gagal menghapus: ${error.message}`;
        flipToast(status.textContent, 'error');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    if (!requireCreator()) return;
    document.getElementById('media-form').addEventListener('submit', saveMedia);
    document.getElementById('cancel-edit').addEventListener('click', resetMediaForm);
    document.getElementById('refresh-creator').addEventListener('click', () => loadCreatorMedia(creatorPage));
    loadCreatorMedia();
});
