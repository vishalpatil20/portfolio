// WORLD // 02 — 60-Second Incident Game Data
// Pure static scenario data: zero network calls, zero randomness.

export const INCIDENT_DURATION_SEC = 60;

export const BRIEFING_COPY = {
  title: 'INCIDENT 03:04',
  subtitle: 'payments-api · namespace payments',
  lead: 'Checkout success rate is falling.',
  sublead: 'You have 60 seconds.',
  cta: 'Start'
};

export const CASE_FILE = [
  { label: 'Service', value: 'payments-api · 6/6 pods ready' },
  { label: 'Last deploy', value: 'revision 3 (2.14.0), 6m ago' }
];

export const WAR_ROOM = [
  {
    role: 'SRE lead',
    initials: 'RS',
    lines: [
      'Reproducing on my side.',
      "It's 401s, not our 5xx.",
      "What's your call?",
      'Pods picked up v5. Green.'
    ]
  },
  {
    role: 'Payments PM',
    initials: 'MK',
    lines: [
      'Checkout is down. How bad?',
      'Two merchants asking for an update.',
      'Say it and we ship the fix.',
      'Merchants updated.'
    ]
  },
  {
    role: 'Director',
    initials: 'AV',
    lines: [
      "What's the ETA?",
      'Is this customer facing?',
      'Then what are you waiting for?',
      'Good. Write it up.'
    ]
  }
];

export const WAR_ROOM_FEED = [
  { t: 1, initials: 'PG', name: 'PagerBot', role: 'Incident Bot', tone: 'fail', text: 'P1 #0304 triggered — payments-api checkout < 99%. You are IC.' },
  { t: 4, initials: 'MK', name: 'Meera K.', role: 'Payments PM', tone: 'warn', text: 'Checkout conversion is tanking. How bad is this?' },
  { t: 8, initials: 'AV', name: 'Arjun V.', role: 'VP Eng', tone: 'fail', text: "Joining the bridge. What's our ETA to mitigate?" },
  { t: 13, initials: 'RS', name: 'Rohan S.', role: 'SRE Lead', tone: 'cyan', text: 'Reproducing from europe-west1 — seeing 502s at checkout.' },
  { t: 18, initials: 'KT', name: 'Karan T.', role: 'Platform', tone: 'warn', text: 'Pool-2 CPU is at 90% from nightly-batch, might be unrelated.' },
  { t: 24, initials: 'SN', name: 'Sneha N.', role: 'Backend', tone: 'cyan', text: 'My 2.14.0 deploy 6m ago only changed log format & retry count.' },
  { t: 30, initials: 'PD', name: 'Priya D.', role: 'Support Lead', tone: 'warn', text: 'Merchant queue blowing up — 4 enterprise accounts pinging us.' },
  { t: 37, initials: 'AV', name: 'Arjun V.', role: 'VP Eng', tone: 'fail', text: 'Execs asking if we need to post on status.northwindpay.dev.' },
  { t: 45, initials: 'PD', name: 'Priya D.', role: 'Support Lead', tone: 'fail', text: 'Escalated ticket: card declined at checkout for live merchant.' },
  { t: 52, initials: 'MK', name: 'Meera K.', role: 'Payments PM', tone: 'fail', text: 'Under 10s to SLA breach — do we have a fix ready?!' }
];

export const WAR_ROOM_REACTIONS = {
  proof: { initials: 'RS', name: 'Rohan S.', role: 'SRE Lead', tone: 'ok', text: "Upstream is returning 401s, not our 5xx! Check what pods hold." },
  secret: { initials: 'DB', name: 'Dev B.', role: 'Security IAM', tone: 'cyan', text: 'We rotated gateway key to v5 at 02:55 — did pods reload it?' },
  rollback: { initials: 'SN', name: 'Sneha N.', role: 'Backend', tone: 'warn', text: "Rollback to 2.13.6 won't fix auth — that deploy was clean." },
  destructive: { initials: 'AV', name: 'Arjun V.', role: 'VP Eng', tone: 'fail', text: 'WHOA — pods just dropped! Do NOT take production offline!' },
  wrongPick: { initials: 'RS', name: 'Rohan S.', role: 'SRE Lead', tone: 'warn', text: "Metrics don't match that call — check logs or curl gateway." },
  declared: { initials: 'MK', name: 'Meera K.', role: 'Payments PM', tone: 'cyan', text: 'Cause locked in. Ship the remediation now!' },
  resolved: { initials: 'RS', name: 'Rohan S.', role: 'SRE Lead', tone: 'ok', text: '6/6 pods healthy on v5. Checkout back to 99.3% — clean save!' }
};

export const POD_NAMES = [
  'payments-api-7d9c8f6b5-2xk9p',
  'payments-api-7d9c8f6b5-h4t7m',
  'payments-api-7d9c8f6b5-lq8wz',
  'payments-api-7d9c8f6b5-n6v2r',
  'payments-api-7d9c8f6b5-p3j5d',
  'payments-api-7d9c8f6b5-z8b1c'
];

export const PHASE_ANCHORS = [
  { t: 0, success: 99.4, p99: 310, err5xx: 0.2, auth401: 0, retryQ: 12, nodeCpu: 61 },
  { t: 15, success: 96.1, p99: 520, err5xx: 3.8, auth401: 41, retryQ: 90, nodeCpu: 72 },
  { t: 40, success: 89.0, p99: 1400, err5xx: 11.2, auth401: 240, retryQ: 900, nodeCpu: 86 },
  { t: 60, success: 78.2, p99: 2900, err5xx: 18.4, auth401: 412, retryQ: 2140, nodeCpu: 94 }
];

export const PHASE_EVENTS = {
  circuitOpenSec: 15,
  circuitOpenText: 'circuit breaker state=open upstream=gateway',
  complaintSec: 45,
  complaintText: '1 customer complaint: card declined at checkout'
};

export const BOOT_LOG = `[P1 ALERT · 03:04:01Z] payments-api checkout_success < 99.0% (europe-west1)
03:04:02Z level=error msg="gateway charge failed" code=502 upstream_status=401 latency=41ms
03:04:02Z level=warn  msg="retry scheduled" attempt=2/4 backoff=250ms
03:04:04Z level=info  msg="circuit breaker state=half-open upstream=gateway"
Type "help" for commands or "declare" when ready.`;

export const HELP_ROWS = [
  ['kubectl get pods', 'list pods in payments'],
  ['kubectl logs <pod|deploy/name>', 'last 8 log lines'],
  ['kubectl describe pod <name>', 'pod detail & events'],
  ['kubectl rollout history deploy/payments-api', 'revision history'],
  ['kubectl describe secret payments-gateway-key', 'secret metadata & mounts'],
  ['kubectl rollout restart deploy/payments-api', 'restart pods after declaring'],
  ['kubectl rollout undo deploy/payments-api', 'roll back one revision'],
  ['kubectl scale deploy/payments-api --replicas=0', 'scale deployment to 0'],
  ['curl <url>', 'HTTP check from pod'],
  ['dash', 'live metrics table'],
  ['declare', 'focus decision panel'],
  ['clear', 'clear terminal']
];

export const CMD_OUTPUTS = {
  helpCompact: `Commands
  kubectl get pods
  kubectl logs deploy/payments-api
  kubectl describe pod <name>
  kubectl rollout history deploy/payments-api
  kubectl describe secret payments-gateway-key
  kubectl rollout restart deploy/payments-api
  kubectl rollout undo deploy/payments-api
  kubectl scale deploy/payments-api --replicas=0
  curl https://gateway.northwindpay.dev/v1/health
  dash | declare | clear`,

  getPods: `NAME                           READY   STATUS    RESTARTS   AGE
payments-api-7d9c8f6b5-2xk9p   1/1     Running   0          6m
payments-api-7d9c8f6b5-h4t7m   1/1     Running   0          6m
payments-api-7d9c8f6b5-lq8wz   1/1     Running   0          6m
payments-api-7d9c8f6b5-n6v2r   1/1     Running   0          6m
payments-api-7d9c8f6b5-p3j5d   1/1     Running   0          6m
payments-api-7d9c8f6b5-z8b1c   1/1     Running   0          6m`,

  getPodsScaledZero: `No resources found in payments namespace.`,

  logs: `03:04:02Z level=error msg="gateway charge failed" code=502 upstream_status=401 reason=credential_expired attempt=1/4 latency=41ms
03:04:02Z level=warn  msg="retry scheduled" attempt=2/4 backoff=250ms
03:04:02Z level=error msg="gateway charge failed" code=502 upstream_status=401 reason=credential_expired attempt=2/4 latency=38ms
03:04:03Z level=warn  msg="retry scheduled" attempt=3/4 backoff=500ms
03:04:03Z level=error msg="gateway charge failed" code=502 upstream_status=401 reason=credential_expired attempt=3/4 latency=44ms
03:04:04Z level=warn  msg="retry scheduled" attempt=4/4 backoff=1000ms
03:04:04Z level=error msg="charge failed after 4 attempts" order=ord_8f21 code=502
03:04:04Z level=info  msg="circuit breaker state=half-open upstream=gateway"`,

  describePod: `Name:             payments-api-7d9c8f6b5-2xk9p
Node:             gke-prod-pool-2-8f3c/10.42.3.19
Start Time:       Fri, 18 Dec 2026 02:58:41 +0000
Status:           Running
Restart Count:    0
Environment:
  GATEWAY_API_KEY:  <set to the key 'GATEWAY_API_KEY' in secret 'payments-gateway-key'>  Optional: false
  GATEWAY_URL:      https://gateway.northwindpay.dev
Conditions:
  Ready  True
Events:
  Type    Reason   Age   From     Message
  Normal  Pulled   6m    kubelet  Container image "registry.northwindpay.dev/payments-api:2.14.0" already present
  Normal  Started  6m    kubelet  Started container payments-api`,

  rolloutHistory: `deployment.apps/payments-api
REVISION  CHANGE-CAUSE
2         helm upgrade payments-api --set image.tag=2.13.6
3         helm upgrade payments-api --set image.tag=2.14.0   (6 minutes ago)`,

  describeSecret: `Name:         payments-gateway-key
Namespace:    payments
Type:         Opaque

Data
====
GATEWAY_API_KEY:  84 bytes

Annotations:
  payments.northwindpay.dev/key-version:  5
  payments.northwindpay.dev/synced-at:    2026-12-18T03:01:12Z
  payments.northwindpay.dev/expires-at:   2027-03-18T03:00:00Z

Active Pod Mounts:
  payments-api (6 pods, started 02:58Z) -> env snapshot: key-version 4 (expired 03:00Z)`,

  curlHealth: `HTTP/1.1 401 Unauthorized
content-type: application/json

{"error":"credential_expired","key_version":4,"expired_at":"2026-12-18T03:00:00Z","current_version":5}`,

  rolloutUndo: `deployment.apps/payments-api rolled back to revision 2`,
  rolloutUndoAftermath: `[dash] success rate 71.9%, still falling. The rollback changed nothing.`,
  scaleZero: `deployment.apps/payments-api scaled`,
  scaleNodesStart: `gke-prod-pool-2 scaling from 3 to 4 nodes...`,
  scaleNodesAftermath: `[dash] success rate still falling, gateway 401/s unchanged. Scaling nodes changed nothing.`,

  rolloutRestart: `deployment.apps/payments-api restarted

Rolling update: 1 of 6 pods replaced.
6 of 6 pods ready with key version 5.

[dash] checkout success 99.3% and recovering.
[dash] gateway 401/s 0.

Incident resolved. Root cause: expired gateway credential (key v4, expired 03:00).`,

  sandboxBlocked: `incident: that command is not available in this sandbox.`
};

export const ROOT_CAUSE_OPTIONS = [
  { id: 'A', label: 'The last deploy introduced a regression', correct: false },
  { id: 'B', label: 'An upstream dependency is rejecting our credentials', correct: true },
  { id: 'C', label: 'A saturated node pool is starving pods of CPU', correct: false },
  { id: 'D', label: 'Upstream DNS resolution is failing from the cluster', correct: false }
];

export const FIX_OPTIONS = [
  { id: '1', label: 'Roll back to the previous revision', correct: false, action: 'rollback' },
  { id: '2', label: 'Restart the deployment to reload mounted secrets', correct: true, action: 'restart' },
  { id: '3', label: 'Scale the node pool up', correct: false, action: 'scaleNodes' }
];

export const SCORE_BANDS = [
  { min: 800, title: 'Principal on-call', verdict: 'Paged first, not last.' },
  { min: 600, title: 'Solid SRE', verdict: 'Clean diagnosis, no collateral damage.' },
  { min: 400, title: 'Getting there', verdict: 'You found it. The clock found you first.' },
  { min: 1, title: 'Rough shift', verdict: 'The postmortem will be long.' },
  { min: 0, title: 'Escalated', verdict: 'The outage outlived you.' }
];

export const DEBRIEF = {
  heading: 'What actually happened',
  beats: [
    { time: '03:00', text: 'the gateway rotated its signing key to v5. Kubernetes injects Secret environment variables only when a container starts, so the pods that started at 02:58 kept v4.' },
    { time: '03:04', text: 'checkout success rate fell below 99% and the alert fired on the symptom, not the cause.' },
    { time: '03:04:02', text: 'the gateway returned 401 and payments-api mapped it to a 502, which is why the dashboards pointed at the network.' },
    { time: '03:06', text: 'the restart re-mounted the secret and the pods picked up v5.' }
  ],
  lesson: 'The deploy six minutes earlier was innocent, and the node at 94% was the nightly batch. Both were visible. Neither was the cause.',
  hidden: 'a 401 in the gateway column, not a 5xx anywhere in our own metrics.'
};

export const ROOT_CAUSE_SUMMARY = 'Expired gateway credential, key v4 expired at 03:00';
export const ROOT_CAUSE_HIDDEN = 'Unresolved — replay and inspect the cluster to find it';
export const DESTRUCTIVE_WARNING = 'You deleted production objects during an incident.';
