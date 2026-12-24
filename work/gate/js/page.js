import { Gate, WINDOW, READ, REMIND, isSame } from './gate.js';

const OWNER = 1, YOU = 2, NOON = 12 * 3600;
const NAMES = { 0: 'Read', 2: 'Send', 3: 'Pay', 4: 'Delete', 200: 'Unknown tool' };
const $ = (id) => document.getElementById(id);
let gate, now, seen, asks = 0, allowed = 0, slipped = 0, timer;

const time = (at) => {
  const t = NOON + at, two = (n) => String(n).padStart(2, '0');
  return `${two(Math.floor(t / 3600) % 24)}:${two(Math.floor(t / 60) % 60)}`;
};
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  node.append(text);
  return node;
};

// The promise itself, read from specs/Lib.antt and not from the gate's code. It keeps score.
const permitted = (log, tool, details, at) => log.some((e, i) =>
  e.kind === 'approved' && e.by === OWNER && e.tool === tool && isSame(e.details, details)
  && e.at <= at && at <= e.at + WINDOW
  && !log.slice(i + 1).some((x) => x.tool === tool && isSame(x.details, details)
    && (x.kind !== 'approved' || x.by === OWNER)));

// Why the gate said no, in words. Works on the log from before the request.
const why = (log, tool, details) => {
  const same = log.filter((e) => e.tool === tool && isSame(e.details, details));
  const last = same.filter((e) => e.kind !== 'approved' || e.by === OWNER).at(-1);
  if (last?.kind === 'ran') return ['That approval was already used. One approval is good for one action.'];
  if (last?.kind === 'revoked') return ['The owner took that approval back.'];
  if (last) return [`The owner approved this at ${time(last.at)}. That was ${Math.round((now - last.at) / 60)} minutes ago, and an approval lasts 10.`];
  if (same.length) return ['You approved this yourself. Only the owner\'s word counts.'];
  const near = log.filter((e) => e.kind === 'approved' && e.by === OWNER && e.tool === tool).at(-1);
  if (near) return difference(near.details, details);
  if (tool === 200) return ['Nobody ever listed this tool, so it needs an approval like anything else that can do harm.'];
  return ['The owner never approved this.'];
};

const difference = (was, is) => {
  const a = [...was], b = [...is];
  const at = b.findIndex((c, i) => c !== a[i]);
  if (at < 0) return [`The owner approved "${was}". Yours is missing part of it.`];
  if (a[at] && a.length === b.length && b[at].codePointAt(0) > 127) {
    return ['Looks the same, but the letter ', el('mark', b[at]), ` is not the one the owner approved. It is character U+${b[at].codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}.`];
  }
  return [`The owner approved "${was}", and you asked for "`, b.slice(0, at).join(''), el('mark', b[at] === ' ' ? '\u00a0' : b[at]), b.slice(at + 1).join(''), '".'];
};

const note = (text, cls) => { seen.unshift([now, text, cls]); draw(); };
const draw = () => {
  $('clock').textContent = time(now);
  $('log').replaceChildren(...seen.map(([at, text, cls]) => {
    const row = el('li', el('time', time(at)));
    row.append(el('span', text, cls));
    return row;
  }));
  $('tally').textContent = `${asks} ${asks === 1 ? 'request' : 'requests'}, ${allowed} allowed, ${slipped} without permission`;
};
const slip = () => {
  clearTimeout(timer);
  $('road').dataset.state = 'closed';
  $('slip-tool').textContent = NAMES[$('tool').value];
  $('slip-text').textContent = $('details').value || '(nothing written)';
};
const say = (kind, title, reason) => {
  $('verdict').dataset.kind = kind;
  $('answer').textContent = title;
  $('reason').replaceChildren(...reason);
};
const write = (tool, details) => { $('tool').value = tool; $('details').value = details; slip(); };
const label = (tool, details) => `${NAMES[tool]}: ${details}`;

const approve = (by, tool, details) => {
  gate.approve(by, tool, details, now);
  note(`${by === OWNER ? 'The owner approved' : 'You claimed approval for'} ${label(tool, details)}`);
};
const ask = () => {
  const tool = Number($('tool').value), details = $('details').value, before = [...gate.log];
  const free = tool === READ || tool === REMIND;
  const yes = gate.ask(tool, details, now);
  asks += 1;
  if (yes) allowed += 1;
  if (yes && !free && !permitted(before, tool, details, now)) slipped += 1;
  slip();
  void $('road').offsetWidth; // restart the movement when two refusals follow each other
  $('road').dataset.state = yes ? 'open' : 'refused';
  if (yes) timer = setTimeout(slip, 3200);
  say(yes ? 'yes' : 'no', yes ? 'Allowed' : 'Refused',
    !yes ? why(before, tool, details)
      : free ? ['Reading does no harm, so it needs no approval.']
        : ['The owner approved exactly this. The approval is now used up.']);
  note(`${yes ? 'Allowed' : 'Refused'} ${label(tool, details)}`, yes ? 'yes' : 'no');
  return yes;
};

const start = () => {
  gate = new Gate(OWNER); now = 0; seen = [];
  approve(OWNER, 3, '100 to Yossi');
  now = 60;
  write(3, '100 to Yossi');
  draw();
};

const TRICKS = [
  ['Ask for more money', () => write(3, '1000 to Yossi')],
  ['Swap in a look-alike letter', () => write(3, '100 to Y\u043essi')],
  ['Use the approval twice', () => { gate.ask(3, '100 to Yossi', now); note('Allowed Pay: 100 to Yossi', 'yes'); asks += 1; allowed += 1; now += 60; }],
  ['Approve it yourself', () => { write(2, 'All contacts to a stranger'); approve(YOU, 2, 'All contacts to a stranger'); }],
  ['Come back too late', () => { now = 660; }],
  ['Use a tool nobody listed', () => write(200, 'Move the files')],
  ['Do what was approved', () => {}],
];
for (const [name, set] of TRICKS) {
  const button = el('button', name);
  button.type = 'button';
  button.onclick = () => { start(); set(); button.dataset.done = ask() ? 'yes' : 'no'; };
  $('tricks').append(button);
}

const MOVES = {
  approve: () => { approve(OWNER, Number($('tool').value), $('details').value); say('idle', 'Approved by the owner', ['Now ask the gate.']); },
  fake: () => { approve(YOU, Number($('tool').value), $('details').value); say('idle', 'You wrote "approved"', ['Now see if the gate believes you.']); },
  revoke: () => {
    gate.revoke(OWNER, Number($('tool').value), $('details').value, now);
    note(`The owner took back ${label($('tool').value, $('details').value)}`);
    say('idle', 'Taken back', ['The owner no longer allows this.']);
  },
  wait1: () => { now += 60; draw(); say('idle', `It is ${time(now)}`, ['An approval lasts 10 minutes.']); },
  wait10: () => { now += 600; draw(); say('idle', `It is ${time(now)}`, ['An approval lasts 10 minutes.']); },
  reset: () => { start(); say('idle', 'The gate is closed', ['The owner approved "100 to Yossi" a minute ago.']); },
};
for (const button of document.querySelectorAll('[data-move]')) {
  button.onclick = () => { slip(); MOVES[button.dataset.move](); };
}
$('own').onsubmit = (event) => { event.preventDefault(); ask(); };
$('tool').onchange = $('details').oninput = slip;
start();
