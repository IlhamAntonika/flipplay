// Halaman Tautan Saya: buat, lihat, dan cabut tautan berbagi media FlipPlay.
(function () {
    'use strict';

    const el = (id) => document.getElementById(id);
    let linkItems = [];

    function requireLogin() {
        if (!localStorage.getItem('token')) {
            sessionStorage.setItem('flashMessage', 'Silakan login untuk mengelola tautan berbagi Anda.');
            window.location.href = 'login.html';
            return false;
        }
        return true;
    }

    function formatDate(iso) {
        if (!iso) return '—';
        const date = new Date(iso);
        if (Number.isNaN(date.getTime())) return '—';
        return date.toLocaleString('id-ID', {
            day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
        });
    }

    function shareUrl(token) {
        return new URL(`share.html?token=${encodeURIComponent(token)}`, window.location.href).href;
    }

    function typeLabel(type) {
        if (!type) return 'Media';
        return type.charAt(0).toUpperCase() + type.slice(1);
    }

    async function loadMediaOptions() {
        const select = el('link-media');
        if (!select) return;
        select.replaceChildren(new Option('Memuat media...', ''));
        try {
            const all = [];
            let page = 1;
            let lastPage = 1;
            do {
                const result = await apiFetch(`/media?page=${page}`);
                const items = getResourceData(result) || [];
                all.push(...items);
                lastPage = result.meta?.last_page || 1;
                page += 1;
            } while (page <= lastPage && page <= 10);

            select.replaceChildren(new Option('Pilih media', ''));
            all.forEach((media) => {
                const option = new Option(`${media.title} (${typeLabel(media.type)})`, media.id);
                select.appendChild(option);
            });
        } catch (error) {
            select.replaceChildren(new Option('Gagal memuat media', ''));
            flipToast(error.message || 'Gagal memuat daftar media.', 'error');
        }
    }

    function renderLinks() {
        const list = el('links-list');
        const status = el('links-status');
        const count = el('links-count');
        if (!list) return;

        if (count) count.textContent = `${linkItems.length} tautan`;
        list.replaceChildren();

        if (!linkItems.length) {
            if (status) status.textContent = '';
            const empty = document.createElement('div');
            empty.className = 'empty-state';
            const heading = document.createElement('strong');
            heading.textContent = 'Belum ada tautan';
            const text = document.createElement('p');
            text.textContent = 'Pilih media pada form di samping lalu tekan "Buat Tautan".';
            empty.append(heading, text);
            list.appendChild(empty);
            return;
        }

        if (status) status.textContent = '';
        linkItems.forEach((link) => list.appendChild(renderLinkRow(link)));
    }

    function renderLinkRow(link) {
        const row = document.createElement('article');
        row.className = 'creator-item';
        row.dataset.id = link.id;

        const thumb = document.createElement('div');
        thumb.className = 'creator-thumb';
        if (link.media?.thumbnail_url) {
            const img = document.createElement('img');
            img.src = link.media.thumbnail_url;
            img.alt = `Poster ${link.media.title || 'media'}`;
            img.loading = 'lazy';
            img.addEventListener('error', () => { img.remove(); thumb.textContent = (link.media.title || '?').charAt(0).toUpperCase(); });
            thumb.appendChild(img);
        } else {
            thumb.textContent = (link.media?.title || '?').charAt(0).toUpperCase();
        }
        row.appendChild(thumb);

        const info = document.createElement('div');
        info.className = 'item-info';

        const title = document.createElement('h3');
        title.textContent = link.media?.title || 'Media terhapus';

        const meta = document.createElement('p');
        meta.className = 'item-meta';
        meta.textContent = [
            typeLabel(link.media?.type),
            `Kedaluwarsa ${formatDate(link.expires_at)}`,
        ].filter(Boolean).join(' \u2022 ');

        const statusBadge = document.createElement('span');
        statusBadge.className = `status-pill label ${link.is_expired ? 'status-hiatus' : 'status-releasing'}`;
        statusBadge.textContent = link.is_expired ? 'Kedaluwarsa' : 'Aktif';

        const tokenLine = document.createElement('p');
        tokenLine.className = 'card-desc';
        tokenLine.textContent = `Token: ${link.token}`;
        tokenLine.style.wordBreak = 'break-all';

        info.append(title, meta, statusBadge, tokenLine);

        const actions = document.createElement('div');
        actions.className = 'actions';

        const open = document.createElement('a');
        open.className = 'btn btn--ghost btn--sm';
        open.textContent = 'Buka';
        open.href = shareUrl(link.token);
        open.target = '_blank';
        open.rel = 'noopener';

        const copy = document.createElement('button');
        copy.type = 'button';
        copy.className = 'btn btn--ghost btn--sm';
        copy.textContent = 'Salin';
        copy.addEventListener('click', () => copyToken(link, copy));

        const revoke = document.createElement('button');
        revoke.type = 'button';
        revoke.className = 'btn btn--danger btn--sm';
        revoke.textContent = 'Cabut';
        revoke.addEventListener('click', () => revokeLink(link, revoke));

        actions.append(open, copy, revoke);
        row.append(info, actions);
        return row;
    }

    async function copyToken(link, button) {
        try {
            await navigator.clipboard.writeText(shareUrl(link.token));
            flipToast('Tautan disalin ke clipboard.', 'success');
        } catch (_) {
            const text = shareUrl(link.token);
            window.prompt('Salin tautan (Ctrl+C):', text);
        }
    }

    async function loadLinks() {
        const status = el('links-status');
        const list = el('links-list');
        if (!list) return;
        if (status) status.textContent = 'Memuat tautan...';
        list.setAttribute('aria-busy', 'true');
        try {
            const result = await apiFetch('/links');
            linkItems = getResourceData(result) || [];
            renderLinks();
        } catch (error) {
            if (status) status.textContent = `Gagal memuat tautan: ${error.message}`;
            linkItems = [];
            renderLinks();
        } finally {
            list.removeAttribute('aria-busy');
        }
    }

    async function createLink(event) {
        event.preventDefault();
        const form = event.currentTarget;
        const button = el('submit-button');
        const errorEl = el('form-error');
        clearValidationErrors(form);
        errorEl.textContent = '';
        const mediaId = form.elements.media_id.value;
        if (!mediaId) {
            errorEl.textContent = 'Pilih media terlebih dahulu.';
            return;
        }
        button.disabled = true;
        button.textContent = 'Membuat...';
        try {
            const result = await apiFetch('/links', {
                method: 'POST',
                body: JSON.stringify({ media_id: Number(mediaId) }),
            });
            const link = getResourceData(result);
            el('created-box').hidden = false;
            el('created-url').textContent = shareUrl(link.token);
            el('open-created').href = shareUrl(link.token);
            flipToast('Tautan berhasil dibuat.', 'success');
            form.reset();
            await loadLinks();
        } catch (error) {
            if (error.status === 422) showValidationErrors(form, error.body?.errors);
            else errorEl.textContent = error.message;
            flipToast(errorEl.textContent || 'Gagal membuat tautan.', 'error');
        } finally {
            button.disabled = false;
            button.textContent = 'Buat Tautan';
        }
    }

    async function revokeLink(link, button) {
        if (!confirm('Cabut tautan ini? Tautan tidak akan bisa dibuka lagi.')) return;
        button.disabled = true;
        try {
            await apiFetch(`/links/${link.id}`, { method: 'DELETE' });
            flipToast('Tautan berhasil dicabut.', 'info');
            await loadLinks();
        } catch (error) {
            flipToast(error.message || 'Gagal mencabut tautan.', 'error');
            button.disabled = false;
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        if (!el('links-list')) return;
        if (!requireLogin()) return;
        el('link-form')?.addEventListener('submit', createLink);
        el('refresh-links')?.addEventListener('click', loadLinks);
        el('copy-link')?.addEventListener('click', () => {
            const url = el('created-url')?.textContent;
            if (url) navigator.clipboard?.writeText(url).then(() => flipToast('Tautan disalin.', 'success')).catch(() => {});
        });
        loadMediaOptions();
        loadLinks();
    });
})();
