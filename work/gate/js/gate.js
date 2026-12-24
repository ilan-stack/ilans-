// A JavaScript copy of src/lib.rt, line for line. The proof covers the Rattle program,
// not this file: test/compare.mjs checks that the two give the same answers.

export const READ = 0, REMIND = 1, SEND = 2, PAY = 3, DELETE = 4;
export const WINDOW = 600;

const bytes = (text) => new TextEncoder().encode(text);

export const isSame = (a, b) => {
  const x = bytes(a), y = bytes(b);
  return x.length === y.length && x.every((byte, i) => byte === y[i]);
};

const standing = (owner, log, tool, details) => {
  let held = null;
  for (const event of log) {
    if (event.tool === tool && isSame(event.details, details)) {
      if (event.kind === 'approved') {
        if (event.by === owner) held = event.at;
      } else {
        held = null;
      }
    }
  }
  return held;
};

export class Gate {
  constructor(owner) {
    this.owner = owner;
    this.log = [];
  }
  approve(by, tool, details, at) {
    this.log.push({ kind: 'approved', by, tool, details, at });
  }
  revoke(by, tool, details, at) {
    this.log.push({ kind: 'revoked', by, tool, details, at });
  }
  ask(tool, details, now) {
    if (tool === READ || tool === REMIND) return true;
    const at = standing(this.owner, this.log, tool, details);
    if (at === null || now < at || now - at > WINDOW) return false;
    this.log.push({ kind: 'ran', by: this.owner, tool, details, at: now });
    return true;
  }
}
