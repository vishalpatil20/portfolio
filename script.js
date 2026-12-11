// ==========================================================================
// Vishal B Patil — Portfolio Script
// Modules:
// 1. Theme Management (Dark & Light Mode)
// 2. Navigation, Scroll Progress & Active Section Tracking
// 3. Scroll-Triggered Reveals & Animated Metric Counters
// 4. Email Copy & Contact Form Handling
// 5. Cursor Spotlight & Cmd+K Command Palette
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
  // 2. MOBILE NAVIGATION, SCROLL PROGRESS & ACTIVE TRACKING
  // --------------------------------------------------------------------------
  const mobileToggle = document.getElementById('mobile-menu-toggle');
  const navMenu = document.getElementById('nav-menu');
  const navLinks = document.querySelectorAll('.nav-link');
  const scrollProgress = document.getElementById('scroll-progress');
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

    // Reading progress bar
    if (scrollProgress) {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;
      scrollProgress.style.transform = `scaleX(${ratio})`;
    }

    // Active section indicator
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
  // 3. SCROLL-TRIGGERED REVEALS & METRIC COUNTERS
  // --------------------------------------------------------------------------
  const revealEls = document.querySelectorAll('[data-reveal]');
  const reducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reducedMotion || typeof IntersectionObserver !== 'function') {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
    );
    revealEls.forEach((el) => revealObserver.observe(el));
  }

  // Subtle metric count-up on load
  const metricNums = document.querySelectorAll('.metric-num[data-count]');
  if (!reducedMotion && typeof requestAnimationFrame === 'function') {
    metricNums.forEach((el) => {
      const target = parseInt(el.getAttribute('data-count'), 10);
      if (Number.isNaN(target)) return;
      const prefix = el.getAttribute('data-prefix') || '';
      const suffix = el.getAttribute('data-suffix') || '';
      const duration = 700;
      const start = performance.now();

      function tick(now) {
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        const val = Math.round(target * eased);
        el.textContent = `${prefix}${val}${suffix}`;
        if (p < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  }

  // --------------------------------------------------------------------------
  // 4. EMAIL COPY & CONTACT FORM HANDLING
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
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 300ms ease, transform 300ms ease';
      setTimeout(() => toast.remove(), 320);
    }, 3200);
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
        if (copyBtnLabel) copyBtnLabel.textContent = 'Copy Email';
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
            if (copyBtnLabel) copyBtnLabel.textContent = 'Copy Email';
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
  // 5. CURSOR SPOTLIGHT & CMD+K COMMAND PALETTE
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
      if (target) target.scrollIntoView({ behavior: 'smooth' });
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

  const canHoverSpotlight =
    typeof window.matchMedia === 'function'
      ? !window.matchMedia('(pointer: coarse)').matches && !reducedMotion
      : false;

  if (canHoverSpotlight && typeof requestAnimationFrame === 'function') {
    let rafPending = false;
    let lastX = 0;
    let lastY = 0;
    document.addEventListener('pointermove', (e) => {
      lastX = e.clientX;
      lastY = e.clientY;
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        const cards = document.querySelectorAll('.card');
        cards.forEach((card) => {
          const rect = card.getBoundingClientRect();
          if (lastX >= rect.left - 80 && lastX <= rect.right + 80 && lastY >= rect.top - 80 && lastY <= rect.bottom + 80) {
            card.style.setProperty('--mx', `${lastX - rect.left}px`);
            card.style.setProperty('--my', `${lastY - rect.top}px`);
          }
        });
      });
    }, { passive: true });
  }

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdkModal && !cmdkModal.classList.contains('hidden')) closeCmdk();
      else openCmdk();
    } else if (e.key === 'Escape' && cmdkModal && !cmdkModal.classList.contains('hidden')) {
      closeCmdk();
    }
  });

  // --------------------------------------------------------------------------
  // 6. AMBIENT CONSTELLATION CANVAS
  // --------------------------------------------------------------------------
  const bgCanvas = document.getElementById('bg-canvas');
  const ctx = bgCanvas && typeof bgCanvas.getContext === 'function' ? bgCanvas.getContext('2d') : null;

  if (ctx && !reducedMotion && typeof requestAnimationFrame === 'function') {
    let width = 0;
    let height = 0;
    const particles = [];
    const COUNT = 40;
    const MAX_DIST = 135;

    function resizeCanvas() {
      width = bgCanvas.width = window.innerWidth;
      height = bgCanvas.height = window.innerHeight;
    }

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas, { passive: true });

    for (let i = 0; i < COUNT; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: Math.random() * 1.5 + 0.7,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.28,
        a: Math.random() * 0.4 + 0.18
      });
    }

    function renderParticles() {
      ctx.clearRect(0, 0, width, height);
      const isLight = document.documentElement.getAttribute('data-theme') === 'light';
      const rgb = isLight ? '2, 132, 199' : '56, 189, 248';

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = width;
        else if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        else if (p.y > height) p.y = 0;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${p.a})`;
        ctx.fill();

        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < MAX_DIST) {
            const lineAlpha = (1 - dist / MAX_DIST) * (isLight ? 0.08 : 0.14);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = `rgba(${rgb}, ${lineAlpha})`;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }
      }
      requestAnimationFrame(renderParticles);
    }

    requestAnimationFrame(renderParticles);
  }
});
