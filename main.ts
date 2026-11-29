// Twelve-view two-phase Rubik's Cube solver.
//
// The engine is the kit's house baseline, make.fun's own two-phase 1.0.0
// (twophase.mjs + cube.mjs, derived from cubejs 1.3.2, MIT — see NOTICE):
// Herbert Kociemba's two-phase algorithm, node-budgeted, deterministic.
// This driver is the entry's own work: it runs that engine from twelve
// views of each cube — the six whole-cube orientations (one per face on
// top) and the inverse cube of each — and keeps the shortest solution
// any view finds. The inverse views matter: solving the inverse cube
// and inverting the answer back searches a different part of the
// two-phase tree, and on the practice set it finds the 16–18 move
// answers the plain orientations miss.
//
// Deterministic by construction: every search is bounded by a node
// count, never by the wall clock; no randomness, no clock reads, no
// environment reads other than the input/output directories. Two runs
// on the same set write the same bytes.
//
// Local run on the practice set:
//   mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---------------------------------------------------------------- whole-cube rotations
// A facelet string is Kociemba's: faces U, R, F, D, L, B, nine facelets
// each, read row by row as the face is seen from outside, F at the
// bottom of U's picture and at the top of D's. A sticker (face f, row r,
// col c) sits at a 3-D position; a rotation moves the sticker and
// renames its colour by the face its centre moved to, so the rotated
// string still has each centre naming its own face.
const FACES = 'URFDLB';
function pos(f, r, c) {
  switch (f) {
    case 0: return [c - 1, 1, r - 1]; // U
    case 1: return [1, 1 - r, 1 - c]; // R
    case 2: return [c - 1, 1 - r, 1]; // F
    case 3: return [c - 1, -1, 1 - r]; // D
    case 4: return [-1, 1 - r, c - 1]; // L
    case 5: return [1 - c, 1 - r, -1]; // B
  }
}
const NORM = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
function faceFromNormal(n) {
  for (let f = 0; f < 6; f++) if (NORM[f][0] === n[0] && NORM[f][1] === n[1] && NORM[f][2] === n[2]) return f;
  throw new Error('bad normal');
}
function rcFromPos(f, p) {
  const [x, y, z] = p;
  switch (f) {
    case 0: return [z + 1, x + 1];
    case 1: return [1 - y, 1 - z];
    case 2: return [1 - y, x + 1];
    case 3: return [1 - z, x + 1];
    case 4: return [1 - y, z + 1];
    case 5: return [1 - y, 1 - x];
  }
}
const idx = (f, r, c) => 9 * f + 3 * r + c;
// Quarter turns about the x and y axes (right-hand rule); they generate the 24 rotations.
const MAT = { X: ([x, y, z]) => [x, -z, y], Y: ([x, y, z]) => [z, y, -x] };
function permOf(M) {
  const P = new Array(54);
  for (let f = 0; f < 6; f++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const f2 = faceFromNormal(M(NORM[f]));
    const [r2, c2] = rcFromPos(f2, M(pos(f, r, c)));
    P[idx(f, r, c)] = idx(f2, r2, c2);
  }
  return P;
}
const compose = (Pb, Pa) => { const P = new Array(54); for (let i = 0; i < 54; i++) P[i] = Pb[Pa[i]]; return P; };
// faceMapOf(P)[f] = the face face f's stickers move to under P.
function faceMapOf(P) { const F = new Array(6); for (let f = 0; f < 6; f++) F[f] = (P[9 * f + 4] / 9) | 0; return F; }
function allRotations() {
  const PX = permOf(MAT.X), PY = permOf(MAT.Y);
  const seen = new Set(); const q = [Array.from({ length: 54 }, (_, i) => i)]; seen.add(q[0].join(','));
  const out = [];
  while (q.length) {
    const P = q.shift(); out.push(P);
    for (const G of [PX, PY]) { const N = compose(G, P); const k = N.join(','); if (!seen.has(k)) { seen.add(k); q.push(N); } }
  }
  return out;
}
// Six orientations: the first rotation (breadth-first order) that puts each face on top.
function sixOrientations() {
  const six = []; const seenTop = new Set();
  for (const P of allRotations()) {
    const F = faceMapOf(P); const top = F.findIndex((g) => g === 0);
    if (!seenTop.has(top)) { seenTop.add(top); six.push(P); }
    if (six.length === 6) break;
  }
  return six;
}
// The rotated facelet string: the sticker at i moves to P[i], its colour relabelled by F.
function rotateString(s, P) {
  const F = faceMapOf(P);
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[P[i]] = FACES[F[FACES.indexOf(s[i])]];
  return out.join('');
}
// The inverse cube (cubie level): inverse of the permutation, negated orientations.
function inverseCube(c) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) { inv.cp[c.cp[i]] = i; inv.co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { inv.ep[c.ep[i]] = i; inv.eo[c.ep[i]] = c.eo[i]; }
  return inv;
}
const invertMove = (m) => ((m / 3) | 0) * 3 + (m % 3 === 0 ? 2 : m % 3 === 2 ? 0 : 1);

// ---------------------------------------------------------------- the search
// Node budgets, tuned on the practice set (12 views, 3M nodes each:
// practice score 715,552 in ~18 s on this machine, against the house
// baseline's 564,967). The whole set's budget is work, not wall time,
// so the 60 s wall is met with margin on a single CPU.
const FIRST_NODES = 10000000;
const VIEW_NODES = 3000000;
const FIRST_MAXLEN = 22;

const ORIENTS = sixOrientations();
const VIEWS = [];
for (const P of ORIENTS) VIEWS.push({ P, inv: false });
for (const P of ORIENTS) VIEWS.push({ P, inv: true });

function solveCube(facelets) {
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) return null;
  let best = null;
  let bestLen = Infinity;
  for (let vi = 0; vi < VIEWS.length; vi++) {
    const { P, inv } = VIEWS[vi];
    let c2 = vi === 0 ? cube : Cube.fromFacelets(rotateString(facelets, P));
    if (c2 === null) continue;
    if (inv) c2 = inverseCube(c2);
    const first = vi === 0;
    let r = solve(c2, {
      maxLength: first ? FIRST_MAXLEN : best === null ? FIRST_MAXLEN : bestLen - 1,
      nodes: first ? FIRST_NODES : VIEW_NODES,
      first,
    });
    // The first view must produce an answer: if its capped search found
    // none (a pathological cube), retry it looser before giving up on it.
    if (first && !r.moves) r = solve(c2, { maxLength: 24, nodes: FIRST_NODES, first: true });
    if (!r.moves || r.moves.length >= bestLen) continue;
    // Map the answer back: invert (for inverse views), then relabel each
    // move's face through the inverse rotation.
    let mv = r.moves;
    if (inv) mv = mv.slice().reverse().map(invertMove);
    const F = faceMapOf(P);
    const invF = new Array(6);
    for (let f = 0; f < 6; f++) invF[F[f]] = f;
    const mapped = mv.map((m) => invF[(m / 3) | 0] * 3 + (m % 3));
    // Self-check: never trust a mapped answer until it replays to solved.
    const check = Cube.fromFacelets(facelets);
    check.apply(mapped);
    if (check.isSolved()) { best = mapped; bestLen = mapped.length; }
  }
  return best;
}

// ---------------------------------------------------------------- driver
initTables();
for (const id of readdirSync(I).sort()) {
  let moves = null;
  try {
    moves = solveCube(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  } catch {
    moves = null;
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
