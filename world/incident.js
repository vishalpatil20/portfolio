// WORLD // 02 — 60-Second Incident Game Controller
// Vanilla ES module. Zero external dependencies, zero network calls, zero globals.

import {
  INCIDENT_DURATION_SEC,
  BRIEFING_COPY,
  CASE_FILE,
  WAR_ROOM,
  WAR_ROOM_FEED,
  WAR_ROOM_REACTIONS,
  POD_NAMES,
  PHASE_ANCHORS,
  PHASE_EVENTS,
  BOOT_LOG,
  HELP_ROWS,
  CMD_OUTPUTS,
  ROOT_CAUSE_OPTIONS,
  FIX_OPTIONS,
  SCORE_BANDS,
  DEBRIEF,
  ROOT_CAUSE_SUMMARY,
  ROOT_CAUSE_HIDDEN,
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
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`;
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function formatLiveDash(run) {
  const m = interpolateMetrics(run.elapsedSec);
  const successVal = run.resolved ? '99.3%' : run.scaledToZero ? '0.0%' : `${m.success.toFixed(1)}%`;
  const successTrend = run.resolved ? 'recovering' : run.scaledToZero ? 'down' : 'falling';
  const authVal = run.resolved ? '0' : String(m.auth401);
  const authTrend = run.resolved ? 'steady' : 'rising';
  const podsVal = run.scaledToZero ? '0/6' : run.deletedPodPending ? '5/6' : '6/6';
  const podsTrend = run.scaledToZero ? 'down' : run.deletedPodPending ? 'replacing' : 'steady';
  const narrow = typeof window !== 'undefined' && (window.innerWidth || 1280) <= 640;

  if (narrow) {
    return [
      `checkout success: ${successVal} (${successTrend})`,
      `p99 latency: ${formatLatency(m.p99)} (rising)`,
      `5xx rate: ${m.err5xx.toFixed(1)}% (rising)`,
      `gateway 401/s: ${authVal} (${authTrend})`,
      `retry queue: ${m.retryQ} (rising)`,
      `pods ready: ${podsVal} (${podsTrend})`,
      `node CPU pool-2: ${m.nodeCpu}% (nightly-batch)`
    ].join('\n');
  }

  const row = (label, now, ago, trend) => `${label.padEnd(20)}${now.padEnd(8)}${ago.padEnd(9)}${trend}`;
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

function buildSpark(key, elapsedSec, sloVal, overrideVal) {
  const t = Math.max(0, Math.min(INCIDENT_DURATION_SEC, Math.floor(elapsedSec)));
  const steps = 12;
  const samples = [];
  for (let i = 0; i <= steps; i++) {
    const m = interpolateMetrics(Math.round((t * i) / steps));
    samples.push(overrideVal !== null && i === steps ? overrideVal : m[key]);
  }
  const allVals = [...PHASE_ANCHORS.map((a) => a[key]), ...samples, sloVal];
  const min = Math.min(...allVals);
  const max = Math.max(...allVals);
  const range = max - min || 1;
  const mapY = (v) => 20 - ((v - min) / range) * 16;

  const coords = samples.map((val, idx) => [Number(((idx / steps) * 100).toFixed(1)), Number(mapY(val).toFixed(1))]);
  const linePts = coords.map(([x, y]) => `${x},${y}`).join(' ');
  const [lastX, lastY] = coords[coords.length - 1];
  return { linePts, areaPts: `0,22 ${linePts} 100,22`, lastX, lastY, sloY: Number(mapY(sloVal).toFixed(1)) };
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
  if (run.rootCauseFound && run.provedSecret && run.wrongRootCauseCount === 0) score += 400;
  score -= run.wrongRootCauseCount * 100;
  score += 300;
  score += run.remainingSec * 5;
  if (run.validCommands > 6) score -= (run.validCommands - 6) * 15;
  score -= run.rollbackCount * 60;
  score -= run.destructiveCount * 250;
  return Math.max(0, score);
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

function renderShareCanvas({ score, bandTitle, resolved, elapsed, commands }) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 2400;
  canvas.height = 1260;
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return null;

  ctx.scale(2, 2);
  const mono = '"JetBrains Mono", ui-monospace, monospace';
  const display = '"Space Grotesk", system-ui, sans-serif';
  const pad = 64;
  const rightX = 1200 - pad;
  const bandColor = score >= 800 ? '#4ade80' : score >= 600 ? '#38bdf8' : score >= 400 ? '#fbbf24' : '#f87171';

  // 1. Background (no external or DOM images drawn -> canvas stays untainted)
  ctx.fillStyle = '#07090e';
  ctx.fillRect(0, 0, 1200, 630);

  // 2. Top left
  ctx.font = `600 22px ${mono}`;
  ctx.fillStyle = '#8b95a5';
  ctx.textAlign = 'left';
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0.08em';
  ctx.fillText('INCIDENT 03:04 · payments-api', pad, 88);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

  // 3. Top right
  ctx.fillStyle = '#38bdf8';
  ctx.textAlign = 'right';
  ctx.fillText('myvkserver.online', rightX, 88);
  ctx.textAlign = 'left';

  // 4. Score
  const scoreStr = String(score);
  ctx.font = `700 200px ${display}`;
  ctx.fillStyle = '#f4f6fb';
  ctx.fillText(scoreStr, pad, 330);
  const scoreW = ctx.measureText(scoreStr).width;

  // 5. / 1000
  ctx.font = `600 28px ${mono}`;
  ctx.fillStyle = '#8b95a5';
  ctx.fillText('/ 1000', pad + scoreW + 16, 330);

  // 6. Band pill
  ctx.font = `600 26px ${display}`;
  const pillW = Math.ceil(ctx.measureText(bandTitle).width) + 44;
  drawRoundedRect(ctx, pad, 372, pillW, 52, 999);
  ctx.strokeStyle = bandColor;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = bandColor;
  ctx.fillText(bandTitle, pad + 22, 407);

  // 7. Meta line
  ctx.font = `600 24px ${mono}`;
  ctx.fillStyle = '#c9d2e0';
  const metaText = resolved
    ? `Resolved in ${elapsed}s · ${plural(commands, 'command')}`
    : `Outcome: timed out · ${plural(commands, 'command')}`;
  ctx.fillText(metaText, pad, 478);

  // 8. Hairline
  ctx.strokeStyle = '#1e2733';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, 560);
  ctx.lineTo(rightX, 560);
  ctx.stroke();

  // 9. Footer
  ctx.font = `600 20px ${mono}`;
  ctx.fillStyle = '#8b95a5';
  ctx.fillText('Play it: myvkserver.online/world', pad, 596);
  ctx.textAlign = 'right';
  ctx.fillText('Vishal B Patil', rightX, 596);
  ctx.textAlign = 'left';

  return canvas;
}

function triggerAnchorDownload(href, score, revokeLater = false) {
  if (!href || typeof document === 'undefined') return;
  const a = document.createElement('a');
  a.href = href;
  a.download = `incident-03-04-${score}.png`;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    if (revokeLater && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(href);
    }
  }, 1500);
}

function downloadShareCanvas(canvas, score) {
  if (!canvas) return;
  if (typeof canvas.toBlob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    canvas.toBlob((blob) => {
      if (!blob) {
        triggerAnchorDownload(canvas.toDataURL('image/png'), score, false);
        return;
      }
      triggerAnchorDownload(URL.createObjectURL(blob), score, true);
    }, 'image/png');
  } else if (typeof canvas.toDataURL === 'function') {
    triggerAnchorDownload(canvas.toDataURL('image/png'), score, false);
  }
}

function parseKubectl(tokens) {
  const cleaned = [];
  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === '-n' || tok === '--namespace') {
      if (tokens[i + 1] !== 'payments') return { type: 'sandboxBlocked' };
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
  const isDeploy = (t) => t === 'deploy/payments-api' || t === 'deployment/payments-api';

  if (joined === 'get pods') return { type: 'getPods' };
  if (cleaned[0] === 'logs') {
    if (cleaned.length === 1) return { type: 'logs' };
    if (cleaned.length === 2 && (isDeploy(cleaned[1]) || POD_NAMES.includes(cleaned[1]))) return { type: 'logs' };
    return { type: 'sandboxBlocked' };
  }
  if (cleaned[0] === 'describe' && cleaned[1] === 'pod' && cleaned.length === 3) {
    return POD_NAMES.includes(cleaned[2]) ? { type: 'describePod', pod: cleaned[2] } : { type: 'sandboxBlocked' };
  }
  if (cleaned[0] === 'rollout' && cleaned[1] === 'history' && cleaned.length === 3 && isDeploy(cleaned[2])) {
    return { type: 'rolloutHistory' };
  }
  if (joined === 'describe secret payments-gateway-key') return { type: 'describeSecret' };
  if (cleaned[0] === 'rollout' && cleaned[1] === 'undo' && cleaned.length === 3 && isDeploy(cleaned[2])) {
    return { type: 'rolloutUndo' };
  }
  if (cleaned[0] === 'scale' && cleaned.length === 3 && isDeploy(cleaned[1]) && cleaned[2] === '--replicas=0') {
    return { type: 'scaleZero' };
  }
  if (cleaned[0] === 'delete' && cleaned[1] === 'pod' && cleaned.length === 3 && POD_NAMES.includes(cleaned[2])) {
    return { type: 'deletePod', pod: cleaned[2] };
  }
  if (cleaned[0] === 'rollout' && cleaned[1] === 'restart' && cleaned.length === 3 && isDeploy(cleaned[2])) {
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
  if (cmd === 'kubectl') return parseKubectl(tokens);
  if (cmd === 'curl') {
    const url = tokens[1] || '';
    if (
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
    if (tickInterval) { clearInterval(tickInterval); tickInterval = null; }
    if (autoFlushTimer) { clearTimeout(autoFlushTimer); autoFlushTimer = null; }
    if (scoreRaf && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(scoreRaf); scoreRaf = null; }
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
      provedSecret: false,
      resolved: false,
      timedOut: false,
      rollbackCount: 0,
      destructiveCount: 0,
      scaledToZero: false,
      deletedPodPending: false,
      fixPending: false,
      circuitLogged: false,
      complaintLogged: false,
      warRoomStage: -1,
      feedIdx: 0,
      shownReactions: {},
      announcedMarks: { 30: false, 10: false, 5: false },
      history: [],
      historyIdx: -1
    };
  }

  function pushChatPopup(msg, key = null) {
    if (!dom.chatPopups || !msg) return;
    if (key && run) {
      if (run.shownReactions[key]) return;
      run.shownReactions[key] = true;
    }
    if (run && dom.chatBadge) {
      run.chatCount = (run.chatCount || 0) + 1;
      dom.chatBadge.textContent = String(run.chatCount);
    }
    if (dom.wrTiles && msg.initials) {
      const idx = WAR_ROOM.findIndex((m) => m.initials === msg.initials);
      const tile = idx >= 0 ? dom.wrTiles[idx] : null;
      if (tile) {
        tile.classList.add('inc-is-speaking');
        addTimer(() => tile.classList.remove('inc-is-speaking'), 3000);
      }
    }
    const maxVisible = 1;
    while (dom.chatPopups.children && dom.chatPopups.children.length >= maxVisible) {
      dom.chatPopups.children[0].remove();
    }
    const el = document.createElement('div');
    el.className = `inc-chat-toast inc-tone-${msg.tone || 'cyan'}`;
    el.innerHTML = `<span class="inc-chat-av" aria-hidden="true">${msg.initials}</span><div class="inc-chat-body"><div class="inc-chat-meta"><span class="inc-chat-name">${msg.name}</span><span class="inc-chat-role">${msg.role}</span><span class="inc-chat-ch">Teams</span></div><p class="inc-chat-msg">${msg.text}</p></div>`;
    dom.chatPopups.appendChild(el);
    addTimer(() => {
      if (!el.parentNode) return;
      el.classList.add('inc-is-out');
      addTimer(() => { if (el.parentNode) el.remove(); }, 240);
    }, 5200);
  }

  function writeToTerm(text) {
    if (!dom.termOut) return;
    const div = document.createElement('div');
    div.className = 'inc-term-line';
    div.textContent = text;
    dom.termOut.appendChild(div);
    dom.termOut.scrollTop = dom.termOut.scrollHeight;
  }

  function appendHelpOutput() {
    if (!dom.termOut) return;
    const narrow = typeof window !== 'undefined' && (window.innerWidth || 1280) <= 480;
    if (narrow) {
      writeToTerm(CMD_OUTPUTS.helpCompact);
      return;
    }
    const header = document.createElement('div');
    header.className = 'inc-term-line';
    header.textContent = 'Commands';
    dom.termOut.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'inc-help-grid';
    HELP_ROWS.forEach(([cmd, desc]) => {
      const cEl = document.createElement('span');
      cEl.className = 'inc-help-cmd';
      cEl.textContent = cmd;
      const dEl = document.createElement('span');
      dEl.className = 'inc-help-desc';
      dEl.textContent = desc;
      grid.appendChild(cEl);
      grid.appendChild(dEl);
    });
    dom.termOut.appendChild(grid);
    dom.termOut.scrollTop = dom.termOut.scrollHeight;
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
            writeToTerm(batch);
          }, 2000 - delta);
        }
        return;
      }
      lastAutoAnnounceMs = now;
    }
    writeToTerm(text);
  }

  function updateWarRoom() {
    if (!run || !dom.wrLines || dom.wrLines.length === 0) return;
    const m = interpolateMetrics(run.elapsedSec);
    const stage = run.resolved
      ? 3
      : run.rootCauseFound
        ? 2
        : (run.provedSecret || m.auth401 >= 100)
          ? 1
          : 0;
    if (stage === run.warRoomStage) return;
    run.warRoomStage = stage;
    WAR_ROOM.forEach((member, idx) => {
      if (dom.wrLines[idx]) dom.wrLines[idx].textContent = member.lines[stage];
    });
  }

  function renderBriefing() {
    clearAllTimers();
    resetRunData();
    setState('briefing');
    rootEl.innerHTML = `<div class="inc-briefing">
<div class="inc-pager-bar">
<span class="inc-pager-sev"><span class="inc-pager-dot" aria-hidden="true"></span>P1 · TRIGGERED · 03:04 UTC</span>
<span class="inc-briefing-clock" aria-hidden="true">${INCIDENT_DURATION_SEC}</span>
</div>
<div class="inc-briefing-inner">
<h2 class="inc-briefing-title">${BRIEFING_COPY.title}</h2>
<p class="inc-briefing-sub">${BRIEFING_COPY.subtitle}</p>
<p class="inc-briefing-body">${BRIEFING_COPY.lead}</p>
<p class="inc-briefing-body">${BRIEFING_COPY.sublead}</p>
<div class="inc-pager-meta">${CASE_FILE.map((r) => `<span>${r.label}: ${r.value}</span>`).join('')}</div>
<button type="button" class="inc-btn inc-btn-primary inc-btn-block" id="inc-start-btn">${BRIEFING_COPY.cta}</button>
</div>
</div>`;
    const startBtn = rootEl.querySelector('#inc-start-btn');
    if (startBtn) {
      startBtn.addEventListener('click', startGame);
      if (typeof startBtn.focus === 'function') startBtn.focus({ preventScroll: true });
    }
  }

  function renderActiveShell() {
    const caseRows = CASE_FILE.map((row, idx) =>
      `<div class="inc-case-row"><span class="inc-case-label">${row.label}</span><span class="inc-case-val"${idx === 0 ? ' id="inc-case-service"' : ''}>${row.value}</span></div>`
    ).join('');

    const warRoomTiles = WAR_ROOM.map((m, idx) =>
      `<div class="inc-wr-tile" data-wr-tile="${idx}"><span class="inc-wr-avatar" aria-hidden="true">${m.initials}</span><span class="inc-wr-line" data-wr="${idx}">${m.lines[0]}</span><div class="inc-wr-tag"><span>${m.initials}</span><span class="inc-wr-role">${m.role}</span></div></div>`
    ).join('');

    const rcButtons = ROOT_CAUSE_OPTIONS.map((opt) =>
      `<button type="button" class="inc-option-btn" data-rc="${opt.id}"><span class="inc-option-key">${opt.id}</span><span>${opt.label}</span></button>`
    ).join('');

    const fixButtons = FIX_OPTIONS.map((opt) =>
      `<button type="button" class="inc-option-btn" data-fix="${opt.id}" disabled><span class="inc-option-key">${opt.id}</span><span>${opt.label}</span></button>`
    ).join('');

    rootEl.innerHTML = `<div class="inc-shell">
<div class="inc-sr-only" aria-live="polite" id="inc-sr-timer"></div>
<div class="inc-teams-bar">
<div class="inc-tb-left">
<div class="inc-tb-rec"><span class="inc-rec-dot" aria-hidden="true"></span><span class="inc-clock-value" id="inc-clock" aria-hidden="true">60s</span></div>
<span class="inc-tb-title">P1 Bridge · payments-api</span>
<div class="inc-case-file" aria-label="Incident case file">${caseRows}</div>
</div>
<div class="inc-tb-right">
<span class="inc-tb-pill" aria-hidden="true">People · 9</span>
<span class="inc-tb-pill" aria-hidden="true">Chat <span class="inc-tb-badge" id="inc-chat-badge">0</span></span>
<button type="button" class="inc-tb-leave" id="inc-leave-btn" aria-label="Back to Home">Back</button>
</div>
</div>
<div class="inc-alert-bar" id="inc-alert-bar" hidden></div>
<div class="inc-teams-stage">
<div class="inc-main-col">
<div class="inc-dash-grid" id="inc-dash-grid" aria-label="Service telemetry"></div>
<div class="inc-chat-popups" id="inc-chat-popups" aria-live="off"></div>
<div class="inc-workspace">
<div class="inc-terminal-wrap">
<div class="inc-terminal">
<div class="inc-terminal-bar"><span>Screen Share · payments-api (gke-prod)</span><span>type help</span></div>
<div class="inc-terminal-output" id="inc-term-out" role="log" aria-live="polite"></div>
<form class="inc-terminal-form" id="inc-term-form" autocomplete="off">
<label class="inc-prompt" for="inc-term-input">oncall@prod:~$</label>
<input type="text" id="inc-term-input" class="inc-terminal-input" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="kubectl get pods">
</form>
</div>
<p class="inc-sim-note">Simulated incident, no real cluster</p>
</div>
<section class="inc-decision" aria-label="Incident declaration">
<div class="inc-decision-block">
<div class="inc-decision-head"><h3 class="inc-decision-title">1. Root cause</h3><span class="inc-decision-hint" id="inc-rc-status">wrong pick: -10s</span></div>
<div class="inc-option-list" id="inc-rc-list">${rcButtons}</div>
<p class="inc-feedback" id="inc-rc-feedback" aria-live="polite"></p>
</div>
<div class="inc-decision-block">
<div class="inc-decision-head"><h3 class="inc-decision-title">2. Remediation</h3><span class="inc-decision-hint" id="inc-fix-status">Locked</span></div>
<div class="inc-option-list" id="inc-fix-list">${fixButtons}</div>
<p class="inc-feedback" id="inc-fix-feedback" aria-live="polite"></p>
</div>
</section>
</div>
</div>
<aside class="inc-war-room" id="inc-war-room" aria-label="War room call participants">
<div class="inc-wr-me"><img src="assets/avatar-anime.jpg" alt="You — On-Call IC" class="inc-wr-me-img"><div class="inc-wr-tag"><span>You</span><span class="inc-wr-role">Sharing screen</span></div></div>
${warRoomTiles}
<div class="inc-wr-more" aria-hidden="true">+5 others in bridge</div>
</aside>
</div>
</div>`;

    const q = (sel) => rootEl.querySelector(sel);
    dom = {
      srTimer: q('#inc-sr-timer'), caseService: q('#inc-case-service'), clock: q('#inc-clock'),
      chatBadge: q('#inc-chat-badge'), leaveBtn: q('#inc-leave-btn'),
      wrTiles: Array.from(rootEl.querySelectorAll('.inc-wr-tile')),
      wrLines: Array.from(rootEl.querySelectorAll('.inc-wr-line')),
      chatPopups: q('#inc-chat-popups'),
      alertBar: q('#inc-alert-bar'), dashGrid: q('#inc-dash-grid'), termOut: q('#inc-term-out'),
      termForm: q('#inc-term-form'), termInput: q('#inc-term-input'), rcList: q('#inc-rc-list'),
      rcStatus: q('#inc-rc-status'), rcFeedback: q('#inc-rc-feedback'), fixList: q('#inc-fix-list'),
      fixStatus: q('#inc-fix-status'), fixFeedback: q('#inc-fix-feedback')
    };

    if (dom.leaveBtn) {
      dom.leaveBtn.addEventListener('click', () => {
        const backBtn = document.getElementById('portal-top-back') || document.getElementById('portal-exit-btn');
        if (backBtn) backBtn.click();
      });
    }
    dom.termForm.addEventListener('submit', handleTerminalSubmit);
    dom.termInput.addEventListener('keydown', handleTerminalKeydown);
    dom.rcList.querySelectorAll('button[data-rc]').forEach((b) => b.addEventListener('click', () => handleRootCauseClick(b)));
    dom.fixList.querySelectorAll('button[data-fix]').forEach((b) => b.addEventListener('click', () => handleFixClick(b)));
  }

  function updateDashboard() {
    if (!dom.dashGrid || !run) return;
    const m = interpolateMetrics(run.elapsedSec);

    const podsReady = run.scaledToZero ? '0/6' : run.deletedPodPending ? '5/6' : '6/6';
    if (dom.caseService) dom.caseService.textContent = `payments-api · ${podsReady} pods ready`;

    const mkState = (level) => level === 'ok'
      ? { txt: 'inc-status-ok', card: 'inc-card-ok', hex: '#4ade80' }
      : level === 'warn'
        ? { txt: 'inc-status-warn', card: 'inc-card-warn', hex: '#fbbf24' }
        : { txt: 'inc-status-fail', card: 'inc-card-fail', hex: '#f87171' };

    const sLvl = run.resolved ? 'ok' : (run.scaledToZero || m.success < 92) ? 'fail' : 'warn';
    const pLvl = m.p99 >= 1200 ? 'fail' : m.p99 >= 450 ? 'warn' : 'ok';
    const eLvl = m.err5xx >= 10 ? 'fail' : m.err5xx >= 2 ? 'warn' : 'ok';
    const aLvl = run.resolved ? 'ok' : m.auth401 >= 100 ? 'fail' : 'warn';
    const podLvl = run.scaledToZero ? 'fail' : run.deletedPodPending ? 'warn' : 'ok';
    const cLvl = m.nodeCpu >= 85 ? 'fail' : 'warn';

    const panels = [
      { label: 'Checkout success', value: run.resolved ? '99.3%' : run.scaledToZero ? '0.0%' : `${m.success.toFixed(1)}%`, was: 'was 99.4%', trend: run.resolved ? '↑ recovering' : run.scaledToZero ? '↓ down' : '↓ falling', st: mkState(sLvl), sp: buildSpark('success', run.elapsedSec, 99.0, run.scaledToZero ? 0 : null) },
      { label: 'p99 latency', value: formatLatency(m.p99), was: 'was 310ms', trend: '↑ rising', st: mkState(pLvl), sp: buildSpark('p99', run.elapsedSec, 500, null) },
      { label: '5xx rate', value: `${m.err5xx.toFixed(1)}%`, was: 'was 0.2%', trend: '↑ rising', st: mkState(eLvl), sp: buildSpark('err5xx', run.elapsedSec, 1.0, null) },
      { label: 'Gateway 401/s', value: run.resolved ? '0' : String(m.auth401), was: 'was 0', trend: run.resolved ? '→ steady' : '↑ rising', st: mkState(aLvl), sp: buildSpark('auth401', run.elapsedSec, 5, run.resolved ? 0 : null) },
      { label: 'Pods ready', value: podsReady, was: 'was 6/6', trend: run.scaledToZero ? '↓ down' : run.deletedPodPending ? '↓ replacing' : '→ steady', st: mkState(podLvl), sp: run.scaledToZero ? { linePts: '0,6 50,6 100,20', areaPts: '0,22 0,6 50,6 100,20 100,22', lastX: 100, lastY: 20, sloY: 6 } : { linePts: '0,6 50,6 100,6', areaPts: '0,22 0,6 100,6 100,22', lastX: 100, lastY: 6, sloY: 6 } },
      { label: 'Node CPU (pool-2)', value: `${m.nodeCpu}%`, was: 'nightly-batch', trend: '↑ rising', st: mkState(cLvl), sp: buildSpark('nodeCpu', run.elapsedSec, 80, null) }
    ];

    dom.dashGrid.innerHTML = panels.map((p) =>
      `<div class="inc-metric-card ${p.st.card}"><span class="inc-metric-label">${p.label}</span><span class="inc-metric-value ${p.st.txt}">${p.value}</span><div class="inc-metric-meta"><span>${p.was}</span><span class="inc-metric-trend ${p.st.txt}">${p.trend}</span></div><svg class="inc-spark" viewBox="0 0 100 22" preserveAspectRatio="none" aria-hidden="true"><line class="inc-spark-slo" x1="0" y1="${p.sp.sloY}" x2="100" y2="${p.sp.sloY}"></line><polygon class="inc-spark-area" fill="${p.st.hex}" points="${p.sp.areaPts}"></polygon><polyline class="inc-spark-line" stroke="${p.st.hex}" points="${p.sp.linePts}"></polyline><circle class="inc-spark-dot" cx="${p.sp.lastX}" cy="${p.sp.lastY}" r="2.4" fill="${p.st.hex}"></circle></svg></div>`
    ).join('');

    updateWarRoom();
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
        if (dom.srTimer) dom.srTimer.textContent = `${mark} seconds remaining`;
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

    while (run.feedIdx < WAR_ROOM_FEED.length && run.elapsedSec >= WAR_ROOM_FEED[run.feedIdx].t) {
      pushChatPopup(WAR_ROOM_FEED[run.feedIdx]);
      run.feedIdx += 1;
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
    appendTerminal(BOOT_LOG);
    if (WAR_ROOM_FEED.length > 0 && run.feedIdx === 0) {
      pushChatPopup(WAR_ROOM_FEED[0]);
      run.feedIdx = 1;
    }
    tickInterval = setInterval(updateClock, 250);
    if (dom.termInput) {
      if (typeof dom.termInput.scrollIntoView === 'function') dom.termInput.scrollIntoView({ behavior: 'auto', block: 'center' });
      if (typeof dom.termInput.focus === 'function') dom.termInput.focus();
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
    const firstBtn = targetList ? targetList.querySelector('button:not([disabled])') : null;
    if (firstBtn && typeof firstBtn.focus === 'function') firstBtn.focus();
  }

  function handleTerminalSubmit(e) {
    e.preventDefault();
    if (!run || (state !== 'running' && state !== 'resolving')) return;
    const trimmed = dom.termInput.value.trim();
    dom.termInput.value = '';
    if (!trimmed) return;

    run.history.push(trimmed);
    run.historyIdx = -1;

    const parsed = parseCommand(trimmed);
    if (parsed.type === 'clear') {
      dom.termOut.innerHTML = '';
      return;
    }

    appendTerminal(`oncall@prod:~$ ${trimmed}`);

    if (parsed.type === 'help') {
      run.validCommands += 1;
      appendHelpOutput();
      return;
    }

    if (parsed.type === 'logs' || parsed.type === 'curlHealth') {
      run.validCommands += 1;
      run.provedSecret = true;
      appendTerminal(parsed.type === 'logs' ? CMD_OUTPUTS.logs : CMD_OUTPUTS.curlHealth);
      updateWarRoom();
      pushChatPopup(WAR_ROOM_REACTIONS.proof, 'proof');
      if (state === 'resolving' && dom.rcStatus && dom.rcFeedback) {
        dom.rcStatus.textContent = 'Verified';
        dom.rcFeedback.textContent = 'Evidence verified (+400). Choose remediation.';
        dom.rcFeedback.className = 'inc-feedback inc-status-ok';
      }
      return;
    }

    if (parsed.type === 'describeSecret') {
      run.validCommands += 1;
      appendTerminal(CMD_OUTPUTS.describeSecret);
      pushChatPopup(WAR_ROOM_REACTIONS.secret, 'secret');
      return;
    }

    if (parsed.type === 'rolloutHistory') {
      run.validCommands += 1;
      appendTerminal(CMD_OUTPUTS.rolloutHistory);
      return;
    }

    switch (parsed.type) {
      case 'dash':
        run.validCommands += 1;
        run.elapsedSec = Math.max(0, Math.min(INCIDENT_DURATION_SEC, Math.floor((Date.now() - run.startMs) / 1000) + run.penaltySec));
        updateDashboard();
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
        pushChatPopup(WAR_ROOM_REACTIONS.rollback);
        addTimer(() => {
          if (state === 'running' || state === 'resolving') appendTerminal(CMD_OUTPUTS.rolloutUndoAftermath, true);
        }, 8000);
        break;
      case 'scaleZero':
        run.validCommands += 1;
        run.destructiveCount += 1;
        run.scaledToZero = true;
        appendTerminal(CMD_OUTPUTS.scaleZero);
        pushChatPopup(WAR_ROOM_REACTIONS.destructive);
        updateDashboard();
        break;
      case 'deletePod':
        run.validCommands += 1;
        run.destructiveCount += 1;
        run.deletedPodPending = true;
        appendTerminal(`pod "${parsed.pod}" deleted`);
        pushChatPopup(WAR_ROOM_REACTIONS.destructive);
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
    const opt = ROOT_CAUSE_OPTIONS.find((o) => o.id === btn.getAttribute('data-rc'));
    if (!opt) return;

    if (opt.correct) {
      run.rootCauseFound = true;
      dom.rcList.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      btn.classList.add('inc-is-correct');
      dom.rcStatus.textContent = run.provedSecret ? 'Verified' : 'Unverified';
      dom.rcFeedback.textContent = run.provedSecret
        ? 'Verified with log/gateway evidence (+400). Choose remediation.'
        : 'Right direction — run "kubectl logs" or "curl https://gateway.northwindpay.dev/v1/health" to prove it (+400).';
      dom.rcFeedback.className = run.provedSecret ? 'inc-feedback inc-status-ok' : 'inc-feedback';

      setState('resolving');
      updateWarRoom();
      pushChatPopup(WAR_ROOM_REACTIONS.declared, 'declared');
      dom.fixStatus.textContent = 'Pick one';
      dom.fixList.querySelectorAll('button').forEach((b) => { b.disabled = false; });
      const firstFix = dom.fixList.querySelector('button');
      if (firstFix && typeof firstFix.focus === 'function') firstFix.focus();
    } else {
      run.wrongRootCauseCount += 1;
      run.penaltySec += 10;
      btn.disabled = true;
      btn.classList.add('inc-is-wrong');
      dom.rcFeedback.textContent = 'Not it (-10s, -100 pts). Keep going.';
      dom.rcFeedback.className = 'inc-feedback inc-status-fail';
      pushChatPopup(WAR_ROOM_REACTIONS.wrongPick);
      updateClock();
    }
  }

  function handleFixClick(btn) {
    if (!btn || btn.disabled || state !== 'resolving' || !run || run.fixPending) return;
    const opt = FIX_OPTIONS.find((o) => o.id === btn.getAttribute('data-fix'));
    if (!opt) return;

    if (opt.correct) {
      btn.classList.add('inc-is-correct');
      appendTerminal(CMD_OUTPUTS.rolloutRestart);
      finishGame(true);
      return;
    }

    run.fixPending = true;
    dom.fixList.querySelectorAll('button').forEach((b) => { b.disabled = true; });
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
      if (nextFix && typeof nextFix.focus === 'function') nextFix.focus();
    }, 8000);
  }

  function finishGame(resolved) {
    clearAllTimers();
    if (!run) return;
    run.resolved = resolved;
    if (resolved) {
      run.scaledToZero = false;
      run.deletedPodPending = false;
      updateWarRoom();
    }
    setState('result');

    const finalScore = computeScore(run);
    const band = getScoreBand(finalScore, resolved);
    const bandCls = finalScore >= 600 ? 'inc-status-ok' : finalScore >= 400 ? 'inc-status-warn' : 'inc-status-fail';
    const cardCls = finalScore >= 600 ? 'inc-card-ok' : finalScore >= 400 ? 'inc-card-warn' : 'inc-card-fail';

    const cmdLabel = plural(run.validCommands, 'command');
    const destructiveLabel = plural(run.destructiveCount, 'destructive action');
    const elapsedForCard = resolved ? Math.max(1, run.elapsedSec) : INCIDENT_DURATION_SEC;

    const summaryMeta = resolved
      ? `${elapsedForCard}s · ${cmdLabel} · ${destructiveLabel}`
      : `Timed out · ${INCIDENT_DURATION_SEC}s · ${cmdLabel} · ${destructiveLabel}`;

    const rootCauseLine = !resolved
      ? ROOT_CAUSE_HIDDEN
      : run.provedSecret
        ? ROOT_CAUSE_SUMMARY
        : 'Upstream credential rejection (unverified — inspect logs or curl gateway for +400)';

    const shareQuote = resolved
      ? `I resolved the payments-api outage in ${elapsedForCard}s with ${cmdLabel}. ${finalScore}/1000 (${band.title}). Play it: myvkserver.online/world`
      : `I couldn't stop the payments-api outage in 60s. 0/1000. Play it: myvkserver.online/world`;

    const destructiveHtml = run.destructiveCount > 0
      ? `<p class="inc-result-warning">${DESTRUCTIVE_WARNING}</p>`
      : '';

    const debriefHtml = resolved && run.provedSecret
      ? `<section class="inc-debrief" aria-label="Incident debrief">
<h3 class="inc-debrief-title">${DEBRIEF.heading}</h3>
<ol class="inc-debrief-list">${DEBRIEF.beats.map((b) => `<li class="inc-debrief-beat"><span class="inc-debrief-time">${b.time}</span><span class="inc-debrief-text">${b.text}</span></li>`).join('')}</ol>
<div class="inc-debrief-notes">
<p><span class="inc-debrief-k">Lesson:</span>"${DEBRIEF.lesson}"</p>
<p><span class="inc-debrief-k">What the dashboard hid:</span>"${DEBRIEF.hidden}"</p>
</div>
</section>`
      : '';

    rootEl.innerHTML = `<div class="inc-result-wrap">
<div class="inc-result-card ${cardCls}">
<div class="inc-result-head"><span class="inc-result-eyebrow">INCIDENT 03:04 · payments-api</span><span class="inc-result-domain">myvkserver.online</span></div>
<div class="inc-result-score-row"><span class="inc-result-score" id="inc-final-score">${prefersReducedMotion() ? finalScore : 0}</span><span class="inc-result-denom">/ 1000</span><span class="inc-result-band ${bandCls}">${band.title}</span></div>
<p class="inc-result-verdict">"${band.verdict}"</p>
${destructiveHtml}
<div class="inc-result-meta">
<div class="inc-result-row"><span class="inc-result-key">Root cause</span><span class="inc-result-val">${rootCauseLine}</span></div>
<div class="inc-result-row"><span class="inc-result-key">${resolved ? 'Fixed in' : 'Outcome'}</span><span class="inc-result-val">${summaryMeta}</span></div>
</div>
<p class="inc-result-quote" id="inc-share-quote">"${shareQuote}"</p>
<div id="inc-copy-fallback-slot"></div>
</div>
${debriefHtml}
<div class="inc-result-actions">
<button type="button" class="inc-btn inc-btn-primary" id="inc-copy-btn">Copy result</button>
<button type="button" class="inc-btn" id="inc-dl-btn">Download image</button>
<button type="button" class="inc-btn" id="inc-home-btn">Back to Home</button>
<button type="button" class="inc-btn" id="inc-replay-btn">Play again</button>
</div>
</div>`;

    const scoreEl = rootEl.querySelector('#inc-final-score');
    if (scoreEl && finalScore > 0 && !prefersReducedMotion() && typeof requestAnimationFrame === 'function') {
      const animStart = performance.now ? performance.now() : Date.now();
      const step = (now) => {
        const progress = Math.min(1, ((now || Date.now()) - animStart) / 400);
        scoreEl.textContent = String(Math.round(finalScore * progress));
        if (progress < 1) scoreRaf = requestAnimationFrame(step);
        else { scoreEl.textContent = String(finalScore); scoreRaf = null; }
      };
      scoreRaf = requestAnimationFrame(step);
    } else if (scoreEl) {
      scoreEl.textContent = String(finalScore);
    }

    const copyBtn = rootEl.querySelector('#inc-copy-btn');
    const dlBtn = rootEl.querySelector('#inc-dl-btn');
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
          addTimer(() => { if (copyBtn) copyBtn.textContent = 'Copy result'; }, 2000);
        };
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(shareQuote).then(markCopied).catch(showFallbackField);
        } else {
          showFallbackField();
        }
      });
      if (typeof copyBtn.focus === 'function') copyBtn.focus({ preventScroll: true });
    }

    if (dlBtn) {
      const sharePayload = {
        score: finalScore,
        bandTitle: band.title,
        resolved,
        elapsed: elapsedForCard,
        commands: run.validCommands
      };
      let cachedCanvas = null;
      if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
        document.fonts.ready.then(() => {
          if (state === 'result') cachedCanvas = renderShareCanvas(sharePayload);
        }).catch(() => {});
      }
      dlBtn.addEventListener('click', () => {
        const canvas = cachedCanvas || renderShareCanvas(sharePayload);
        downloadShareCanvas(canvas, finalScore);
      });
    }

    if (replayBtn) replayBtn.addEventListener('click', renderBriefing);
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
    if (isActive && state === 'idle') renderBriefing();
    else if ((isClosed || !isActive) && state !== 'idle') resetToIdle();
  }

  function handleKeydownTrap(e) {
    if (e.key !== 'Tab' || !overlay || !overlay.classList.contains('is-active')) return;
    const focusables = Array.from(
      overlay.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter((el) => {
      if (el.hidden) return false;
      const style = window.getComputedStyle ? window.getComputedStyle(el) : null;
      return !(style && (style.display === 'none' || style.visibility === 'hidden'));
    });
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  document.addEventListener('keydown', handleKeydownTrap);
  if (overlay && typeof MutationObserver === 'function') {
    const observer = new MutationObserver(syncWithOverlay);
    observer.observe(overlay, { attributes: true, attributeFilter: ['class'] });
  }
  syncWithOverlay();
}

if (typeof document !== 'undefined') {
  const boot = () => {
    const el = document.getElementById('incident-game');
    if (el) initIncidentGame(el);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}
