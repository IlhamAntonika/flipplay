// Hero "playhead" FlipPlay: reel poster 3D yang berputar mengikuti scroll (pinned),
// bereaksi terhadap gerakan kursor (tilt/parallax), drag, tombol, index list, dan auto-rotate (layar kecil).
// Data berasal dari AnimeService (AniList) — tidak ada data anime hardcoded.
(function () {
    'use strict';

    const S = AnimeService;
    const el = (id) => document.getElementById(id);
    const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const PIN_MIN_WIDTH = 901;

    const H = {
        items: [],
        active: 0,
        paused: false,
        heroVisible: true,
        autoTimer: null,
        retry: null,
        drag: { startY: null, dragged: false },
        bound: false,
        dust: null,
        pos: 0,
        target: 0,
        tilt: { x: 0, y: 0, tx: 0, ty: 0 },
        pin: { active: false, top: 0, distance: 0 },
        rafRunning: false,
    };

    function setState(state, message = '') {
        const hero = el('hero');
        if (!hero) return;
        hero.classList.remove('is-loading', 'is-ready', 'is-error');
        hero.classList.add(`is-${state}`);
        if (state === 'error' && el('hero-error-text')) {
            el('hero-error-text').textContent = message;
        }
    }

    function posterOrBanner(media) {
        return S.bannerUrl(media) || S.posterUrl(media);
    }

    function buildReel() {
        const reel = el('reel');
        if (!reel) return;
        reel.replaceChildren();

        H.items.forEach((media, index) => {
            const card = S.element('article', 'reel-card');
            card.dataset.index = String(index);

            const link = S.element('a', 'reel-link');
            link.href = `anime.html?id=${encodeURIComponent(media.id)}`;
            link.setAttribute('aria-label', `Lihat detail ${S.mainTitle(media.title)}`);

            const frame = S.element('div', 'reel-frame');
            const image = S.element('img');
            image.alt = `Backdrop ${S.mainTitle(media.title)}`;
            image.loading = index < 3 ? 'eager' : 'lazy';
            image.decoding = 'async';
            const cover = S.posterUrl(media);
            image.src = posterOrBanner(media);
            image.addEventListener('error', () => {
                if (cover && image.src !== cover) image.src = cover;
                else image.classList.add('is-broken');
            });
            frame.appendChild(image);
            frame.appendChild(S.element('div', 'reel-frame-shade'));

            const caption = S.element('div', 'reel-caption');
            caption.appendChild(S.element('span', 'reel-caption-title', S.mainTitle(media.title)));
            caption.appendChild(S.element('span', 'reel-caption-meta label', [
                S.yearOf(media),
                S.episodeText(media),
                S.formatLabel(media.format),
            ].filter(Boolean).join(' · ')));
            frame.appendChild(caption);

            ['tl', 'tr', 'bl', 'br'].forEach((corner) => {
                frame.appendChild(S.element('span', `reel-corner reel-corner--${corner}`));
            });

            link.appendChild(frame);
            card.appendChild(link);
            reel.appendChild(card);
        });
    }

    function buildIndexList() {
        const list = el('hero-index-list');
        if (!list) return;
        list.replaceChildren();
        H.items.forEach((media, index) => {
            const li = document.createElement('li');
            const button = S.element('button', 'hero-index-btn');
            button.type = 'button';
            button.dataset.index = String(index);
            button.appendChild(S.element('span', 'idx label', String(index + 1).padStart(2, '0')));
            button.appendChild(S.element('span', 'name', S.mainTitle(media.title)));
            const genre = (media.genres || [])[0] || S.formatLabel(media.format) || 'Anime';
            button.appendChild(S.element('span', 'cat label', genre));
            button.addEventListener('click', () => goTo(index, true));
            li.appendChild(button);
            list.appendChild(li);
        });
    }

    function offsetFor(index, position, total) {
        let offset = index - position;
        while (offset > total / 2) offset -= total;
        while (offset < -total / 2) offset += total;
        return offset;
    }

    // Transformasi kontinu untuk semua frame reel berdasarkan posisi float H.pos.
    function applyScene() {
        const reel = el('reel');
        if (!reel) return;
        const total = H.items.length;

        reel.querySelectorAll('.reel-card').forEach((card) => {
            const index = Number(card.dataset.index);
            const offset = offsetFor(index, H.pos, total);
            const abs = Math.abs(offset);

            card.style.transform = `translate3d(0, ${(offset * 232).toFixed(2)}px, ${(-abs * 250).toFixed(2)}px) rotateX(${(offset * -27).toFixed(2)}deg) scale(${(1 - Math.min(abs, 1.6) * 0.08).toFixed(3)})`;
            card.style.opacity = String(Math.max(0, 1 - abs * 0.45));
            card.style.filter = abs < 0.02
                ? 'none'
                : `blur(${Math.min(abs * 1.4, 3).toFixed(2)}px) saturate(${Math.max(0.5, 1 - abs * 0.2).toFixed(2)})`;
            card.style.zIndex = String(50 - Math.round(abs * 10));
            card.style.pointerEvents = abs <= 2 ? 'auto' : 'none';
            card.classList.toggle('is-active', abs < 0.5);
            card.classList.toggle('is-neighbor', abs >= 0.5 && abs <= 2);
            card.setAttribute('aria-hidden', abs < 0.5 ? 'false' : 'true');
            const link = card.querySelector('.reel-link');
            if (link) link.tabIndex = abs < 0.5 ? 0 : -1;
        });

        // Tilt reel mengikuti kursor (3D parallax halus).
        const tiltX = H.tilt.x;
        const tiltY = H.tilt.y;
        reel.style.transform = `rotateX(${(-tiltY * 4.5).toFixed(2)}deg) rotateY(${(tiltX * 6).toFixed(2)}deg) translate3d(${(-tiltX * 10).toFixed(1)}px, ${(-tiltY * 8).toFixed(1)}px, 0)`;

        // Judul raksasa di belakang ikut bergeser (parallax lebih lambat).
        const word = el('hero-word') || document.querySelector('.hero-word');
        if (word) {
            word.style.transform = `translate3d(${(-tiltX * 30).toFixed(1)}px, calc(-50% + ${(-tiltY * 16).toFixed(1)}px), 0)`;
        }
    }

    function positionTags() {
        const stage = el('reel-stage');
        const reel = el('reel');
        if (!stage || !reel) return;
        const card = reel.querySelector('.reel-card');
        const frameW = card ? card.offsetWidth : Math.min(stage.clientWidth, 520);
        const frameH = card ? card.offsetHeight : frameW * 0.625;
        if (!frameW || !frameH) return;
        const left = Math.max(0, (stage.clientWidth - frameW) / 2);
        const top = Math.max(0, (stage.clientHeight - frameH) / 2);
        stage.style.setProperty('--frame-left', `${Math.round(left)}px`);
        stage.style.setProperty('--frame-top', `${Math.round(top)}px`);
        stage.style.setProperty('--frame-right', `${Math.round(left)}px`);
        stage.style.setProperty('--frame-bottom', `${Math.round(top)}px`);
    }

    function renderWord(title) {
        const track = el('hero-word-track');
        if (!track) return;
        const text = String(title || 'FlipPlay').toUpperCase();
        track.replaceChildren();
        for (let groupIndex = 0; groupIndex < 2; groupIndex += 1) {
            const group = S.element('div', 'hero-word-group');
            for (let copy = 0; copy < 4; copy += 1) {
                group.appendChild(S.element('span', '', text));
            }
            track.appendChild(group);
        }
        track.style.animation = 'none';
        void track.offsetWidth;
        track.style.animation = '';
    }

    function renderTags(media) {
        const total = H.items.length;
        const score = S.score(media);
        if (el('reel-tag-genre')) el('reel-tag-genre').textContent = S.genresText(media, 2) || 'Anime';
        if (el('reel-tag-format')) el('reel-tag-format').textContent = S.formatLabel(media.format) || 'Anime';
        if (el('reel-tag-index')) el('reel-tag-index').textContent = `${String(H.active + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
        if (el('reel-tag-score')) {
            el('reel-tag-score').textContent = score !== null ? `★ ${score} / 100` : (S.statusLabel(media.status) || 'Anime');
        }
    }

    function renderInfo(media) {
        const title = S.mainTitle(media.title);
        const score = S.score(media);

        if (el('hero-eyebrow')) el('hero-eyebrow').textContent = `Trending #${H.active + 1} · Anime unggulan`;
        const titleEl = el('hero-title');
        if (titleEl) {
            titleEl.textContent = title;
            titleEl.classList.toggle('is-long', title.length > 26);
        }
        if (el('hero-alt')) el('hero-alt').textContent = S.altTitle(media.title);
        if (el('hero-score')) el('hero-score').textContent = `★ ${S.scoreText(media)}`;
        if (el('hero-year')) el('hero-year').textContent = S.yearOf(media) ? String(S.yearOf(media)) : 'Tahun N/A';
        if (el('hero-episodes')) {
            el('hero-episodes').textContent = media.episodes
                ? `${media.episodes} eps`
                : (media.nextAiringEpisode ? `Ep ${media.nextAiringEpisode.episode} tayang` : 'Episode N/A');
        }
        if (el('hero-status')) el('hero-status').textContent = S.statusLabel(media.status) || 'Status N/A';
        if (el('hero-format')) el('hero-format').textContent = S.formatLabel(media.format) || 'Anime';
        if (el('hero-description')) {
            el('hero-description').textContent = S.cleanDescription(media.description)
                || 'Sinopsis belum tersedia untuk anime ini. Buka halaman detail untuk informasi lainnya.';
        }

        const genres = el('hero-genres');
        if (genres) {
            genres.replaceChildren();
            (media.genres || []).slice(0, 4).forEach((genre) => {
                const chip = S.element('a', 'genre-chip label', genre);
                chip.href = `index.html?genre=${encodeURIComponent(genre)}#anime-catalog`;
                chip.dataset.genre = genre;
                genres.appendChild(chip);
            });
        }

        if (el('hero-detail')) el('hero-detail').href = `anime.html?id=${encodeURIComponent(media.id)}`;
        if (el('hero-cta-sub')) {
            el('hero-cta-sub').textContent = [
                S.yearOf(media),
                S.episodeText(media),
                score !== null ? `★ ${score}` : null,
            ].filter(Boolean).join(' · ') || 'Detail lengkap di halaman anime';
        }
        renderTags(media);
        renderWord(title);
    }

    function updateIndexList() {
        const list = el('hero-index-list');
        if (!list) return;
        list.querySelectorAll('.hero-index-btn').forEach((button) => {
            const active = Number(button.dataset.index) === H.active;
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-current', active ? 'true' : 'false');
            if (active) {
                // Gulir manual di dalam daftar index saja; jangan pakai scrollIntoView
                // karena dapat menarik seluruh halaman kembali ke atas saat auto-rotate.
                const top = button.offsetTop;
                const bottom = top + button.offsetHeight;
                if (top < list.scrollTop) list.scrollTop = top;
                else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
            }
        });
    }

    function normalizedActive() {
        const total = H.items.length;
        if (!total) return 0;
        return ((Math.round(H.pos) % total) + total) % total;
    }

    function syncActive() {
        const next = normalizedActive();
        if (next === H.active) return;
        H.active = next;
        renderInfo(H.items[H.active]);
        updateIndexList();
    }

    function restartAuto() {
        if (H.autoTimer) clearInterval(H.autoTimer);
        H.autoTimer = null;
        // Pada desktop (pin scroll), reel digerakkan oleh scroll; auto-rotate cadangan untuk layar kecil.
        if (H.pin.active || reduceMotion() || H.items.length < 2) return;
        H.autoTimer = setInterval(() => {
            if (!H.paused && H.heroVisible && !document.hidden) step(1);
        }, 5600);
    }

    function shortestDelta(delta, total) {
        let value = delta;
        while (value > total / 2) value -= total;
        while (value < -total / 2) value += total;
        return value;
    }

    function goTo(index, userInitiated = false) {
        const total = H.items.length;
        if (!total) return;
        const targetIndex = ((index % total) + total) % total;

        if (H.pin.active) {
            const dest = H.pin.top + (total > 1 ? (targetIndex / (total - 1)) * H.pin.distance : 0);
            window.scrollTo({ top: dest, behavior: reduceMotion() ? 'auto' : 'smooth' });
        } else {
            H.target += shortestDelta(targetIndex - H.target, total);
            if (H.target === H.pos && H.pos !== targetIndex) H.target = targetIndex;
        }
        if (userInitiated) restartAuto();
    }

    function step(direction) {
        goTo(H.active + direction, true);
    }

    function setupPin() {
        const wrap = el('hero-scroll');
        const total = H.items.length;
        H.pin.active = Boolean(wrap) && window.innerWidth >= PIN_MIN_WIDTH && total > 1;
        if (!H.pin.active) {
            if (wrap) wrap.style.height = '';
            H.pin.top = 0;
            H.pin.distance = 0;
            restartAuto();
            return;
        }
        const stepSize = Math.round(Math.min(200, Math.max(120, window.innerHeight * 0.2)));
        const height = window.innerHeight + (total - 1) * stepSize;
        wrap.style.height = `${height}px`;
        H.pin.top = wrap.getBoundingClientRect().top + window.scrollY;
        H.pin.distance = height - window.innerHeight;
        if (H.autoTimer) {
            clearInterval(H.autoTimer);
            H.autoTimer = null;
        }
    }

    function syncTargetFromScroll() {
        if (!H.pin.active || H.pin.distance <= 0) return;
        const progress = Math.min(1, Math.max(0, (window.scrollY - H.pin.top) / H.pin.distance));
        const total = H.items.length;
        H.target = progress * (total - 1);
    }

    function startMotion() {
        if (H.rafRunning || !H.items.length) return;
        H.rafRunning = true;
        const tick = () => {
            if (!H.heroVisible) {
                H.rafRunning = false;
                return;
            }
            syncTargetFromScroll();

            const diff = H.target - H.pos;
            if (Math.abs(diff) > 0.0008) H.pos += diff * 0.1;
            else H.pos = H.target;

            H.tilt.x += (H.tilt.tx - H.tilt.x) * 0.09;
            H.tilt.y += (H.tilt.ty - H.tilt.y) * 0.09;

            applyScene();
            syncActive();
            requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }

    function bindOnce() {
        if (H.bound) return;
        H.bound = true;
        const hero = el('hero');
        const stage = el('reel-stage');
        const reel = el('reel');

        if (hero && 'IntersectionObserver' in window) {
            const observer = new IntersectionObserver((entries) => {
                H.heroVisible = entries[0].isIntersecting;
                if (H.dust) {
                    if (H.heroVisible) H.dust.start();
                    else H.dust.stop();
                }
                if (H.heroVisible) startMotion();
            }, { threshold: 0.02 });
            observer.observe(hero);
        }

        el('reel-prev')?.addEventListener('click', () => step(-1));
        el('reel-next')?.addEventListener('click', () => step(1));
        el('hero-retry')?.addEventListener('click', () => { if (typeof H.retry === 'function') H.retry(); });

        reel?.addEventListener('click', (event) => {
            const card = event.target.closest('.reel-card');
            if (!card) return;
            if (H.drag.dragged) {
                event.preventDefault();
                H.drag.dragged = false;
                return;
            }
            const index = Number(card.dataset.index);
            if (index !== H.active) {
                event.preventDefault();
                goTo(index, true);
            }
        });

        // Gerakan kursor: tilt / parallax reel + judul latar.
        hero?.addEventListener('pointermove', (event) => {
            if (event.pointerType === 'touch') return;
            const rect = hero.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            H.tilt.tx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
            H.tilt.ty = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));
        });
        hero?.addEventListener('pointerleave', () => {
            H.tilt.tx = 0;
            H.tilt.ty = 0;
        });
        hero?.addEventListener('mouseleave', () => { H.paused = false; });

        // Drag/swipe vertikal pada reel (mouse) untuk memutar reel.
        stage?.addEventListener('pointerdown', (event) => {
            if (event.pointerType !== 'mouse') return;
            H.drag.startY = event.clientY;
            H.drag.dragged = false;
        });
        stage?.addEventListener('pointermove', (event) => {
            if (H.drag.startY === null) return;
            const dy = event.clientY - H.drag.startY;
            if (Math.abs(dy) > 48) {
                step(dy > 0 ? -1 : 1);
                H.drag.startY = event.clientY;
                H.drag.dragged = true;
            }
        });
        const endDrag = () => {
            H.drag.startY = null;
            if (H.drag.dragged) {
                // Reset flag bila browser tidak mengirim event click setelah drag.
                setTimeout(() => { H.drag.dragged = false; }, 300);
            }
        };
        stage?.addEventListener('pointerup', endDrag);
        stage?.addEventListener('pointercancel', endDrag);
        stage?.addEventListener('pointerleave', endDrag);

        let resizeRaf = 0;
        window.addEventListener('resize', () => {
            cancelAnimationFrame(resizeRaf);
            resizeRaf = requestAnimationFrame(() => {
                setupPin();
                positionTags();
                applyScene();
                startMotion();
            });
        });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                restartAuto();
                startMotion();
            }
        });
    }

    function initDust() {
        const canvas = el('hero-dust');
        if (!canvas || !canvas.getContext) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        let width = 0;
        let height = 0;
        let particles = [];

        const resize = () => {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            width = canvas.clientWidth;
            height = canvas.clientHeight;
            canvas.width = Math.max(1, Math.round(width * dpr));
            canvas.height = Math.max(1, Math.round(height * dpr));
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const count = Math.min(120, Math.round((width * height) / 24000) + 28);
            particles = Array.from({ length: count }, () => ({
                x: Math.random() * width,
                y: Math.random() * height,
                r: Math.random() * 1.3 + 0.3,
                vx: (Math.random() - 0.5) * 0.14,
                vy: (Math.random() - 0.5) * 0.18,
                a: Math.random() * 0.5 + 0.14,
            }));
        };

        const drawOnce = () => {
            const light = document.documentElement.dataset.theme === 'light';
            ctx.clearRect(0, 0, width, height);
            particles.forEach((p) => {
                p.x += p.vx;
                p.y += p.vy;
                if (p.x < 0) p.x = width;
                if (p.x > width) p.x = 0;
                if (p.y < 0) p.y = height;
                if (p.y > height) p.y = 0;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fillStyle = light ? `rgba(13,13,13,${p.a})` : `rgba(236,236,232,${p.a})`;
                ctx.fill();
            });
        };
        let running = false;
        const loop = () => {
            if (!running) return;
            drawOnce();
            requestAnimationFrame(loop);
        };
        const start = () => {
            if (running || reduceMotion()) {
                drawOnce();
                return;
            }
            running = true;
            requestAnimationFrame(loop);
        };
        const stop = () => { running = false; };

        resize();
        drawOnce();
        start();
        H.dust = { start, stop };
        window.addEventListener('resize', () => {
            resize();
            drawOnce();
        });
    }

    function setData(items) {
        H.items = Array.isArray(items) ? items.slice(0, 12) : [];
        H.active = 0;
        H.pos = 0;
        H.target = 0;
        if (!H.items.length) {
            setState('error', 'AniList tidak mengembalikan data anime untuk hero.');
            return;
        }
        buildReel();
        buildIndexList();
        setupPin();
        syncTargetFromScroll();
        H.pos = H.target;
        applyScene();
        renderInfo(H.items[0]);
        updateIndexList();
        setState('ready');
        requestAnimationFrame(() => {
            positionTags();
            startMotion();
        });
        setTimeout(positionTags, 350);
        restartAuto();
    }

    function initHero() {
        if (!el('hero')) return;
        bindOnce();
        initDust();
    }

    window.AnimeHero = {
        init: initHero,
        setLoading: () => setState('loading'),
        setError: (message) => setState('error', message),
        setData,
        setRetry(callback) { H.retry = callback; },
    };
})();
