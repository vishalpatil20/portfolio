// ==========================================================================
// Vishal B Patil — Portfolio Script (Clean & Static)
// Modules:
// 1. Theme Management (Dark & Light Mode)
// 2. Mobile Navigation & Active Section Tracking
// 3. Email Copy & Contact Form Handling
// 4. Cmd+K Command Palette
// ==========================================================================

document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  // --------------------------------------------------------------------------
  // 1. THEME MANAGEMENT (DARK & LIGHT)
  // --------------------------------------------------------------------------
  const themeToggleBtn = document.getElementById('theme-toggle');

  function initTheme() {
    const savedTheme = localStorage.getItem('theme_preference');
    if (savedTheme) {
      document.documentElement.setAttribute('data-theme', savedTheme);
    } else {
      const prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
      document.documentElement.setAttribute('data-theme', prefersLight ? 'light' : 'dark');
    }
  }

  function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', nextTheme);
    localStorage.setItem('theme_preference', nextTheme);
  }

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', toggleTheme);
  }
  initTheme();

  // --------------------------------------------------------------------------
  // 2. MOBILE NAVIGATION & ACTIVE TRACKING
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
  // 3. EMAIL COPY & CONTACT FORM HANDLING
  // --------------------------------------------------------------------------
  const copyEmailBtn = document.getElementById('btn-copy-email');
  const copyBtnLabel = document.getElementById('copy-btn-label');
  const toastRegion = document.getElementById('toast-region');
  const contactForm = document.getElementById('contact-form');
  const formStatus = document.getElementById('form-status');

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
      if (copyBtnLabel) copyBtnLabel.textContent = 'Copied!';
      showToast('Email address copied to clipboard');
      setTimeout(() => {
        if (copyBtnLabel) copyBtnLabel.textContent = 'Copy';
      }, 2400);
    } catch (_) {}
    area.remove();
  }

  if (copyEmailBtn) {
    copyEmailBtn.addEventListener('click', () => {
      const email = 'vishal.b.patil.dev@gmail.com';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(email).then(() => {
          if (copyBtnLabel) copyBtnLabel.textContent = 'Copied!';
          showToast('Email address copied to clipboard');
          setTimeout(() => {
            if (copyBtnLabel) copyBtnLabel.textContent = 'Copy';
          }, 2400);
        }).catch(() => fallbackCopy(email));
      } else {
        fallbackCopy(email);
      }
    });
  }

  if (contactForm) {
    contactForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = (document.getElementById('form-name')?.value || '').trim();
      const email = (document.getElementById('form-email')?.value || '').trim();
      const topic = (document.getElementById('inquiry-type')?.value || 'general');
      const message = (document.getElementById('form-message')?.value || '').trim();

      if (!name || !email || !message) {
        if (formStatus) {
          formStatus.textContent = 'Please complete all required fields.';
          formStatus.className = 'form-status-msg err';
        }
        return;
      }

      const subject = encodeURIComponent(`[Portfolio Contact - ${topic.toUpperCase()}] from ${name}`);
      const body = encodeURIComponent(`Name: ${name}\nEmail: ${email}\nTopic: ${topic}\n\nMessage:\n${message}`);
      window.location.href = `mailto:vishal.b.patil.dev@gmail.com?subject=${subject}&body=${body}`;

      if (formStatus) {
        formStatus.textContent = '✓ Opening your email client...';
        formStatus.className = 'form-status-msg ok';
      }
      showToast('Opening email client...');
    });
  }

  // --------------------------------------------------------------------------
  // 4. CMD+K COMMAND PALETTE
  // --------------------------------------------------------------------------
  const cmdkModal = document.getElementById('cmdk-modal');
  const cmdkTrigger = document.getElementById('cmdk-trigger');
  const cmdkInput = document.getElementById('cmdk-input');
  const cmdkList = document.getElementById('cmdk-list');

  function openCmdk() {
    if (!cmdkModal || !cmdkInput) return;
    cmdkModal.classList.remove('hidden');
    cmdkInput.value = '';
    filterCmdkItems('');
    cmdkInput.focus();
  }

  function closeCmdk() {
    if (!cmdkModal) return;
    cmdkModal.classList.add('hidden');
  }

  function filterCmdkItems(query) {
    if (!cmdkList) return;
    const q = query.trim().toLowerCase();
    const items = Array.from(cmdkList.querySelectorAll('.cmdk-item'));
    let firstVisible = null;
    items.forEach((item) => {
      const match = item.textContent.toLowerCase().includes(q);
      item.classList.toggle('hidden', !match);
      item.classList.remove('active');
      if (match && !firstVisible) firstVisible = item;
    });
    if (firstVisible) firstVisible.classList.add('active');
  }

  function executeCmdkAction(cmd) {
    closeCmdk();
    if (!cmd) return;
    if (cmd.startsWith('jump:')) {
      const target = document.querySelector(cmd.slice(5));
      if (target) target.scrollIntoView();
    } else if (cmd === 'action:theme') {
      toggleTheme();
    } else if (cmd === 'action:copy-email') {
      if (copyEmailBtn) copyEmailBtn.click();
    }
  }

  if (cmdkTrigger) cmdkTrigger.addEventListener('click', openCmdk);

  if (cmdkModal) {
    cmdkModal.addEventListener('click', (e) => {
      if (e.target === cmdkModal) closeCmdk();
    });
  }

  if (cmdkInput && cmdkList) {
    cmdkInput.addEventListener('input', (e) => filterCmdkItems(e.target.value));
    cmdkInput.addEventListener('keydown', (e) => {
      const visible = Array.from(cmdkList.querySelectorAll('.cmdk-item:not(.hidden)'));
      if (!visible.length) return;
      const idx = visible.findIndex((el) => el.classList.contains('active'));
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (idx >= 0) visible[idx].classList.remove('active');
        visible[(idx + 1) % visible.length].classList.add('active');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (idx >= 0) visible[idx].classList.remove('active');
        visible[(idx - 1 + visible.length) % visible.length].classList.add('active');
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const active = visible[idx >= 0 ? idx : 0];
        if (active) executeCmdkAction(active.getAttribute('data-cmd'));
      }
    });

    cmdkList.addEventListener('click', (e) => {
      const btn = e.target.closest('.cmdk-item');
      if (btn) executeCmdkAction(btn.getAttribute('data-cmd'));
    });
  }

  // --------------------------------------------------------------------------
  // 5. PORTAL WORLD TRANSITION ("HELLO WORLD")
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
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdkModal && !cmdkModal.classList.contains('hidden')) closeCmdk();
      else openCmdk();
    } else if (e.key === 'Escape') {
      if (portalWorld && !portalWorld.classList.contains('hidden')) {
        closePortalWorld();
      } else if (cmdkModal && !cmdkModal.classList.contains('hidden')) {
        closeCmdk();
      }
    }
  });
});
