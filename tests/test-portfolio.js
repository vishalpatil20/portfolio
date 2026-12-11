/**
 * tests/test-portfolio.js
 * Verification Suite for Minimal Portfolio
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { setupDOM, teardownDOM, getConsoleErrors } = require('./mock-dom.js');

const ROOT_DIR = path.resolve(__dirname, '..');
const htmlContent = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');

console.log('\n--- Running Portfolio Verification Suite ---');

let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passedTests++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failedTests++;
  }
}

try {
  // 1. Setup DOM
  const { window, document } = setupDOM(htmlContent);

  // 2. Load Main Script into Global Context
  const scriptCode = fs.readFileSync(path.join(ROOT_DIR, 'script.js'), 'utf8');
  vm.runInThisContext(scriptCode);

  // Trigger DOMContentLoaded
  document.dispatchEvent(new window.Event('DOMContentLoaded'));

  // 3. Verify Section Presence, Removal & Order (Hero -> Projects -> Stack -> Journey -> Contact)
  assert(document.getElementById('header') !== null, 'Site header exists');
  assert(document.getElementById('hero') !== null, 'Hero section exists');
  assert(document.getElementById('projects') !== null, 'Projects section exists');
  assert(document.getElementById('skills') !== null, 'Stack / Skills section exists');
  assert(document.getElementById('experience') !== null, 'Journey / Experience section exists');
  assert(document.getElementById('contact') !== null, 'Compact Contact section exists');

  assert(document.getElementById('about') === null, 'What I Build (#about) section removed');
  assert(document.getElementById('cmdk-trigger') === null && document.getElementById('cmdk-modal') === null, 'Search bar / Command Palette removed');
  assert(document.getElementById('contact-form') === null, 'Contact form removed for compact centered contact');
  assert(document.getElementById('chess') === null && !htmlContent.includes('chess-engine.js'), 'Chess UI & engine removed from live site');

  const sectionIds = Array.from(document.querySelectorAll('main section[id]')).map((s) => s.getAttribute('id'));
  assert(
    sectionIds.join(',') === 'hero,projects,skills,experience,contact',
    `Section order is Hero -> Projects -> Stack -> Journey -> Contact (${sectionIds.join(' -> ')})`
  );

  // 4. Verify Typographic Wordmark, Hero CTA & Portrait
  assert(document.querySelector('.logo-mark') === null, 'VP icon box removed from navbar');
  assert(document.querySelector('.wordmark') !== null, 'Editorial animated wordmark exists');
  assert(document.querySelector('.hero-avatar-img') !== null, 'Anime portrait exists in Hero');
  const heroBtns = document.querySelectorAll('.hero-actions a');
  assert(heroBtns.length === 1 && heroBtns[0].getAttribute('href') === '#projects', 'Hero has single primary Selected Work CTA (Get in Touch removed)');

  // 5. Test Theme Toggling
  const themeToggle = document.getElementById('theme-toggle');
  assert(themeToggle !== null, 'Theme toggle button exists');
  const initialTheme = document.documentElement.getAttribute('data-theme');
  themeToggle.dispatchEvent(new window.Event('click'));
  assert(document.documentElement.getAttribute('data-theme') !== initialTheme, 'Theme toggles cleanly between dark and light');

  // 6. Test Portal World ("Hello World") & Back to Home Controls
  const avatarTrigger = document.getElementById('hero-avatar-trigger');
  const portalWorld = document.getElementById('portal-world');
  const portalExitBtn = document.getElementById('portal-exit-btn');
  const portalTopBack = document.getElementById('portal-top-back');
  assert(avatarTrigger && portalWorld && portalExitBtn && portalTopBack, 'Portal trigger, overlay, and both Back to Home buttons exist');
  assert(portalWorld.classList.contains('hidden'), 'Portal world starts hidden');

  avatarTrigger.dispatchEvent(new window.Event('click'));
  assert(!portalWorld.classList.contains('hidden') && portalWorld.classList.contains('is-active'), 'Clicking portrait opens Portal World');
  const portalTitle = portalWorld.querySelector('.portal-title');
  assert(portalTitle && portalTitle.textContent.trim() === 'Hello World', 'Portal World displays Hello World');

  portalExitBtn.dispatchEvent(new window.Event('click'));
  assert(!portalWorld.classList.contains('is-active') && portalWorld.classList.contains('is-closing'), 'Primary Back to Home pill closes Portal World');

  avatarTrigger.dispatchEvent(new window.Event('click'));
  portalTopBack.dispatchEvent(new window.Event('click'));
  assert(!portalWorld.classList.contains('is-active') && portalWorld.classList.contains('is-closing'), 'Top-bar Home button closes Portal World');

  // 7. Test GitHub Heatmap & Socials Hub
  const ghGrid = document.getElementById('gh-heatmap-grid');
  assert(ghGrid !== null, 'GitHub heatmap grid exists');
  assert(ghGrid.querySelectorAll('.gh-cell').length === 370, 'GitHub heatmap renders 370 contribution days');
  assert(document.querySelectorAll('.social-tile').length === 5, 'Socials dock renders all 5 tiles including npx CLI card');

  // 8. Test Journey Timeline & Compact Centered Contact
  assert(document.querySelectorAll('.journey-step').length === 3, 'Journey timeline renders 3 milestones (Epicor + Education)');
  const copyEmailBtn = document.getElementById('btn-copy-email');
  assert(copyEmailBtn !== null && document.getElementById('target-email') !== null, 'Compact centered contact email and copy button exist');

  // 9. Verify Zero Console Errors
  const errors = getConsoleErrors();
  assert(errors.length === 0, `Zero unhandled console errors during full run (errors: ${errors.length})`);

  teardownDOM();
} catch (err) {
  console.error('Fatal Test Execution Error:', err);
  failedTests++;
}

console.log(`\n==========================================`);
console.log(`TOTAL PASSED: ${passedTests}`);
console.log(`TOTAL FAILED: ${failedTests}`);
console.log(`==========================================\n`);

process.exit(failedTests > 0 ? 1 : 0);
