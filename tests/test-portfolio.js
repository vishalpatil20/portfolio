/**
 * tests/test-portfolio.js
 * Verification Suite for Clean Chess-Free Portfolio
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

  // 3. Verify Key Page Sections Exist & Chess UI/Scripts Are Removed
  assert(document.getElementById('header') !== null, 'Site header exists');
  assert(document.getElementById('hero') !== null, 'Hero section exists');
  assert(document.getElementById('about') !== null, 'Focus / About section exists');
  assert(document.getElementById('experience') !== null, 'Experience section exists');
  assert(document.getElementById('projects') !== null, 'Projects section exists');
  assert(document.getElementById('skills') !== null, 'Stack / Skills section exists');
  assert(document.getElementById('contact') !== null, 'Contact section exists');

  assert(document.getElementById('chess') === null, 'Chess Arena section removed from DOM');
  assert(document.getElementById('chess-board') === null, 'Chessboard element removed from DOM');
  assert(!htmlContent.includes('chess-engine.js'), 'chess-engine.js not loaded in index.html');
  assert(!htmlContent.includes('chess-audio.js'), 'chess-audio.js not loaded in index.html');

  // 4. Verify Typography, Hero Portrait & Clean Static UI
  assert(htmlContent.includes('Space+Grotesk'), 'Space Grotesk font loaded');
  assert(htmlContent.includes('JetBrains+Mono'), 'JetBrains Mono font loaded');
  assert(document.querySelector('.hero-avatar-img') !== null, 'Anime portrait image exists in Hero');
  assert(document.querySelector('.hero-badge') === null, 'Hero badge removed');
  assert(document.getElementById('bg-canvas') === null, 'Background canvas removed');
  assert(document.getElementById('scroll-progress') === null, 'Scroll progress bar removed');

  // 5. Test Theme Toggling
  const themeToggle = document.getElementById('theme-toggle');
  assert(themeToggle !== null, 'Theme toggle button exists');
  const initialTheme = document.documentElement.getAttribute('data-theme');
  assert(initialTheme === 'dark' || initialTheme === 'light', `Initial theme set: ${initialTheme}`);

  themeToggle.dispatchEvent(new window.Event('click'));
  const toggledTheme = document.documentElement.getAttribute('data-theme');
  assert(toggledTheme !== initialTheme, `Theme toggled to: ${toggledTheme}`);

  // 6. Test Cmd+K Command Palette
  const cmdkTrigger = document.getElementById('cmdk-trigger');
  const cmdkModal = document.getElementById('cmdk-modal');
  assert(cmdkTrigger !== null && cmdkModal !== null, 'Command Palette trigger and modal exist');
  assert(cmdkModal.classList.contains('hidden'), 'Command Palette starts hidden');

  cmdkTrigger.dispatchEvent(new window.Event('click'));
  assert(!cmdkModal.classList.contains('hidden'), 'Command Palette opens on trigger click');

  const cmdkItems = cmdkModal.querySelectorAll('.cmdk-item');
  assert(cmdkItems.length === 8, `Command Palette has 8 clean commands (no chess commands)`);

  // 7. Test Portal World ("Hello World") & Back to Home Controls
  const avatarTrigger = document.getElementById('hero-avatar-trigger');
  const portalWorld = document.getElementById('portal-world');
  const portalExitBtn = document.getElementById('portal-exit-btn');
  const portalTopBack = document.getElementById('portal-top-back');
  assert(
    avatarTrigger !== null && portalWorld !== null && portalExitBtn !== null && portalTopBack !== null,
    'Portal trigger, world overlay, and both Back to Home buttons exist'
  );
  assert(portalWorld.classList.contains('hidden'), 'Portal world starts hidden');

  avatarTrigger.dispatchEvent(new window.Event('click'));
  assert(!portalWorld.classList.contains('hidden') && portalWorld.classList.contains('is-active'), 'Clicking portrait opens Portal World');
  const portalTitle = portalWorld.querySelector('.portal-title');
  assert(portalTitle && portalTitle.textContent.trim() === 'Hello World', 'Portal World displays Hello World');

  portalExitBtn.dispatchEvent(new window.Event('click'));
  assert(!portalWorld.classList.contains('is-active') && portalWorld.classList.contains('is-closing'), 'Primary Back to Home pill closes Portal World cleanly');

  avatarTrigger.dispatchEvent(new window.Event('click'));
  assert(portalWorld.classList.contains('is-active') && !portalWorld.classList.contains('is-closing'), 'Re-opening Portal World clears closing state');
  portalTopBack.dispatchEvent(new window.Event('click'));
  assert(!portalWorld.classList.contains('is-active') && portalWorld.classList.contains('is-closing'), 'Top-bar Home button closes Portal World cleanly');

  // 8. Test GitHub Heatmap & Socials Hub (Replaces Metrics Strip)
  assert(document.querySelector('.metrics-strip') === null, 'Old metrics strip removed');
  const presenceHub = document.getElementById('presence-hub');
  const ghGrid = document.getElementById('gh-heatmap-grid');
  assert(presenceHub !== null && ghGrid !== null, 'GitHub heatmap & socials hub exists');
  const ghCells = ghGrid.querySelectorAll('.gh-cell');
  assert(ghCells.length === 370, `GitHub heatmap renders 370 contribution days (found: ${ghCells.length})`);
  const activeCells = ghGrid.querySelectorAll('.gh-cell[data-level="1"], .gh-cell[data-level="2"], .gh-cell[data-level="3"], .gh-cell[data-level="4"]');
  assert(activeCells.length > 0, `GitHub heatmap has active contribution squares (${activeCells.length})`);
  const socialTiles = document.querySelectorAll('.social-tile');
  assert(socialTiles.length === 5, `Socials dock renders all 5 tiles including npx CLI card (found: ${socialTiles.length})`);
  assert(document.getElementById('btn-copy-npx') !== null, 'npx vishaldev CLI copy button exists');

  // 9. Test Contact Form Validation
  const contactForm = document.getElementById('contact-form');
  const formStatus = document.getElementById('form-status');
  assert(contactForm !== null, 'Contact form exists');

  contactForm.dispatchEvent(new window.Event('submit'));
  assert(formStatus && formStatus.textContent.includes('complete all required fields'), 'Empty submission triggers validation error');

  // 10. Verify Console Errors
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
