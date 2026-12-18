// WORLD // 02 — 60-Second Incident Game Controller
// Vanilla ES module. Zero external dependencies, zero network calls, zero globals.

import {
  INCIDENT_DURATION_SEC,
  BRIEFING_COPY,
  CASE_FILE,
  POD_NAMES,
  PHASE_ANCHORS,
  PHASE_EVENTS,
  CMD_OUTPUTS,
  ROOT_CAUSE_OPTIONS,
  FIX_OPTIONS,
  SCORE_BANDS,
  ROOT_CAUSE_SUMMARY,
  DESTRUCTIVE_WARNING
} from './incident-data.js';

const initializedRoots = new WeakSet();

function prefersReducedMotion() {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function interpolateMetrics(elapsedSec) {
  const t = Math.max(0, Math.min(INCIDENT_DURATION_SEC, Math.floor(elapsedSec)));
  let a = PHASE_ANCHORS[0];
  let b = PHASE_ANCHORS[PHASE_ANCHORS.length - 1];
  for (let i = 0; i < PHASE_ANCHORS.length - 1; i++) {
    if (t >= PHASE_ANCHORS[i].t && t <= PHASE_ANCHORS[i + 1].t) {
      a = PHASE_ANCHORS[i];
      b = PHASE_ANCHORS[i + 1];
      break;
    }
  }
  const span = b.t - a.t || 1;
  const p = (t - a.t) / span;
  const lerp = (x, y) => x + (y - x) * p;
  return {
    success: lerp(a.success, b.success),
    p99: lerp(a.p99, b.p99),
    err5xx: lerp(a.err5xx, b.err5xx),
    auth401: Math.round(lerp(a.auth401, b.auth401)),
    retryQ: Math.round(lerp(a.retryQ, b.retryQ)),
    nodeCpu: Math.round(lerp(a.nodeCpu, b.nodeCpu))
  };
}

function formatLatency(ms) {
  if (ms >= 1000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.round(ms)}ms`;
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function formatLiveDash(run) {
  const m = interpolateMetrics(run.elapsedSec);
  const successVal = run.resolved
    ? '99.3%'
    : run.scaledToZero
      ? '0.0%'
      : `${m.success.toFixed(1)}%`;
  const successTrend = run.resolved ? 'recovering' : run.scaledToZero ? 'down' : 'falling';
  const authVal = run.resolved ? '0' : String(m.auth401);
  const authTrend = run.resolved ? 'steady' : 'rising';
  const podsVal = run.scaledToZero ? '0/6' : run.deletedPodPending ? '5/6' : '6/6';
  const podsTrend = run.scaledToZero ? 'down' : run.deletedPodPending ? 'replacing' : 'steady';

  const row = (label, now, ago, trend) =>
    `${label.padEnd(21)}${now.padEnd(8)}${ago.padEnd(10)}${trend}`;

  return [
    row('PANEL', 'NOW', '60s AGO', 'TREND'),
    row('checkout success', successVal, '99.4%', successTrend),
    row('p99 latency', formatLatency(m.p99), '310ms', 'rising'),
    row('5xx rate', `${m.err5xx.toFixed(1)}%`, '0.2%', 'rising'),
    row('gateway 401/s', authVal, '0', authTrend),
    row('retry queue depth', String(m.retryQ), '12', 'rising'),
    row('pods ready', podsVal, '6/6', podsTrend),
    row('node CPU (pool-2)', `${m.nodeCpu}%`, '61%', 'rising, nightly-batch')
  ].join('\n');
}

function buildSparklinePoints(key, elapsedSec, invert, overrideVal) {
  const t = Math.max(0, Math.min(INCIDENT_DURATION_SEC, Math.floor(elapsedSec)));
  const samples = [];
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const sampleT = Math.round((t * i) / steps);
    const m = interpolateMetrics(sampleT);
    samples.push(overrideVal !== null && i === steps ? overrideVal : m[key]);
  }
  const allVals = PHASE_ANCHORS.map((a) => a[key]);
  const min = Math.min(...allVals, ...samples);
  const max = Math.max(...allVals, ...samples);
  const range = max - min || 1;

  return samples.map((val, idx) => {
    const x = ((idx / steps) * 100).toFixed(1);
    const norm = (val - min) / range;
    const yVal = invert ? 2 + norm * 14 : 16 - norm * 14;
    return `${x},${yVal.toFixed(1)}`;
  }).join(' ');
}

function getScoreBand(score, resolved) {
  if (!resolved || score <= 0) return SCORE_BANDS[SCORE_BANDS.length - 1];
  for (const band of SCORE_BANDS) {
    if (score >= band.min) return band;
  }
  return SCORE_BANDS[SCORE_BANDS.length - 1];
}

function computeScore(run) {
  if (!run.resolved) return 0;
  let score = 0;
  if (run.rootCauseFound && run.wrongRootCauseCount === 0) score += 400;
  score -= run.wrongRootCauseCount * 100;
  score += 300;
  score += run.remainingSec * 5;
  if (run.validCommands > 6) score -= (run.validCommands - 6) * 15;
  score -= run.rollbackCount * 60;
  score -= run.destructiveCount * 250;
  return Math.max(0, score);
}

function parseKubectl(tokens) {
  // Strip optional -n payments / --namespace payments
  const cleaned = [];
  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === '-n' || tok === '--namespace') {
      const ns = tokens[i + 1];
      if (!ns || ns !== 'payments') return { type: 'sandboxBlocked' };
      i += 1;
      continue;
    }
    if (tok.startsWith('--namespace=')) {
      if (tok !== '--namespace=payments') return { type: 'sandboxBlocked' };
      continue;
    }
    cleaned.push(tok);
  }

  const joined = cleaned.join(' ');
  const isDeployTarget = (t) => t === 'deploy/payments-api' || t === 'deployment/payments-api';

  if (joined === 'get pods') return { type: 'getPods' };
  if (cleaned[0] === 'logs') {
    if (cleaned.length === 1) return { type: 'logs' };
    if (cleaned.length === 2 && (isDeployTarget(cleaned[1]) || POD_NAMES.includes(cleaned[1]))) {
      return { type: 'logs' };
    }
    return { type: 'sandboxBlocked' };
  }
  if (cleaned[0] === 'describe' && cleaned[1] === 'pod' && cleaned.length === 3) {
    if (POD_NAMES.includes(cleaned[2])) return { type: 'describePod', pod: cleaned[2] };
    return { type: 'sandboxBlocked' };
  }
  if (cleaned[0] === 'rollout' && cleaned[1] === 'history' && cleaned.length === 3 && isDeployTarget(cleaned[2])) {
    return { type: 'rolloutHistory' };
  }
  if (joined === 'describe secret payments-gateway-key') {
    return { type: 'describeSecret' };
  }
  if (cleaned[0] === 'rollout' && cleaned[1] === 'undo' && cleaned.length === 3 && isDeployTarget(cleaned[2])) {
    return { type: 'rolloutUndo' };
  }
  if (cleaned[0] === 'scale' && cleaned.length === 3 && isDeployTarget(cleaned[1]) && cleaned[2] === '--replicas=0') {
    return { type: 'scaleZero' };
  }
  if (cleaned[0] === 'delete' && cleaned[1] === 'pod' && cleaned.length === 3 && POD_NAMES.includes(cleaned[2])) {
    return { type: 'deletePod', pod: cleaned[2] };
  }
  if (cleaned[0] === 'rollout' && cleaned[1] === 'restart' && cleaned.length === 3 && isDeployTarget(cleaned[2])) {
    return { type: 'rolloutRestart' };
  }
  return { type: 'sandboxBlocked' };
}

function parseCommand(rawInput) {
  const trimmed = rawInput.trim();
  if (!trimmed) return { type: 'empty' };
  const tokens = trimmed.split(/\s+/);
  const cmd = tokens[0];

  if (trimmed === 'help') return { type: 'help' };
  if (trimmed === 'dash') return { type: 'dash' };
  if (trimmed === 'declare') return { type: 'declare' };
  if (trimmed === 'clear') return { type: 'clear' };

  if (cmd === 'kubectl') {
    return parseKubectl(tokens);
  }

  if (cmd === 'curl') {
    const url = tokens[1] || '';
    if (
      url === 'https://gateway.northwindpay.dev/v1/health' ||
      url.startsWith('https://gateway.northwindpay.dev') ||
      url.startsWith('http://gateway.northwindpay.dev') ||
      url.startsWith('gateway.northwindpay.dev')
    ) {
      return { type: 'curlHealth' };
    }
    return { type: 'sandboxBlocked' };
  }

  return { type: 'notFound', raw: trimmed };
}

export function initIncidentGame(rootEl) {
  if (!rootEl || initializedRoots.has(rootEl)) return;
  initializedRoots.add(rootEl);

  const overlay = rootEl.closest('#portal-world');
  let state = 'idle';
  let tickInterval = null;
  let pendingTimers = [];
  let scoreRaf = null;
  let lastAutoAnnounceMs = 0;
  let queuedAutoLines = [];
  let autoFlushTimer = null;

  let run = null;
  let dom = {};

  function setState(next) {
    state = next;
    rootEl.dataset.state = next;
  }

  function addTimer(fn, ms) {
    const id = setTimeout(() => {
      pendingTimers = pendingTimers.filter((t) => t !== id);
      fn();
    }, ms);
    pendingTimers.push(id);
    return id;
  }

  function clearAllTimers() {
    if (tickInterval) {
      clearInterval(tickInterval);
      tickInterval = null;
    }
    if (autoFlushTimer) {
      clearTimeout(autoFlushTimer);
      autoFlushTimer = null;
    }
    if (scoreRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(scoreRaf);
      scoreRaf = null;
    }
    pendingTimers.forEach((id) => clearTimeout(id));
    pendingTimers = [];
    queuedAutoLines = [];
  }

  function resetRunData() {
    run = {
      startMs: 0,
      elapsedSec: 0,
      remainingSec: INCIDENT_DURATION_SEC,
      penaltySec: 0,
      validCommands: 0,
      wrongRootCauseCount: 0,
      rootCauseFound: false,
      resolved: false,
      timedOut: false,
      rollbackCount: 0,
      destructiveCount: 0,
      scaledToZero: false,
      deletedPodPending: false,
      fixPending: false,
      circuitLogged: false,
      complaintLogged: false,
      announcedMarks: { 30: false, 10: false, 5: false },
      history: [],
      historyIdx: -1
    };
  }

  function appendTerminal(text, isAutomated = false) {
    if (!dom.termOut) return;
    if (isAutomated) {
      const now = Date.now();
      const delta = now - lastAutoAnnounceMs;
      if (delta < 2000) {
        queuedAutoLines.push(text);
        if (!autoFlushTimer) {
          autoFlushTimer = setTimeout(() => {
            autoFlushTimer = null;
            if (!dom.termOut || queuedAutoLines.length === 0) return;
            const batch = queuedAutoLines.join('\n');
            queuedAutoLines = [];
            lastAutoAnnounceMs = Date.now();
            writeToPre(batch);
          }, 2000 - delta);
        }
        return;
      }
      lastAutoAnnounceMs = now;
    }
    writeToPre(text);
  }

  function writeToPre(text) {
    if (!dom.termOut) return;
    const prefix = dom.termOut.textContent ? '\n' : '';
    dom.termOut.textContent += `${prefix}${text}`;
    dom.termOut.scrollTop = dom.termOut.scrollHeight;
  }

  function announceTime(msg) {
    if (dom.srTimer) dom.srTimer.textContent = msg;
  }

  function renderBriefing() {
    clearAllTimers();
    resetRunData();
    setState('briefing');
    rootEl.innerHTML = `
      <div class="inc-briefing">
        <div class="inc-briefing-head">
          <h2 class="inc-briefing-title">${BRIEFING_COPY.title}</h2>
          <span class="inc-briefing-clock" aria-hidden="true">${INCIDENT_DURATION_SEC}</span>
        </div>
        <p class="inc-briefing-sub">${BRIEFING_COPY.subtitle}</p>
        <p class="inc-briefing-body">${BRIEFING_COPY.lead}</p>
        <p class="inc-briefing-body">${BRIEFING_COPY.sublead}</p>
        <button type="button" class="inc-btn inc-btn-primary" id="inc-start-btn">${BRIEFING_COPY.cta}</button>
      </div>
    `;
    const startBtn = rootEl.querySelector('#inc-start-btn');
    if (startBtn) {
      startBtn.addEventListener('click', startGame);
      if (typeof startBtn.focus === 'function') {
        startBtn.focus({ preventScroll: true });
      }
    }
  }

  function renderActiveShell() {
    const caseRows = CASE_FILE.map((row, idx) => `
      <div class="inc-case-row">
        <span class="inc-case-label">${row.label}</span>
        <span class="inc-case-val"${idx === 0 ? ' id="inc-case-service"' : ''}>${row.value}</span>
      </div>
    `).join('');

    const rcButtons = ROOT_CAUSE_OPTIONS.map((opt) => `
      <button type="button" class="inc-option-btn" data-rc="${opt.id}">
        <span class="inc-option-key">${opt.id}</span>
        <span>${opt.label}</span>
      </button>
    `).join('');

    const fixButtons = FIX_OPTIONS.map((opt) => `
      <button type="button" class="inc-option-btn" data-fix="${opt.id}" disabled>
        <span class="inc-option-key">${opt.id}</span>
        <span>${opt.label}</span>
      </button>
    `).join('');

    rootEl.innerHTML = `
      <div class="inc-shell">
        <div class="inc-sr-only" aria-live="polite" id="inc-sr-timer"></div>

        <div class="inc-top-strip">
          <div class="inc-case-file" aria-label="Incident case file">${caseRows}</div>
          <div class="inc-clock-box">
            <span class="inc-clock-label">Remaining</span>
            <span class="inc-clock-value" id="inc-clock" aria-hidden="true">60s</span>
          </div>
        </div>

        <div class="inc-alert-bar" id="inc-alert-bar" hidden></div>

        <div class="inc-dash-grid" id="inc-dash-grid" aria-label="Service telemetry"></div>

        <div class="inc-workspace">
          <div class="inc-terminal-wrap">
            <div class="inc-terminal">
              <div class="inc-terminal-bar">
                <span>payments-api · gke-prod</span>
                <span>type help for commands</span>
              </div>
              <pre class="inc-terminal-output" id="inc-term-out" aria-live="polite"></pre>
              <form class="inc-terminal-form" id="inc-term-form" autocomplete="off">
                <label class="inc-prompt" for="inc-term-input">oncall@prod:~$</label>
                <input
                  type="text"
                  id="inc-term-input"
                  class="inc-terminal-input"
                  spellcheck="false"
                  autocapitalize="off"
                  autocomplete="off"
                  placeholder="kubectl get pods"
                >
              </form>
            </div>
            <p class="inc-sim-note">Simulated incident, no real cluster</p>
          </div>

          <section class="inc-decision" aria-label="Incident declaration">
            <div class="inc-decision-block">
              <div class="inc-decision-head">
                <h3 class="inc-decision-title">1. Root cause</h3>
                <span class="inc-decision-hint" id="inc-rc-status">Pick one</span>
              </div>
              <div class="inc-option-list" id="inc-rc-list">${rcButtons}</div>
              <p class="inc-feedback" id="inc-rc-feedback" aria-live="polite"></p>
            </div>

            <div class="inc-decision-block">
              <div class="inc-decision-head">
                <h3 class="inc-decision-title">2. Remediation</h3>
                <span class="inc-decision-hint" id="inc-fix-status">Locked</span>
              </div>
              <div class="inc-option-list" id="inc-fix-list">${fixButtons}</div>
              <p class="inc-feedback" id="inc-fix-feedback" aria-live="polite"></p>
            </div>
          </section>
        </div>
      </div>
    `;

    dom = {
      srTimer: rootEl.querySelector('#inc-sr-timer'),
      caseService: rootEl.querySelector('#inc-case-service'),
      clock: rootEl.querySelector('#inc-clock'),
      alertBar: rootEl.querySelector('#inc-alert-bar'),
      dashGrid: rootEl.querySelector('#inc-dash-grid'),
      termOut: rootEl.querySelector('#inc-term-out'),
      termForm: rootEl.querySelector('#inc-term-form'),
      termInput: rootEl.querySelector('#inc-term-input'),
      rcList: rootEl.querySelector('#inc-rc-list'),
      rcStatus: rootEl.querySelector('#inc-rc-status'),
      rcFeedback: rootEl.querySelector('#inc-rc-feedback'),
      fixList: rootEl.querySelector('#inc-fix-list'),
      fixStatus: rootEl.querySelector('#inc-fix-status'),
      fixFeedback: rootEl.querySelector('#inc-fix-feedback')
    };

    dom.termForm.addEventListener('submit', handleTerminalSubmit);
    dom.termInput.addEventListener('keydown', handleTerminalKeydown);
    dom.rcList.querySelectorAll('button[data-rc]').forEach((btn) => {
      btn.addEventListener('click', () => handleRootCauseClick(btn));
    });
    dom.fixList.querySelectorAll('button[data-fix]').forEach((btn) => {
      btn.addEventListener('click', () => handleFixClick(btn));
    });
  }

  function updateDashboard() {
    if (!dom.dashGrid || !run) return;
    const m = interpolateMetrics(run.elapsedSec);

    const successVal = run.resolved
      ? '99.3%'
      : run.scaledToZero
        ? '0.0%'
        : `${m.success.toFixed(1)}%`;
    const successTrend = run.resolved
      ? { text: '↑ recovering', cls: 'inc-status-ok', stroke: '#4ade80' }
      : run.scaledToZero
        ? { text: '↓ down', cls: 'inc-status-fail', stroke: '#f87171' }
        : m.success < 92
          ? { text: '↓ falling', cls: 'inc-status-fail', stroke: '#f87171' }
          : { text: '↓ falling', cls: 'inc-status-warn', stroke: '#fbbf24' };

    const p99Cls = m.p99 >= 1200 ? 'inc-status-fail' : m.p99 >= 450 ? 'inc-status-warn' : 'inc-status-ok';
    const p99Stroke = m.p99 >= 1200 ? '#f87171' : m.p99 >= 450 ? '#fbbf24' : '#4ade80';

    const errCls = m.err5xx >= 10 ? 'inc-status-fail' : m.err5xx >= 2 ? 'inc-status-warn' : 'inc-status-ok';
    const errStroke = m.err5xx >= 10 ? '#f87171' : m.err5xx >= 2 ? '#fbbf24' : '#4ade80';

    const authVal = run.resolved ? '0' : String(m.auth401);
    const authTrend = run.resolved
      ? { text: '→ steady', cls: 'inc-status-ok', stroke: '#4ade80' }
      : m.auth401 >= 100
        ? { text: '↑ rising', cls: 'inc-status-fail', stroke: '#f87171' }
        : { text: '↑ rising', cls: 'inc-status-warn', stroke: '#fbbf24' };

    const podsReady = run.scaledToZero ? '0/6' : run.deletedPodPending ? '5/6' : '6/6';
    if (dom.caseService) {
      dom.caseService.textContent = `payments-api · ${podsReady} pods ready`;
    }
    const podsTrend = run.scaledToZero
      ? { text: '↓ down', cls: 'inc-status-fail', stroke: '#f87171' }
      : run.deletedPodPending
        ? { text: '↓ replacing', cls: 'inc-status-warn', stroke: '#fbbf24' }
        : { text: '→ steady', cls: 'inc-status-ok', stroke: '#4ade80' };

    const cpuCls = m.nodeCpu >= 85 ? 'inc-status-fail' : 'inc-status-warn';
    const cpuStroke = m.nodeCpu >= 85 ? '#f87171' : '#fbbf24';

    const panels = [
      {
        label: 'Checkout success',
        value: successVal,
        was: 'was 99.4%',
        trend: successTrend.text,
        cls: successTrend.cls,
        stroke: successTrend.stroke,
        pts: buildSparklinePoints('success', run.elapsedSec, false, run.scaledToZero ? 0 : null)
      },
      {
        label: 'p99 latency',
        value: formatLatency(m.p99),
        was: 'was 310ms',
        trend: '↑ rising',
        cls: p99Cls,
        stroke: p99Stroke,
        pts: buildSparklinePoints('p99', run.elapsedSec, false, null)
      },
      {
        label: '5xx rate',
        value: `${m.err5xx.toFixed(1)}%`,
        was: 'was 0.2%',
        trend: '↑ rising',
        cls: errCls,
        stroke: errStroke,
        pts: buildSparklinePoints('err5xx', run.elapsedSec, false, null)
      },
      {
        label: 'Gateway 401/s',
        value: authVal,
        was: 'was 0',
        trend: authTrend.text,
        cls: authTrend.cls,
        stroke: authTrend.stroke,
        pts: buildSparklinePoints('auth401', run.elapsedSec, false, run.resolved ? 0 : null)
      },
      {
        label: 'Pods ready',
        value: podsReady,
        was: 'was 6/6',
        trend: podsTrend.text,
        cls: podsTrend.cls,
        stroke: podsTrend.stroke,
        pts: run.scaledToZero ? '0,4 50,4 100,16' : '0,8 50,8 100,8'
      },
      {
        label: 'Node CPU (pool-2)',
        value: `${m.nodeCpu}%`,
        was: 'nightly-batch',
        trend: '↑ rising',
        cls: cpuCls,
        stroke: cpuStroke,
        pts: buildSparklinePoints('nodeCpu', run.elapsedSec, false, null)
      }
    ];

    dom.dashGrid.innerHTML = panels.map((p) => `
      <div class="inc-metric-card">
        <span class="inc-metric-label">${p.label}</span>
        <span class="inc-metric-value ${p.cls}">${p.value}</span>
        <div class="inc-metric-meta">
          <span>${p.was}</span>
          <span class="inc-metric-trend ${p.cls}">${p.trend}</span>
        </div>
        <svg class="inc-spark" viewBox="0 0 100 18" preserveAspectRatio="none" aria-hidden="true">
          <polyline class="inc-spark-line" stroke="${p.stroke}" points="${p.pts}"></polyline>
        </svg>
      </div>
    `).join('');
  }

  function updateClock() {
    if (!run || !dom.clock) return;
    const rawElapsed = Math.floor((Date.now() - run.startMs) / 1000) + run.penaltySec;
    run.elapsedSec = Math.max(0, Math.min(INCIDENT_DURATION_SEC, rawElapsed));
    run.remainingSec = Math.max(0, INCIDENT_DURATION_SEC - run.elapsedSec);

    dom.clock.textContent = `${run.remainingSec}s`;
    dom.clock.classList.toggle('inc-is-warn', run.remainingSec <= 30 && run.remainingSec > 10);
    dom.clock.classList.toggle('inc-is-crit', run.remainingSec <= 10);

    [30, 10, 5].forEach((mark) => {
      if (run.remainingSec <= mark && !run.announcedMarks[mark] && run.remainingSec > 0) {
        run.announcedMarks[mark] = true;
        announceTime(`${mark} seconds remaining`);
      }
    });

    if (run.elapsedSec >= PHASE_EVENTS.circuitOpenSec && !run.circuitLogged) {
      run.circuitLogged = true;
      appendTerminal(PHASE_EVENTS.circuitOpenText, true);
    }

    if (run.elapsedSec >= PHASE_EVENTS.complaintSec && !run.complaintLogged) {
      run.complaintLogged = true;
      if (dom.alertBar) {
        dom.alertBar.textContent = PHASE_EVENTS.complaintText;
        dom.alertBar.hidden = false;
      }
      appendTerminal(PHASE_EVENTS.complaintText, true);
    }

    updateDashboard();

    if (run.remainingSec <= 0) {
      run.timedOut = true;
      finishGame(false);
    }
  }

  function startGame() {
    clearAllTimers();
    resetRunData();
    run.startMs = Date.now();
    setState('running');
    renderActiveShell();
    updateClock();
    appendTerminal('INCIDENT 03:04 · payments-api · namespace payments\nType "help" to inspect the cluster, or "declare" when ready.');
    tickInterval = setInterval(updateClock, 250);
    if (dom.termInput) {
      if (typeof dom.termInput.scrollIntoView === 'function') {
        dom.termInput.scrollIntoView({ behavior: 'auto', block: 'center' });
      }
      if (typeof dom.termInput.focus === 'function') {
        dom.termInput.focus();
      }
    }
  }

  function handleTerminalKeydown(e) {
    if (!run || !dom.termInput) return;
    if (e.key === 'ArrowUp' && run.history.length > 0) {
      e.preventDefault();
      if (run.historyIdx < run.history.length - 1) run.historyIdx += 1;
      dom.termInput.value = run.history[run.history.length - 1 - run.historyIdx];
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (run.historyIdx > 0) {
        run.historyIdx -= 1;
        dom.termInput.value = run.history[run.history.length - 1 - run.historyIdx];
      } else {
        run.historyIdx = -1;
        dom.termInput.value = '';
      }
    }
  }

  function focusDecisionPanel() {
    const targetList = state === 'resolving' ? dom.fixList : dom.rcList;
    if (!targetList) return;
    const firstBtn = targetList.querySelector('button:not([disabled])');
    if (firstBtn && typeof firstBtn.focus === 'function') {
      firstBtn.focus();
    }
  }

  function handleTerminalSubmit(e) {
    e.preventDefault();
    if (!run || (state !== 'running' && state !== 'resolving')) return;
    const raw = dom.termInput.value;
    dom.termInput.value = '';
    const trimmed = raw.trim();
    if (!trimmed) return;

    run.history.push(trimmed);
    run.historyIdx = -1;

    const parsed = parseCommand(trimmed);
    if (parsed.type === 'clear') {
      dom.termOut.textContent = '';
      return;
    }

    appendTerminal(`oncall@prod:~$ ${trimmed}`);

    const staticMap = {
      help: CMD_OUTPUTS.help,
      logs: CMD_OUTPUTS.logs,
      rolloutHistory: CMD_OUTPUTS.rolloutHistory,
      describeSecret: CMD_OUTPUTS.describeSecret,
      curlHealth: CMD_OUTPUTS.curlHealth
    };
    if (staticMap[parsed.type]) {
      run.validCommands += 1;
      appendTerminal(staticMap[parsed.type]);
      return;
    }

    switch (parsed.type) {
      case 'dash':
        run.validCommands += 1;
        appendTerminal(formatLiveDash(run));
        break;
      case 'declare':
        run.validCommands += 1;
        focusDecisionPanel();
        break;
      case 'getPods':
        run.validCommands += 1;
        appendTerminal(run.scaledToZero ? CMD_OUTPUTS.getPodsScaledZero : CMD_OUTPUTS.getPods);
        break;
      case 'describePod':
        run.validCommands += 1;
        appendTerminal(
          parsed.pod === 'payments-api-7d9c8f6b5-2xk9p'
            ? CMD_OUTPUTS.describePod
            : CMD_OUTPUTS.describePod.replace('payments-api-7d9c8f6b5-2xk9p', parsed.pod)
        );
        break;
      case 'rolloutUndo':
        run.validCommands += 1;
        run.rollbackCount += 1;
        appendTerminal(CMD_OUTPUTS.rolloutUndo);
        addTimer(() => {
          if (state === 'running' || state === 'resolving') appendTerminal(CMD_OUTPUTS.rolloutUndoAftermath, true);
        }, 8000);
        break;
      case 'scaleZero':
        run.validCommands += 1;
        run.destructiveCount += 1;
        run.scaledToZero = true;
        appendTerminal(CMD_OUTPUTS.scaleZero);
        updateDashboard();
        break;
      case 'deletePod':
        run.validCommands += 1;
        run.destructiveCount += 1;
        run.deletedPodPending = true;
        appendTerminal(`pod "${parsed.pod}" deleted`);
        updateDashboard();
        addTimer(() => {
          if (run && (state === 'running' || state === 'resolving')) {
            run.deletedPodPending = false;
            updateDashboard();
          }
        }, 3000);
        break;
      case 'rolloutRestart':
        run.validCommands += 1;
        if (!run.rootCauseFound) {
          appendTerminal('Declare the root cause first before restarting production (type "declare" or use the panel).');
          break;
        }
        appendTerminal(CMD_OUTPUTS.rolloutRestart);
        finishGame(true);
        break;
      case 'sandboxBlocked':
        appendTerminal(CMD_OUTPUTS.sandboxBlocked);
        break;
      default:
        appendTerminal(`incident: command not found: ${parsed.raw}. Type help for the commands you have.`);
        break;
    }
  }

  function handleRootCauseClick(btn) {
    if (!btn || btn.disabled || state !== 'running' || !run) return;

    const id = btn.getAttribute('data-rc');
    const opt = ROOT_CAUSE_OPTIONS.find((o) => o.id === id);
    if (!opt) return;

    if (opt.correct) {
      run.rootCauseFound = true;
      dom.rcList.querySelectorAll('button').forEach((b) => {
        b.disabled = true;
      });
      btn.classList.add('inc-is-correct');
      dom.rcStatus.textContent = 'Confirmed';
      dom.rcFeedback.textContent = 'Root cause confirmed. Select the remediation.';
      dom.rcFeedback.className = 'inc-feedback inc-status-ok';

      setState('resolving');
      dom.fixStatus.textContent = 'Pick one';
      dom.fixList.querySelectorAll('button').forEach((b) => {
        b.disabled = false;
      });
      const firstFix = dom.fixList.querySelector('button');
      if (firstFix && typeof firstFix.focus === 'function') {
        firstFix.focus();
      }
    } else {
      run.wrongRootCauseCount += 1;
      run.penaltySec += 6;
      btn.disabled = true;
      btn.classList.add('inc-is-wrong');
      dom.rcFeedback.textContent = 'Not it. Keep looking.';
      dom.rcFeedback.className = 'inc-feedback inc-status-fail';

      if (run.wrongRootCauseCount >= 3) {
        finishGame(false);
        return;
      }
      updateClock();
    }
  }

  function handleFixClick(btn) {
    if (!btn || btn.disabled || state !== 'resolving' || !run || run.fixPending) return;

    const id = btn.getAttribute('data-fix');
    const opt = FIX_OPTIONS.find((o) => o.id === id);
    if (!opt) return;

    if (opt.correct) {
      btn.classList.add('inc-is-correct');
      appendTerminal(CMD_OUTPUTS.rolloutRestart);
      finishGame(true);
      return;
    }

    run.fixPending = true;
    dom.fixList.querySelectorAll('button').forEach((b) => {
      b.disabled = true;
    });
    btn.classList.add('inc-is-wrong');
    dom.fixStatus.textContent = 'Verifying...';
    dom.fixFeedback.textContent = 'Applying change — watching metrics for 8s...';
    dom.fixFeedback.className = 'inc-feedback';

    if (opt.action === 'rollback') {
      run.rollbackCount += 1;
      appendTerminal(CMD_OUTPUTS.rolloutUndo);
    } else {
      appendTerminal(CMD_OUTPUTS.scaleNodesStart);
    }

    addTimer(() => {
      if (!run || state !== 'resolving') return;
      run.fixPending = false;
      appendTerminal(
        opt.action === 'rollback' ? CMD_OUTPUTS.rolloutUndoAftermath : CMD_OUTPUTS.scaleNodesAftermath,
        true
      );
      dom.fixStatus.textContent = 'Pick one';
      dom.fixFeedback.textContent = 'No recovery. Try another fix.';
      dom.fixFeedback.className = 'inc-feedback inc-status-fail';
      dom.fixList.querySelectorAll('button').forEach((b) => {
        if (!b.classList.contains('inc-is-wrong')) b.disabled = false;
      });
      const nextFix = dom.fixList.querySelector('button:not([disabled])');
      if (nextFix && typeof nextFix.focus === 'function') {
        nextFix.focus();
      }
    }, 8000);
  }

  function finishGame(resolved) {
    clearAllTimers();
    if (!run) return;
    run.resolved = resolved;
    if (resolved) {
      run.scaledToZero = false;
      run.deletedPodPending = false;
    }
    setState('result');

    const finalScore = computeScore(run);
    const band = getScoreBand(finalScore, resolved);
    const bandCls = finalScore >= 600
      ? 'inc-status-ok'
      : finalScore >= 400
        ? 'inc-status-warn'
        : 'inc-status-fail';

    const cmdLabel = plural(run.validCommands, 'command');
    const destructiveLabel = plural(run.destructiveCount, 'destructive action');
    const elapsedForCard = run.timedOut ? INCIDENT_DURATION_SEC : Math.max(1, run.elapsedSec);
    const summaryMeta = resolved
      ? `${elapsedForCard}s · ${cmdLabel} · ${destructiveLabel}`
      : run.timedOut
        ? `Timed out · ${INCIDENT_DURATION_SEC}s · ${cmdLabel} · ${destructiveLabel}`
        : `3 wrong diagnoses · ${elapsedForCard}s · ${cmdLabel} · ${destructiveLabel}`;

    const shareQuote = resolved
      ? `I found the expired gateway credential in ${elapsedForCard}s with ${cmdLabel}. ${finalScore}/1000. Play the outage: myvkserver.online`
      : run.timedOut
        ? `I couldn't stop the payments-api outage in 60s. 0/1000. Play the outage: myvkserver.online`
        : `I escalated the payments-api outage after 3 wrong diagnoses in ${elapsedForCard}s. 0/1000. Play the outage: myvkserver.online`;

    const destructiveHtml = run.destructiveCount > 0
      ? `<p class="inc-result-warning">${DESTRUCTIVE_WARNING}</p>`
      : '';

    rootEl.innerHTML = `
      <div class="inc-result-wrap">
        <div class="inc-result-card">
          <span class="inc-result-eyebrow">INCIDENT 03:04 · payments-api</span>
          <div class="inc-result-score-row">
            <span class="inc-result-score" id="inc-final-score">${prefersReducedMotion() ? finalScore : 0}</span>
            <span class="inc-result-band ${bandCls}">${band.title}</span>
          </div>
          <p class="inc-result-verdict">"${band.verdict}"</p>
          ${destructiveHtml}
          <div class="inc-result-meta">
            <div class="inc-result-row">
              <span class="inc-result-key">Root cause</span>
              <span class="inc-result-val">${ROOT_CAUSE_SUMMARY}</span>
            </div>
            <div class="inc-result-row">
              <span class="inc-result-key">${resolved ? 'Fixed in' : 'Outcome'}</span>
              <span class="inc-result-val">${summaryMeta}</span>
            </div>
          </div>
          <p class="inc-result-quote" id="inc-share-quote">"${shareQuote}"</p>
          <div id="inc-copy-fallback-slot"></div>
        </div>
        <div class="inc-result-actions">
          <button type="button" class="inc-btn inc-btn-primary" id="inc-copy-btn">Copy result</button>
          <button type="button" class="inc-btn" id="inc-replay-btn">Play again</button>
          <button type="button" class="inc-btn" id="inc-home-btn">Back to Home</button>
        </div>
      </div>
    `;

    const scoreEl = rootEl.querySelector('#inc-final-score');
    if (scoreEl && finalScore > 0 && !prefersReducedMotion() && typeof requestAnimationFrame === 'function') {
      const animStart = performance.now ? performance.now() : Date.now();
      const step = (now) => {
        const elapsed = (now || Date.now()) - animStart;
        const progress = Math.min(1, elapsed / 400);
        scoreEl.textContent = String(Math.round(finalScore * progress));
        if (progress < 1) {
          scoreRaf = requestAnimationFrame(step);
        } else {
          scoreEl.textContent = String(finalScore);
          scoreRaf = null;
        }
      };
      scoreRaf = requestAnimationFrame(step);
    } else if (scoreEl) {
      scoreEl.textContent = String(finalScore);
    }

    const copyBtn = rootEl.querySelector('#inc-copy-btn');
    const replayBtn = rootEl.querySelector('#inc-replay-btn');
    const homeBtn = rootEl.querySelector('#inc-home-btn');
    const fallbackSlot = rootEl.querySelector('#inc-copy-fallback-slot');

    const showFallbackField = () => {
      if (!fallbackSlot) return;
      fallbackSlot.innerHTML = '';
      const input = document.createElement('input');
      input.type = 'text';
      input.readOnly = true;
      input.className = 'inc-copy-fallback';
      input.value = shareQuote;
      input.setAttribute('aria-label', 'Result text to copy');
      fallbackSlot.appendChild(input);
      if (typeof input.focus === 'function') input.focus();
      if (typeof input.select === 'function') input.select();
    };

    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        const markCopied = () => {
          copyBtn.textContent = 'Copied';
          addTimer(() => {
            if (copyBtn) copyBtn.textContent = 'Copy result';
          }, 2000);
        };
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(shareQuote).then(markCopied).catch(showFallbackField);
        } else {
          showFallbackField();
        }
      });
      if (typeof copyBtn.focus === 'function') {
        copyBtn.focus({ preventScroll: true });
      }
    }

    if (replayBtn) {
      replayBtn.addEventListener('click', renderBriefing);
    }

    if (homeBtn) {
      homeBtn.addEventListener('click', () => {
        const backBtn = document.getElementById('portal-top-back') || document.getElementById('portal-exit-btn');
        if (backBtn) backBtn.click();
      });
    }
  }

  function resetToIdle() {
    clearAllTimers();
    run = null;
    dom = {};
    rootEl.innerHTML = '';
    setState('idle');
  }

  function syncWithOverlay() {
    if (!overlay) return;
    const isActive = overlay.classList.contains('is-active');
    const isClosed = overlay.classList.contains('is-closing') || overlay.classList.contains('hidden');
    if (isActive && state === 'idle') {
      renderBriefing();
    } else if ((isClosed || !isActive) && state !== 'idle') {
      resetToIdle();
    }
  }

  // Focus trap inside overlay while open
  function handleKeydownTrap(e) {
    if (e.key !== 'Tab' || !overlay || !overlay.classList.contains('is-active')) return;
    const focusables = Array.from(
      overlay.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter((el) => {
      if (el.hidden) return false;
      const style = window.getComputedStyle ? window.getComputedStyle(el) : null;
      if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
      return true;
    });
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  document.addEventListener('keydown', handleKeydownTrap);

  if (overlay && typeof MutationObserver === 'function') {
    const observer = new MutationObserver(syncWithOverlay);
    observer.observe(overlay, { attributes: true, attributeFilter: ['class'] });
  }

  syncWithOverlay();
}

// Auto-mount once when loaded as <script type="module" src="/world/incident.js">
if (typeof document !== 'undefined') {
  const boot = () => {
    const el = document.getElementById('incident-game');
    if (el) initIncidentGame(el);
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}
