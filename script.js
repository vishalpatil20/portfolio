// ==========================================================================
// Vishal B Patil — Portfolio Script
// Modules:
// 1. Theme Management (Dark & Light Mode)
// 2. Mobile Navigation & Active Section Tracking
// 3. Email Copy & Toast Notifications
// 4. Portal World Transition ("Hello World")
// 5. Live GitHub Contribution Heatmap & npx CLI Copy
// ==========================================================================

document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  // --------------------------------------------------------------------------
  // 1. THEME MANAGEMENT (DARK & LIGHT)
  // --------------------------------------------------------------------------
  const themeToggleBtn = document.getElementById('theme-toggle');
  const themeColorMeta = document.getElementById('meta-theme-color');

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', theme === 'light' ? '#fafafa' : '#07090e');
    }
  }

  function initTheme() {
    const savedTheme = localStorage.getItem('theme_preference');
    applyTheme(savedTheme === 'light' ? 'light' : 'dark');
  }

  function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    localStorage.setItem('theme_preference', nextTheme);
  }

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', toggleTheme);
  }
  initTheme();

  // --------------------------------------------------------------------------
  // 2. MOBILE NAVIGATION & ACTIVE SECTION TRACKING
  // --------------------------------------------------------------------------
  const mobileToggle = document.getElementById('mobile-menu-toggle');
  const navMenu = document.getElementById('nav-menu');
  const navLinks = document.querySelectorAll('.nav-link');
  const sections = document.querySelectorAll('section[id]');

  if (mobileToggle && navMenu) {
    mobileToggle.addEventListener('click', () => {
      const isOpen = navMenu.classList.toggle('open');
      mobileToggle.classList.toggle('open', isOpen);
      mobileToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });

    navLinks.forEach((link) => {
      link.addEventListener('click', () => {
        navMenu.classList.remove('open');
        mobileToggle.classList.remove('open');
        mobileToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  window.addEventListener('scroll', () => {
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
    const scrollPos = scrollTop + 130;
    sections.forEach((sec) => {
      const top = sec.offsetTop;
      const height = sec.offsetHeight;
      const id = sec.getAttribute('id');
      if (scrollPos >= top && scrollPos < top + height) {
        navLinks.forEach((link) => {
          link.classList.toggle('active', link.getAttribute('href') === `#${id}`);
        });
      }
    });
  }, { passive: true });

  // --------------------------------------------------------------------------
  // 3. EMAIL COPY & TOAST NOTIFICATIONS
  // --------------------------------------------------------------------------
  const copyEmailBtn = document.getElementById('btn-copy-email');
  const copyBtnLabel = document.getElementById('copy-btn-label');
  const toastRegion = document.getElementById('toast-region');

  function showToast(message) {
    if (!toastRegion) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = message;
    toastRegion.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  function fallbackCopy(text) {
    const area = document.createElement('textarea');
    area.value = text;
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
    } catch (_) {}
    area.remove();
  }

  function copyWithFeedback(text, labelEl, idleText, toastText) {
    const done = () => {
      if (labelEl) labelEl.textContent = 'Copied!';
      showToast(toastText);
      setTimeout(() => {
        if (labelEl) labelEl.textContent = idleText;
      }, 2200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {
        fallbackCopy(text);
        done();
      });
    } else {
      fallbackCopy(text);
      done();
    }
  }

  if (copyEmailBtn) {
    copyEmailBtn.addEventListener('click', () => {
      copyWithFeedback(
        'vishal.b.patil.dev@gmail.com',
        copyBtnLabel,
        'Copy Email',
        'Email address copied to clipboard'
      );
    });
  }

  // --------------------------------------------------------------------------
  // 4. PORTAL WORLD TRANSITION ("HELLO WORLD")
  // --------------------------------------------------------------------------
  const avatarTrigger = document.getElementById('hero-avatar-trigger');
  const portalWorld = document.getElementById('portal-world');
  const portalExitBtn = document.getElementById('portal-exit-btn');
  const portalTopBack = document.getElementById('portal-top-back');
  let portalCloseTimer = null;
  let portalTransitionId = 0;

  function syncPortalOrigin() {
    if (!portalWorld || !avatarTrigger || typeof avatarTrigger.getBoundingClientRect !== 'function') return;
    const rect = avatarTrigger.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;

    const top = Math.max(0, rect.top);
    const right = Math.max(0, vw - rect.right);
    const bottom = Math.max(0, vh - rect.bottom);
    const left = Math.max(0, rect.left);

    const dx = Math.round((rect.left + rect.width / 2 - vw / 2) * 0.12);
    const dy = Math.round((rect.top + rect.height / 2 - vh / 2) * 0.12);

    portalWorld.style.setProperty('--p-top', `${top}px`);
    portalWorld.style.setProperty('--p-right', `${right}px`);
    portalWorld.style.setProperty('--p-bottom', `${bottom}px`);
    portalWorld.style.setProperty('--p-left', `${left}px`);
    portalWorld.style.setProperty('--p-dx', `${dx}px`);
    portalWorld.style.setProperty('--p-dy', `${dy}px`);
  }

  function openPortalWorld() {
    if (!portalWorld) return;
    portalTransitionId += 1;
    if (portalCloseTimer) {
      clearTimeout(portalCloseTimer);
      portalCloseTimer = null;
    }

    portalWorld.classList.remove('is-closing');
    if (!document.body.classList.contains('portal-open')) {
      syncPortalOrigin();
    }
    portalWorld.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    void portalWorld.offsetWidth;
    document.body.classList.add('portal-open');
    portalWorld.classList.add('is-active');
    if (portalExitBtn && typeof portalExitBtn.focus === 'function') {
      portalExitBtn.focus({ preventScroll: true });
    }
  }

  function closePortalWorld() {
    if (!portalWorld) return;
    const currentId = ++portalTransitionId;
    document.body.classList.remove('portal-open');
    portalWorld.classList.remove('is-active');
    portalWorld.classList.add('is-closing');
    document.body.style.overflow = '';

    const finishClose = () => {
      if (currentId !== portalTransitionId) return;
      portalWorld.classList.add('hidden');
      portalWorld.classList.remove('is-closing');
      portalCloseTimer = null;
      if (window.location && (window.location.hash === '#world' || window.location.hash === '#incident') && window.history && typeof window.history.replaceState === 'function') {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      if (avatarTrigger && typeof avatarTrigger.focus === 'function') {
        avatarTrigger.focus({ preventScroll: true });
      }
    };

    portalWorld.addEventListener('transitionend', function onEnd(e) {
      if (e.target !== portalWorld || e.propertyName !== 'opacity') return;
      portalWorld.removeEventListener('transitionend', onEnd);
      finishClose();
    });

    portalCloseTimer = setTimeout(finishClose, 380);
  }

  if (avatarTrigger) avatarTrigger.addEventListener('click', openPortalWorld);
  if (portalExitBtn) portalExitBtn.addEventListener('click', closePortalWorld);
  if (portalTopBack) portalTopBack.addEventListener('click', closePortalWorld);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && portalWorld && !portalWorld.classList.contains('hidden')) {
      closePortalWorld();
    }
  });

  if (typeof window !== 'undefined' && window.location) {
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    if (hash === '#world' || hash === '#incident' || search.indexOf('world=1') !== -1) {
      openPortalWorld();
    }
  }

  // --------------------------------------------------------------------------
  // 5. LIVE GITHUB CONTRIBUTION HEATMAP & NPX CLI COPY
  // --------------------------------------------------------------------------
  const ghGrid = document.getElementById('gh-heatmap-grid');
  const ghMonthsRow = document.getElementById('gh-months-row');
  const ghTotalCount = document.getElementById('gh-total-count');
  const ghHoverReadout = document.getElementById('gh-hover-readout');
  const ghScroll = document.getElementById('gh-heatmap-scroll');

  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const GH_SEED_MAP = {
    '2025-12-21': [2, 1], '2026-02-11': [1, 1], '2026-02-12': [13, 2],
    '2026-05-21': [5, 1], '2026-05-22': [7, 1], '2026-05-25': [1, 1],
    '2026-05-26': [1, 1], '2026-06-10': [1, 1], '2026-06-13': [1, 1],
    '2026-06-14': [4, 1], '2026-06-22': [1, 1], '2026-06-23': [15, 2],
    '2026-06-26': [2, 1], '2026-06-29': [6, 1], '2026-07-16': [1, 1],
    '2026-07-22': [1, 1], '2026-07-23': [24, 4], '2026-08-24': [6, 1],
    '2026-08-25': [15, 2], '2026-08-28': [16, 3], '2026-09-17': [3, 1],
    '2026-09-19': [30, 4], '2026-09-20': [7, 1], '2026-10-14': [1, 1],
    '2026-10-18': [4, 1], '2026-11-16': [7, 1], '2026-12-10': [8, 2],
    '2026-12-11': [20, 3]
  };

  function buildSeedContributions() {
    const start = new Date('2025-12-07T00:00:00Z');
    const items = [];
    for (let i = 0; i < 370; i++) {
      const d = new Date(start.getTime() + i * 86400000);
      const iso = d.toISOString().slice(0, 10);
      const entry = GH_SEED_MAP[iso];
      items.push({
        date: iso,
        count: entry ? entry[0] : 0,
        level: entry ? entry[1] : 0
      });
    }
    return { total: 203, contributions: items };
  }

  function formatIsoDate(iso) {
    const parts = iso.split('-');
    if (parts.length !== 3) return iso;
    const m = MONTH_NAMES[parseInt(parts[1], 10) - 1] || parts[1];
    const day = parseInt(parts[2], 10);
    return `${m} ${day}, ${parts[0]}`;
  }

  function renderGitHubHeatmap(contributions, total) {
    if (!ghGrid || !Array.isArray(contributions) || contributions.length === 0) return;

    const isMobile = typeof window !== 'undefined' && (window.innerWidth || 1280) <= 768;
    const maxDays = isMobile ? 140 : 371;
    const recent = contributions.slice(-maxDays);
    const weeksCount = Math.ceil(recent.length / 7);
    ghGrid.style.gridTemplateColumns = `repeat(${weeksCount}, minmax(0, 1fr))`;

    if (ghTotalCount && typeof total === 'number') {
      ghTotalCount.textContent = `${total} contributions in the last year`;
    }

    if (ghMonthsRow) {
      ghMonthsRow.style.gridTemplateColumns = `repeat(${weeksCount}, minmax(0, 1fr))`;
      ghMonthsRow.innerHTML = '';
      let lastMonth = -1;
      for (let w = 0; w < weeksCount; w++) {
        const dayObj = recent[w * 7];
        const span = document.createElement('span');
        span.className = 'gh-month-label';
        if (dayObj && dayObj.date) {
          const monthIdx = parseInt(dayObj.date.slice(5, 7), 10) - 1;
          if (monthIdx !== lastMonth && w < weeksCount - 1) {
            span.textContent = MONTH_NAMES[monthIdx] || '';
            lastMonth = monthIdx;
          }
        }
        ghMonthsRow.appendChild(span);
      }
    }

    ghGrid.innerHTML = '';
    const useFrag = typeof document.createDocumentFragment === 'function';
    const target = useFrag ? document.createDocumentFragment() : ghGrid;
    recent.forEach((day) => {
      const cell = document.createElement('span');
      cell.className = 'gh-cell';
      cell.setAttribute('data-level', String(day.level || 0));
      cell.setAttribute('data-date', day.date);
      cell.setAttribute('data-count', String(day.count || 0));
      const label = day.count === 1
        ? `1 contribution · ${formatIsoDate(day.date)}`
        : `${day.count || 'No'} contributions · ${formatIsoDate(day.date)}`;
      cell.setAttribute('title', label);
      target.appendChild(cell);
    });
    if (useFrag) ghGrid.appendChild(target);

    if (ghScroll && !isMobile && ghScroll.scrollWidth > ghScroll.clientWidth) {
      ghScroll.scrollLeft = ghScroll.scrollWidth;
    }
  }

  if (ghGrid) {
    let lastGhData = buildSeedContributions();
    let lastGhMobile = typeof window !== 'undefined' && (window.innerWidth || 1280) <= 768;
    renderGitHubHeatmap(lastGhData.contributions, lastGhData.total);

    window.addEventListener('resize', () => {
      const nowMobile = (window.innerWidth || 1280) <= 768;
      if (nowMobile !== lastGhMobile) {
        lastGhMobile = nowMobile;
        renderGitHubHeatmap(lastGhData.contributions, lastGhData.total);
      }
    }, { passive: true });

    ghGrid.addEventListener('mouseover', (e) => {
      const cell = e.target.closest ? e.target.closest('.gh-cell') : null;
      if (cell && ghHoverReadout) {
        ghHoverReadout.textContent = cell.getAttribute('title') || '';
      }
    });

    ghGrid.addEventListener('mouseleave', () => {
      if (ghHoverReadout) ghHoverReadout.textContent = '';
    });

    const isBrowserHttp =
      typeof fetch === 'function' &&
      typeof window !== 'undefined' &&
      window.location &&
      (window.location.protocol === 'http:' || window.location.protocol === 'https:');

    if (isBrowserHttp) {
      fetch('https://github-contributions-api.jogruber.de/v4/vishalpatil20?y=last')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && Array.isArray(data.contributions) && data.contributions.length) {
            const total = data.total && typeof data.total.lastYear === 'number'
              ? data.total.lastYear
              : data.contributions.reduce((acc, d) => acc + (d.count || 0), 0);
            lastGhData = { total, contributions: data.contributions };
            renderGitHubHeatmap(lastGhData.contributions, lastGhData.total);
          }
        })
        .catch(() => {});
    }
  }

  const copyNpxBtn = document.getElementById('btn-copy-npx');
  const npxCopyLabel = document.getElementById('npx-copy-label');

  if (copyNpxBtn) {
    copyNpxBtn.addEventListener('click', () => {
      copyWithFeedback('npx vishaldev', npxCopyLabel, 'Copy', 'Copied: npx vishaldev');
    });
  }
});
