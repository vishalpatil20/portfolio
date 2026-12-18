/**
 * tests/test-incident.mjs
 * Comprehensive verification suite for WORLD // 02 (60-second incident game)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { setupDOM, teardownDOM, getConsoleErrors } = require('./mock-dom.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;

function assert(cond, msg) {
  if (cond) {
    console.log(`  ✓ ${msg}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${msg}`);
    failed++;
  }
}

console.log('\n--- Running WORLD // 02 Incident Game Verification Suite ---');

const cssText = fs.readFileSync(path.join(ROOT_DIR, 'world/incident.css'), 'utf8');
const dataText = fs.readFileSync(path.join(ROOT_DIR, 'world/incident-data.js'), 'utf8');
const jsText = fs.readFileSync(path.join(ROOT_DIR, 'world/incident.js'), 'utf8');
const htmlContent = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');

// 1. Forbidden API checks
const combinedJs = dataText + '\n' + jsText;
assert(!/\bMath\.random\b/.test(combinedJs), 'Zero Math.random calls');
assert(!/\beval\s*\(/.test(combinedJs) && !/\bnew\s+Function\b/.test(combinedJs), 'Zero eval or new Function');
assert(!/\bfetch\s*\(/.test(combinedJs) && !/\bXMLHttpRequest\b/.test(combinedJs), 'Zero network requests');
assert(!/\blocalStorage\b/.test(combinedJs) && !/\bdocument\.cookie\b/.test(combinedJs), 'Zero localStorage or cookies');

// 2. Setup mock DOM
const { window, document } = setupDOM(htmlContent);

const observers = [];
global.MutationObserver = class MockMutationObserver {
  constructor(cb) { this.cb = cb; }
  observe(target) { observers.push({ target, cb: this.cb }); }
  disconnect() {}
};
window.MutationObserver = global.MutationObserver;
global.navigator = { clipboard: null };
window.navigator = global.navigator;
global.performance = { now: () => Date.now() };
window.performance = global.performance;

function triggerMutation(el) {
  observers.forEach((o) => { if (o.target === el) o.cb(); });
}

// 3. Verify homepage P1 warning chip
const triggerBtn = document.getElementById('hero-avatar-trigger');
const badge = triggerBtn && triggerBtn.querySelector('.avatar-pop-badge');
assert(triggerBtn && triggerBtn.getAttribute('aria-label') === 'Click to enter another world', 'Avatar trigger keeps accessible name');
assert(badge && badge.getAttribute('aria-hidden') === 'true', 'P1 badge keeps aria-hidden="true"');
assert(badge && badge.querySelector('svg.avatar-pop-badge-mark') !== null && badge.textContent.trim() === 'P1', 'Homepage badge shows triangle SVG + P1');

// Import ES modules
const dataMod = await import('../world/incident-data.js');
const { initIncidentGame } = await import('../world/incident.js');

const overlay = document.getElementById('portal-world');
const rootEl = document.getElementById('incident-game');
assert(rootEl !== null && rootEl.dataset.state === 'idle', '#incident-game starts in idle state');

initIncidentGame(rootEl);

// Open overlay -> briefing
overlay.classList.remove('hidden');
overlay.classList.add('is-active');
triggerMutation(overlay);

assert(rootEl.dataset.state === 'briefing', 'Opening overlay transitions to briefing');
assert(rootEl.textContent.includes('INCIDENT 03:04'), 'Briefing displays INCIDENT 03:04');
assert(rootEl.querySelector('.inc-briefing-clock').textContent.trim() === '60', 'Briefing displays 60 on clock');

// Click Start -> running
rootEl.querySelector('#inc-start-btn').dispatchEvent(new window.Event('click'));
assert(rootEl.dataset.state === 'running', 'Clicking Start transitions to running');
assert(rootEl.textContent.includes('Simulated incident, no real cluster'), 'Simulation disclosure present');
assert(rootEl.querySelectorAll('.inc-case-row').length === 2, 'Case file strip shows 2 rows (Service & Last deploy)');
assert(rootEl.querySelectorAll('.inc-wr-tile').length === 3, 'War room strip renders 3 tiles (RS, MK, AV)');
assert(rootEl.querySelector('.inc-wr-line').textContent === 'Reproducing on my side.', 'War room starts in state 1');
assert(rootEl.querySelectorAll('.inc-metric-card').length === 6, 'Dashboard renders 6 telemetry panels');
assert(rootEl.querySelector('#inc-term-out').textContent.includes('[P1 ALERT'), 'Terminal pre-populates with P1 alert and boot logs');
assert(rootEl.querySelector('#inc-rc-status').textContent === 'wrong pick: -20s', 'Root cause header labels time penalty');
assert(!rootEl.textContent.includes('Last try'), 'Never shows "Last try" copy');
assert(rootEl.querySelectorAll('#inc-chat-popups .inc-chat-toast').length >= 1, 'Live Teams/Slack war-room popup fires on Start');

function runCmd(cmd) {
  const input = rootEl.querySelector('#inc-term-input');
  const form = rootEl.querySelector('#inc-term-form');
  input.value = cmd;
  form.dispatchEvent(new window.Event('submit'));
  const outEl = rootEl.querySelector('#inc-term-out');
  return outEl ? outEl.textContent : '';
}

// Verify help renders as 2-column grid
let out = runCmd('help');
assert(rootEl.querySelector('.inc-help-grid') !== null && out.includes('kubectl rollout history deploy/payments-api'), 'help renders 2-column grid inside terminal');

runCmd('clear');
assert(rootEl.querySelector('#inc-term-out').textContent === '', 'clear clears terminal');

out = runCmd('kubectl -n payments get pods');
assert(out.includes(dataMod.CMD_OUTPUTS.getPods), 'kubectl get pods works');

out = runCmd('kubectl logs');
assert(out.includes(dataMod.CMD_OUTPUTS.logs), 'kubectl logs prints exact 8 lines');
assert(rootEl.querySelector('.inc-wr-line').textContent === "It's 401s, not our 5xx.", 'War room transitions to state 2 after logs/curl');

out = runCmd('kubectl describe pod payments-api-7d9c8f6b5-2xk9p');
assert(out.includes(dataMod.CMD_OUTPUTS.describePod), 'kubectl describe pod works');

out = runCmd('kubectl rollout history deploy/payments-api');
assert(out.includes(dataMod.CMD_OUTPUTS.rolloutHistory), 'kubectl rollout history works');

out = runCmd('kubectl describe secret payments-gateway-key');
assert(out.includes(dataMod.CMD_OUTPUTS.describeSecret), 'kubectl describe secret works');

out = runCmd('curl https://gateway.northwindpay.dev/v1/health');
assert(out.includes(dataMod.CMD_OUTPUTS.curlHealth), 'curl gateway health works');

out = runCmd('dash');
assert(out.includes('PANEL') && out.includes('99.4%'), 'dash prints live telemetry');

out = runCmd('foo-typo');
assert(out.includes('incident: command not found: foo-typo. Type help for the commands you have.'), 'Unknown command prints not-found line');

// Restart before declaring root cause must NOT resolve
out = runCmd('kubectl rollout restart deploy/payments-api');
assert(rootEl.dataset.state === 'running' && out.includes('Declare the root cause first'), 'rollout restart requires root cause first');

// Wrong root cause costs -20s, -100 pts, keeps running
const rcA = rootEl.querySelector('button[data-rc="A"]');
rcA.dispatchEvent(new window.Event('click'));
assert(rootEl.dataset.state === 'running', 'Wrong pick keeps run active');
assert(rootEl.querySelector('#inc-rc-feedback').textContent === 'Not it (-20s, -100 pts). Keep going.', 'Wrong pick shows -20s feedback');
assert(rootEl.querySelector('#inc-clock').textContent === '40s', 'Wrong pick deducts 20s from clock (60s -> 40s)');

// Scale to zero updates both dashboard & case-file strip
runCmd('kubectl scale deploy/payments-api --replicas=0');
assert(rootEl.querySelector('#inc-case-service').textContent.includes('0/6 pods ready'), 'scale to 0 updates case-file strip');

// Declare B -> state 3 war room
rootEl.querySelector('button[data-rc="B"]').dispatchEvent(new window.Event('click'));
assert(rootEl.dataset.state === 'resolving', 'Root cause B unlocks resolving state');
assert(rootEl.querySelector('.inc-wr-line').textContent === "What's your call?", 'War room transitions to state 3 after declaring root cause');

// Fix 2 -> verified result with Debrief panel & Download image button
rootEl.querySelector('button[data-fix="2"]').dispatchEvent(new window.Event('click'));
assert(rootEl.dataset.state === 'result', 'Fix 2 resolves incident');
assert(rootEl.querySelector('.inc-debrief') !== null, 'Verified solve renders Debrief panel');
assert(rootEl.querySelectorAll('.inc-debrief-beat').length === 4, 'Debrief panel renders 4 ordered beats');
assert(rootEl.textContent.includes('What actually happened') && rootEl.textContent.includes(dataMod.DEBRIEF.lesson), 'Debrief contains heading and lesson');
const actionBtns = Array.from(rootEl.querySelectorAll('.inc-result-actions button')).map((b) => b.id);
assert(actionBtns[0] === 'inc-copy-btn' && actionBtns[1] === 'inc-dl-btn' && actionBtns[actionBtns.length - 1] === 'inc-replay-btn', 'Download image sits beside Copy result and Play again is last control');

// Zero-command unverified run: no +400, no Debrief panel
rootEl.querySelector('#inc-replay-btn').dispatchEvent(new window.Event('click'));
rootEl.querySelector('#inc-start-btn').dispatchEvent(new window.Event('click'));
rootEl.querySelector('button[data-rc="B"]').dispatchEvent(new window.Event('click'));
rootEl.querySelector('button[data-fix="2"]').dispatchEvent(new window.Event('click'));
assert(rootEl.dataset.state === 'result', 'Unverified B->2 finishes');
assert(rootEl.textContent.includes('600/1000') && !rootEl.textContent.includes('Principal on-call'), 'Unverified run gets no +400 bonus');
assert(rootEl.querySelector('.inc-debrief') === null, 'Debrief panel absent on unverified solve');

// 3 wrong picks (-20s x 3 = -60s) -> ends ONLY via timeout path, no Debrief, no "3 wrong diagnoses"
rootEl.querySelector('#inc-replay-btn').dispatchEvent(new window.Event('click'));
rootEl.querySelector('#inc-start-btn').dispatchEvent(new window.Event('click'));
rootEl.querySelector('button[data-rc="A"]').dispatchEvent(new window.Event('click'));
rootEl.querySelector('button[data-rc="C"]').dispatchEvent(new window.Event('click'));
assert(rootEl.dataset.state === 'running' && rootEl.querySelector('#inc-clock').textContent === '20s', 'Two wrong picks leave 20s and keep running');
rootEl.querySelector('button[data-rc="D"]').dispatchEvent(new window.Event('click'));
assert(rootEl.dataset.state === 'result', 'Third wrong pick (-60s total) triggers clock-out timeout');
assert(rootEl.textContent.includes('Timed out') && !rootEl.textContent.includes('3 wrong diagnoses'), 'Clock-out uses standard timeout card');
assert(rootEl.querySelector('.inc-debrief') === null && !rootEl.textContent.includes('key v4'), 'Timeout card has no debrief and hides root cause');

// Close overlay -> resets to idle
overlay.classList.remove('is-active');
overlay.classList.add('is-closing');
triggerMutation(overlay);
assert(rootEl.dataset.state === 'idle' && rootEl.innerHTML === '', 'Closing overlay resets game to idle');

const errors = getConsoleErrors();
assert(errors.length === 0, `Zero console errors during full incident suite (errors: ${errors.length})`);

teardownDOM();

console.log(`\n==========================================`);
console.log(`INCIDENT PASSED: ${passed}`);
console.log(`INCIDENT FAILED: ${failed}`);
console.log(`==========================================\n`);

process.exit(failed > 0 ? 1 : 0);
