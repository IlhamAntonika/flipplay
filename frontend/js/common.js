// Navigasi global, sesi, toast, dan animasi reveal yang dipakai seluruh halaman FlipPlay.

function flipToast(message, type = 'info', duration = 3600) {
    if (!message) return;
    let region = document.querySelector('.toast-region');
    if (!region) {
        region = document.createElement('div');
        region.className = 'toast-region';
        region.setAttribute('role', 'status');
        region.setAttribute('aria-live', 'polite');
        document.body.appendChild(region);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast--${type}`;
    const text = document.createElement('span');
    text.textContent = message;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'Tutup notifikasi');
    close.textContent = '\u00d7';
    const dismiss = () => {
        toast.classList.add('is-leaving');
        setTimeout(() => toast.remove(), 220);
    };
    close.addEventListener('click', dismiss);
    toast.append(text, close);
    region.appendChild(toast);
    while (region.children.length > 4) region.firstElementChild.remove();
    setTimeout(dismiss, duration);
}
window.flipToast = flipToast;

function updateNavigation() {
    const role = localStorage.getItem('userRole');
    const name = localStorage.getItem('userName');
    const loggedIn = Boolean(localStorage.getItem('token'));

    const creatorMenu = document.getElementById('creator-menu');
    const collectionMenu = document.getElementById('collection-menu');
    const linksMenu = document.getElementById('links-menu');
    const loginMenu = document.getElementById('login-menu');
    const registerMenu = document.getElementById('register-menu');
    const logoutButton = document.getElementById('logout-button');
    const navUser = document.getElementById('nav-user');

    if (creatorMenu) creatorMenu.classList.toggle('hidden', !(loggedIn && role === 'creator'));
    if (collectionMenu) collectionMenu.classList.toggle('hidden', !loggedIn);
    if (linksMenu) linksMenu.classList.toggle('hidden', !loggedIn);
    if (loginMenu) loginMenu.classList.toggle('hidden', loggedIn);
    if (registerMenu) registerMenu.classList.toggle('hidden', loggedIn);
    if (logoutButton) logoutButton.classList.toggle('hidden', !loggedIn);

    if (navUser) {
        navUser.classList.toggle('hidden', !loggedIn);
        navUser.textContent = loggedIn
            ? `${(name || 'Pengguna').toUpperCase()} · ${(role || 'user').toUpperCase()}`
            : '';
    }

    const heroSecondary = document.getElementById('hero-secondary');
    if (heroSecondary) {
        if (loggedIn && role === 'creator') {
            heroSecondary.textContent = 'Buka Creator Studio';
            heroSecondary.href = 'creator.html';
            heroSecondary.classList.remove('hidden');
        } else if (loggedIn) {
            heroSecondary.textContent = 'Koleksi Saya';
            heroSecondary.href = 'collection.html';
            heroSecondary.classList.remove('hidden');
        } else {
            heroSecondary.textContent = 'Buat Akun';
            heroSecondary.href = 'register.html';
            heroSecondary.classList.remove('hidden');
        }
    }
}

function initNavigationToggle() {
    const toggle = document.getElementById('nav-toggle');
    const nav = document.getElementById('primary-nav');
    const backdrop = document.getElementById('nav-backdrop');
    if (!toggle || !nav) return;

    const setOpen = (open) => {
        nav.classList.toggle('is-open', open);
        document.body.classList.toggle('nav-open', open);
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Tutup menu navigasi' : 'Buka menu navigasi');
        if (backdrop) backdrop.classList.toggle('is-open', open);
    };
    const close = () => setOpen(false);

    toggle.addEventListener('click', () => setOpen(!nav.classList.contains('is-open')));
    if (backdrop) backdrop.addEventListener('click', close);
    nav.querySelectorAll('a, button').forEach((item) => {
        item.addEventListener('click', () => setTimeout(close, 60));
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && nav.classList.contains('is-open')) {
            close();
            toggle.focus();
        }
    });
}

async function logout() {
    try {
        if (localStorage.getItem('token')) await apiFetch('/auth/logout', { method: 'POST' });
    } catch (error) {
        console.warn('Logout API:', error.message);
    } finally {
        localStorage.removeItem('token');
        localStorage.removeItem('userRole');
        localStorage.removeItem('userName');
        localStorage.removeItem('userId');
        sessionStorage.setItem('flashToast', JSON.stringify({ message: 'Anda telah logout.', type: 'info' }));
        window.location.href = 'login.html';
    }
}

function initHeaderScroll() {
    const header = document.querySelector('.site-header');
    if (!header) return;
    const update = () => header.classList.toggle('is-scrolled', window.scrollY > 24);
    update();
    window.addEventListener('scroll', update, { passive: true });
}

function flipReveal(scope = document) {
    const nodes = scope.querySelectorAll('[data-reveal]:not(.is-visible)');
    if (!nodes.length) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !('IntersectionObserver' in window)) {
        nodes.forEach((node) => node.classList.add('is-visible'));
        return;
    }
    if (!flipReveal.observer) {
        flipReveal.observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    flipReveal.observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.06, rootMargin: '0px 0px -30px 0px' });
    }
    nodes.forEach((node) => flipReveal.observer.observe(node));
}
window.flipReveal = flipReveal;

function showPendingToast() {
    try {
        const raw = sessionStorage.getItem('flashToast');
        if (!raw) return;
        sessionStorage.removeItem('flashToast');
        const payload = JSON.parse(raw);
        if (payload?.message) flipToast(payload.message, payload.type || 'info');
    } catch (_) { /* abaikan */ }
}

function currentTheme() {
    return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function updateThemeUi() {
    const light = currentTheme() === 'light';
    const toggle = document.getElementById('theme-toggle');
    if (toggle) toggle.setAttribute('aria-pressed', String(light));
    const text = document.getElementById('theme-toggle-text');
    if (text) text.textContent = light ? 'Lights on' : 'Lights off';
}

function applyTheme(theme) {
    if (theme === 'light') document.documentElement.dataset.theme = 'light';
    else delete document.documentElement.dataset.theme;
    try { localStorage.setItem('flipplay-theme', theme); } catch (_) { /* abaikan */ }
    updateThemeUi();
}

function toggleTheme(event) {
    const next = currentTheme() === 'light' ? 'dark' : 'light';
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduced) {
        applyTheme(next);
        return;
    }
    const x = event?.clientX || window.innerWidth - 70;
    const y = event?.clientY || 40;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    try {
        const transition = document.startViewTransition(() => applyTheme(next));
        transition.ready.then(() => {
            document.documentElement.animate(
                { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
                { duration: 700, easing: 'cubic-bezier(.76, 0, .24, 1)', pseudoElement: '::view-transition-new(root)' }
            );
        }).catch(() => {});
    } catch (_) {
        applyTheme(next);
    }
}

function initTheme() {
    updateThemeUi();
    document.getElementById('theme-toggle')?.addEventListener('click', toggleTheme);
}

function initClock() {
    const clock = document.getElementById('header-clock');
    if (!clock) return;
    const pad = (value) => String(value).padStart(2, '0');
    const tick = () => {
        const wib = new Date(Date.now() + new Date().getTimezoneOffset() * 60000 + 7 * 3600000);
        clock.textContent = `${pad(wib.getHours())}.${pad(wib.getMinutes())}.${pad(wib.getSeconds())} WIB`;
    };
    tick();
    setInterval(tick, 1000);
}

document.addEventListener('DOMContentLoaded', () => {
    updateNavigation();
    initNavigationToggle();
    initHeaderScroll();
    initTheme();
    initClock();
    showPendingToast();
    flipReveal();
    const button = document.getElementById('logout-button');
    if (button) button.addEventListener('click', logout);
});
