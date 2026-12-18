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

// 1. Static budgets & forbidden API checks
const cssText = fs.readFileSync(path.join(ROOT_DIR, 'world/incident.css'), 'utf8');
const dataText = fs.readFileSync(path.join(ROOT_DIR, 'world/incident-data.js'), 'utf8');
const jsText = fs.readFileSync(path.join(ROOT_DIR, 'world/incident.js'), 'utf8');

const cssBytes = Buffer.byteLength(cssText, 'utf8');
const dataBytes = Buffer.byteLength(dataText, 'utf8');
const jsBytes = Buffer.byteLength(jsText, 'utf8');
const totalBytes = cssBytes + dataBytes + jsBytes;

assert(cssBytes < 12 * 1024, `incident.css under 12 KB (${cssBytes} B)`);
assert(dataBytes < 12 * 1024, `incident-data.js under 12 KB (${dataBytes} B)`);
assert(jsBytes < 36 * 1024, `incident.js under 36 KB (${jsBytes} B)`);
assert(totalBytes < 60 * 1024, `Total payload under 60 KB (${totalBytes} B)`);

const combinedJs = dataText + '\n' + jsText;
assert(!/\bMath\.random\b/.test(combinedJs), 'Zero Math.random calls');
assert(!/\beval\s*\(/.test(combinedJs) && !/\bnew\s+Function\b/.test(combinedJs), 'Zero eval or new Function');
assert(!/\bfetch\s*\(/.test(combinedJs) && !/\bXMLHttpRequest\b/.test(combinedJs), 'Zero network requests');
assert(!/\blocalStorage\b/.test(combinedJs) && !/\bdocument\.cookie\b/.test(combinedJs), 'Zero localStorage or cookies');

// 2. Setup mock DOM + MutationObserver shim for lifecycle testing
const htmlContent = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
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
  observers.forEach((o) => {
    if (o.target === el) o.cb();
  });
}

// Import ES modules
const dataMod = await import('../world/incident-data.js');
const { initIncidentGame } = await import('../world/incident.js');

const overlay = document.getElementById('portal-world');
const rootEl = document.getElementById('incident-game');
assert(rootEl !== null && rootEl.dataset.state === 'idle', '#incident-game starts in idle state');

// Initialize game
initIncidentGame(rootEl);

// Open overlay -> briefing
overlay.classList.remove('hidden');
overlay.classList.add('is-active');
triggerMutation(overlay);

assert(rootEl.dataset.state === 'briefing', 'Opening overlay transitions to briefing');
assert(rootEl.textContent.includes('INCIDENT 03:04'), 'Briefing displays INCIDENT 03:04');
assert(rootEl.textContent.includes('payments-api · namespace payments'), 'Briefing displays service/namespace');
assert(rootEl.textContent.includes('Checkout success rate is falling.'), 'Briefing displays lead copy');
assert(rootEl.textContent.includes('You have 60 seconds.'), 'Briefing displays 60 seconds copy');
assert(rootEl.querySelector('.inc-briefing-clock').textContent.trim() === '60', 'Briefing displays 60 on clock');

// Click Start -> running
const startBtn = rootEl.querySelector('#inc-start-btn');
startBtn.dispatchEvent(new window.Event('click'));
assert(rootEl.dataset.state === 'running', 'Clicking Start transitions to running');
assert(rootEl.textContent.includes('Simulated incident, no real cluster'), 'Simulation disclosure present');
assert(rootEl.querySelectorAll('.inc-metric-card').length === 6, 'Dashboard renders 6 telemetry panels');
assert(rootEl.querySelector('#inc-term-out').textContent.includes('[P1 ALERT'), 'Terminal pre-populates with P1 alert and boot logs');
assert(rootEl.querySelector('.inc-spark-slo') !== null && rootEl.querySelector('.inc-spark-area') !== null && rootEl.querySelector('.inc-spark-dot') !== null, 'Sparklines render SLO threshold, filled area, and live dot');
assert(!rootEl.querySelector('button[data-rc="B"]').textContent.includes('v4'), 'Root cause option B is a hypothesis, not a spoiler');

function runCmd(cmd) {
  const input = rootEl.querySelector('#inc-term-input');
  const form = rootEl.querySelector('#inc-term-form');
  input.value = cmd;
  form.dispatchEvent(new window.Event('submit'));
  const outEl = rootEl.querySelector('#inc-term-out');
  return outEl ? outEl.textContent : '';
}

// Verify exact command outputs & aliases
let out = runCmd('help');
assert(out.includes(dataMod.CMD_OUTPUTS.help), 'help prints exact command table');

out = runCmd('kubectl get pods');
assert(out.includes(dataMod.CMD_OUTPUTS.getPods), 'kubectl get pods prints exact output');

runCmd('clear');
assert(rootEl.querySelector('#inc-term-out').textContent === '', 'clear clears terminal');

out = runCmd('kubectl -n payments get pods');
assert(out.includes(dataMod.CMD_OUTPUTS.getPods), 'alias kubectl -n payments get pods works');

out = runCmd('kubectl logs');
assert(out.includes(dataMod.CMD_OUTPUTS.logs), 'alias kubectl logs prints exact 8 lines');

out = runCmd('kubectl describe pod payments-api-7d9c8f6b5-2xk9p');
assert(out.includes(dataMod.CMD_OUTPUTS.describePod), 'kubectl describe pod prints exact detail');

out = runCmd('kubectl rollout history deploy/payments-api');
assert(out.includes(dataMod.CMD_OUTPUTS.rolloutHistory), 'kubectl rollout history prints exact output');

out = runCmd('kubectl describe secret payments-gateway-key');
assert(out.includes(dataMod.CMD_OUTPUTS.describeSecret), 'kubectl describe secret prints exact output');

out = runCmd('curl https://gateway.northwindpay.dev/v1/health');
assert(out.includes(dataMod.CMD_OUTPUTS.curlHealth), 'curl gateway health prints exact 401 JSON');

out = runCmd('dash');
assert(out.includes('PANEL') && out.includes('99.4%') && !out.includes('78.2%'), 'dash prints live telemetry matching dashboard (not frozen 78.2%)');

out = runCmd('foo-typo');
assert(out.includes('incident: command not found: foo-typo. Type help for the commands you have.'), 'Unknown command prints exact not-found line');

out = runCmd('kubectl get secrets');
assert(out.includes(dataMod.CMD_OUTPUTS.sandboxBlocked), 'Unlisted kubectl subcommand prints sandbox message');

out = runCmd('curl https://example.com');
assert(out.includes(dataMod.CMD_OUTPUTS.sandboxBlocked), 'curl to non-gateway host prints sandbox message');

// Restart before declaring root cause must NOT resolve
out = runCmd('kubectl rollout restart deploy/payments-api');
assert(rootEl.dataset.state === 'running', 'rollout restart before declaring root cause does not resolve incident');
assert(out.includes('Declare the root cause first'), 'rollout restart before declaring prompts user to declare root cause');

// Test wrong root cause -> penalty + remaining tries warning
const rcA = rootEl.querySelector('button[data-rc="A"]');
rcA.dispatchEvent(new window.Event('click'));
assert(rootEl.querySelector('#inc-rc-feedback').textContent.includes('2 tries left'), 'Wrong root cause warns player of remaining tries');
assert(rcA.disabled === true, 'Wrong root cause button disabled after click');

// Test destructive scale to 0 updates both dashboard and case-file strip
out = runCmd('kubectl scale deploy/payments-api --replicas=0');
assert(out.includes(dataMod.CMD_OUTPUTS.scaleZero), 'scale --replicas=0 prints scaled');
assert(rootEl.querySelector('#inc-dash-grid').textContent.includes('0.0%') && rootEl.querySelector('#inc-dash-grid').textContent.includes('0/6'), 'scale to 0 drops success to 0.0% and pods to 0/6');
assert(rootEl.querySelector('#inc-case-service').textContent.includes('0/6 pods ready'), 'scale to 0 updates case-file strip to 0/6 pods ready');

// Test delete pod
out = runCmd('kubectl delete pod payments-api-7d9c8f6b5-2xk9p');
assert(out.includes('pod "payments-api-7d9c8f6b5-2xk9p" deleted'), 'delete pod prints exact deletion line');

// Select correct root cause B -> resolving
const rcB = rootEl.querySelector('button[data-rc="B"]');
rcB.dispatchEvent(new window.Event('click'));
assert(rootEl.dataset.state === 'resolving', 'Root cause B unlocks resolving state');

// Select fix 2 -> result
const fix2 = rootEl.querySelector('button[data-fix="2"]');
fix2.dispatchEvent(new window.Event('click'));
assert(rootEl.dataset.state === 'result', 'Fix 2 resolves incident and shows result card');
assert(rootEl.textContent.includes(dataMod.ROOT_CAUSE_SUMMARY), 'Verified run shows full root cause summary on result card');
assert(rootEl.textContent.includes(dataMod.DEBRIEF_NOTE), 'Verified run includes post-solve debrief');
assert(rootEl.textContent.includes(dataMod.DESTRUCTIVE_WARNING), 'Result card shows destructive warning when pods deleted/scaled to 0');

// Test zero-command exploit: clicking B -> 2 without logs/curl does NOT pay +400
rootEl.querySelector('#inc-replay-btn').dispatchEvent(new window.Event('click'));
assert(rootEl.dataset.state === 'briefing', 'Play again returns cleanly to briefing');
rootEl.querySelector('#inc-start-btn').dispatchEvent(new window.Event('click'));
rootEl.querySelector('button[data-rc="B"]').dispatchEvent(new window.Event('click'));
rootEl.querySelector('button[data-fix="2"]').dispatchEvent(new window.Event('click'));
assert(rootEl.dataset.state === 'result', 'Zero-command B->2 finishes');
assert(!rootEl.textContent.includes('Principal on-call') && rootEl.textContent.includes('600/1000'), 'Zero-command panel click cannot get +400 proof bonus (capped at 600)');
assert(!rootEl.textContent.includes('key v4'), 'Unverified run does not spoil key v4 specifics');

// Test verified run: curl /v1/health (or logs) -> B -> rollout restart alias -> 1000/1000
rootEl.querySelector('#inc-replay-btn').dispatchEvent(new window.Event('click'));
rootEl.querySelector('#inc-start-btn').dispatchEvent(new window.Event('click'));
runCmd('curl https://gateway.northwindpay.dev/v1/health');
rootEl.querySelector('button[data-rc="B"]').dispatchEvent(new window.Event('click'));
runCmd('kubectl rollout restart deployment/payments-api -n payments');
assert(rootEl.dataset.state === 'result', 'Verified curl health + B + rollout restart resolves incident');
assert(rootEl.textContent.includes('Principal on-call') && rootEl.textContent.includes('1000/1000'), 'Verified curl/logs run earns full +400 diagnosis bonus (1000/1000)');
assert(rootEl.textContent.includes(dataMod.DEBRIEF_NOTE), 'Resolved card renders debrief note');
assert(rootEl.textContent.includes('2 commands'), 'Command counter accurate');

// Copy fallback when navigator.clipboard is unavailable
rootEl.querySelector('#inc-copy-btn').dispatchEvent(new window.Event('click'));
const fallbackInput = rootEl.querySelector('.inc-copy-fallback');
assert(fallbackInput !== null && fallbackInput.value.includes('1000/1000'), 'Copy result falls back to selected text field when clipboard blocked');

// Test 3 wrong root causes ends run as Escalated WITHOUT spoiling root cause
rootEl.querySelector('#inc-replay-btn').dispatchEvent(new window.Event('click'));
rootEl.querySelector('#inc-start-btn').dispatchEvent(new window.Event('click'));
rootEl.querySelector('button[data-rc="A"]').dispatchEvent(new window.Event('click'));
rootEl.querySelector('button[data-rc="C"]').dispatchEvent(new window.Event('click'));
rootEl.querySelector('button[data-rc="D"]').dispatchEvent(new window.Event('click'));
assert(rootEl.dataset.state === 'result', 'Three wrong root causes ends run in result state');
assert(rootEl.textContent.includes('Escalated') && rootEl.textContent.includes(dataMod.ROOT_CAUSE_HIDDEN) && !rootEl.textContent.includes('key v4'), 'Escalated card hides root cause so replay is not spoiled');
assert(rootEl.textContent.includes('3 wrong diagnoses') && !rootEl.textContent.includes('Timed out'), '3 wrong root causes shows "3 wrong diagnoses" instead of "Timed out · 60s"');

// Test closing overlay resets to idle
overlay.classList.remove('is-active');
overlay.classList.add('is-closing');
triggerMutation(overlay);
assert(rootEl.dataset.state === 'idle' && rootEl.innerHTML === '', 'Closing overlay resets game to idle and clears DOM');

// Verify zero console errors
const errors = getConsoleErrors();
assert(errors.length === 0, `Zero console errors during full incident suite (errors: ${errors.length})`);

teardownDOM();

console.log(`\n==========================================`);
console.log(`INCIDENT PASSED: ${passed}`);
console.log(`INCIDENT FAILED: ${failed}`);
console.log(`==========================================\n`);

process.exit(failed > 0 ? 1 : 0);
