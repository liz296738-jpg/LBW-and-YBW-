// Run with: node --test tests-short-span.mjs
// All expected values follow from equilibrium and EI w'' = M. No stored solver outputs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBeamDraft, confirmBeamDraft } from './dist/beam-model.mjs';
import { solveBeamStatics, solveBeamForAvailableData } from './dist/beam-statics.mjs';
import { solveGeneralBeam } from './dist/general-beam.mjs';
import { cutFreeBody } from './dist/beam-teaching.mjs';

const pin = x => ({ kind: 'pin', x });
const roller = x => ({ kind: 'roller', x, angle: 90 });
const point = (x, value, fx = 0) => ({ kind: 'point', x, value, fx });
const udl = (x, end, value) => ({ kind: 'udl', x, end, value });
function beam(L, parts, I = 5000) {
  const properties = I === null ? { E: null, A: null, I: null } : { E: 200, A: 60, I };
  return { L, ...properties, components: parts.map((p, i) => ({ id: i + 1, ...p })) };
}
const simple = (L, loads, I) => beam(L, [pin(0), roller(L), ...loads], I);

// Keep input fixtures independent of the product encoders, including upward-positive MDL FY.
const units = { length: 'm', force: 'kN', modulus: 'GPa', area: 'cm2', inertia: 'cm4', moment: 'kN*m', load: 'kN/m' };
function json(m) {
  const schema = m.I === null ? 'mechanics.beam.draft' : 'mechanics.beam';
  return JSON.stringify({ schema, version: 1, units, model: m });
}
function mdl(m) {
  const rows = ['MDL 1.0', 'UNITS m kN GPa cm2 cm4',
    'BEAM L=' + m.L + ' E=' + (m.E ?? '?') + ' A=' + (m.A ?? '?') + ' I=' + (m.I ?? '?')];
  for (const t of m.components) {
    const x = ' X=' + t.x;
    if (t.kind === 'point') rows.push('FORCE' + x + ' FX=' + t.fx + ' FY=' + (-t.value));
    else if (t.kind === 'udl') rows.push('UDL' + x + ' END=' + t.end + ' Q=' + t.value);
    else if (t.kind === 'linear') rows.push('LINEAR' + x + ' END=' + t.end + ' Q0=' + t.value + ' Q1=' + t.endValue);
    else rows.push('SUPPORT ' + t.kind.toUpperCase() + x + (t.angle == null ? '' : ' ANGLE=' + t.angle));
  }
  return rows.join('\n');
}
function solve(m, entry) {
  if (entry === 'direct') return m.I === null ? solveBeamStatics(m) : solveGeneralBeam(m);
  const restored = confirmBeamDraft(decodeBeamDraft(entry === 'MDL' ? mdl(m) : json(m)));
  // A legal small gap must not be silently rounded or merged in transit.
  // Converting upward-positive MDL FY=0 to the internal sign can produce -0.
  const components = restored.components.map(t =>
    t.kind === 'point' && Object.is(t.value, -0) ? { ...t, value: 0 } : t);
  assert.deepEqual({ ...restored, components }, m);
  return solveBeamForAvailableData(restored);
}
function near(actual, target, label, limit) {
  const absolute = ['w', 'slope', 'u'].includes(label) ? 1e-14 : 1e-12;
  const tolerance = limit ?? (absolute + 1e-8 * Math.abs(target));
  assert.ok(Number.isFinite(actual) && Math.abs(actual - target) <= tolerance,
    label + ': expected ' + target + ' ± ' + tolerance + ', received ' + actual);
}
function equilibrium(s) {
  for (const key of ['eqX', 'eqF', 'eqM']) near(s[key], 0, key);
}
function section(m, s, x, limit, ref) {
  const actual = s.probe(x)[limit];
  for (const [key, value] of Object.entries(ref)) near(actual[key], value, key);
  if (m.I === null) for (const key of ['u', 'w', 'slope']) assert.equal(actual[key], null);
  for (const side of ['left', 'right']) {
    const cut = cutFreeBody(m, s, x, side, limit).result;
    for (const key of ['N', 'V', 'M']) near(cut[key], ref[key], 'FBD ' + x + ' ' + side + '/' + limit + ' ' + key);
  }
}

// B02: form each endpoint as decimal input, not by moving a floating-point threshold.
// 4 m covers the original reproduction. A longer beam checks positions beyond 10 m.
const profiles = {
  points: (a, b) => [point(a, 1), point(b, 2)],
  uniform: (a, b) => [udl(a, b, 10)],
  trapezoid: (a, b) => [{ kind: 'linear', x: a, end: b, value: 4, endValue: 10 }],
};
function boundaryCase(entry, I, kind, a, mm) {
  const L = a === 10 ? 12 : 4;
  const h = mm / 1000, b = Number((a + h).toFixed(6));
  const m = simple(L, profiles[kind](a, b), I);
  if (mm < 1) {
    assert.throws(() => solve(m, entry), error => {
      assert.equal(error.constructor, Error, 'expected a geometry diagnostic');
      assert.match(error.message, /坐标|间距|间隔|距离|过近|终点|长度|1\s*mm|毫米/);
      assert.doesNotMatch(error.message, /undefined|NaN|Cannot read|奇异|不稳定/);
      return true;
    }, 'reject ' + mm + ' mm at ' + a + ' m');
    return;
  }
  const s = solve(m, entry);
  assert.equal(s.analysis, I === null ? 'statics' : 'elastic');
  assert.ok(s.elements.some(e => e.a === a && e.b === b), 'retain the physical interval [' + a + ', ' + b + ']');
  const isPoint = kind === 'points', q0 = kind === 'uniform' ? 10 : 4, q1 = 10;
  const total = isPoint ? 3 : h * (q0 + q1) / 2;
  const moment = isPoint ? a + 2 * b : total * a + h * h * (q0 + 2 * q1) / 6;
  const RB = moment / L, RA = total - RB;
  near(s.reactions[0].R, RA, 'left reaction');
  near(s.reactions[1].R, RB, 'right reaction');
  // Integrate only the part of the patch to the left of its midpoint.
  const t = h / 2, x = a + t, qMid = (q0 + q1) / 2;
  const force = isPoint ? 1 : t * (q0 + qMid) / 2;
  const armMoment = isPoint ? t : t * t * (2 * q0 + qMid) / 6;
  section(m, s, x, 'right', { N: 0, V: RA - force, M: RA * x - armMoment });
  equilibrium(s);
}

// Independent superposition: the propped cantilever redundant is obtained by setting
// the free-end deflection to zero. Integrate the moment twice for v and theta.
function pointReference(m, propped = false) {
  const { L } = m, loads = m.components.filter(t => t.kind === 'point');
  const sum = fn => loads.reduce((total, t) => total + fn(t), 0);
  const RB = propped ? sum(t => t.value * t.x ** 2 * (3 * L - t.x) / (2 * L ** 3))
                     : sum(t => t.value * t.x) / L;
  const RA = sum(t => t.value) - RB;
  const CA = propped ? sum(t => t.value * t.x) - RB * L : 0;
  const EI = m.E * 1e9 * (m.I * 1e-8) / 1000, EA = m.E * 1e9 * (m.A * 1e-4) / 1000;
  const theta0 = propped || m.I === null ? 0 : (sum(t => t.value * (L - t.x) ** 3) - RA * L ** 3) / (6 * EI * L);
  function at(x, limit) {
    const past = t => t.x < x || (t.x === x && limit === 'right');
    const J = n => sum(t => t.value * Math.max(0, x - t.x) ** n);
    const values = {
      N: sum(t => past(t) ? 0 : t.fx),
      V: RA - sum(t => past(t) ? t.value : 0),
      M: -CA + RA * x - J(1),
    };
    if (m.I !== null) Object.assign(values, {
      u: sum(t => t.fx * Math.min(x, t.x)) / EA,
      slope: theta0 + (-CA * x + (RA * x ** 2 - J(2)) / 2) / EI,
      w: theta0 * x + (-CA * x ** 2 / 2 + (RA * x ** 3 - J(3)) / 6) / EI,
    });
    return values;
  }
  return { RA, RB, CA, at };
}
function verifyPointBeam(m, s, propped = false) {
  const ref = pointReference(m, propped);
  near(s.reactions[0].R, ref.RA, 'RA');
  near(s.reactions[1].R, ref.RB, 'RB');
  near(s.reactions[0].C, ref.CA, 'CA');
  const nodes = [...new Set([0, ...m.components.map(t => t.x), m.L])].sort((a, b) => a - b);
  for (const x of nodes) {
    for (const limit of ['left', 'right']) section(m, s, x, limit, ref.at(x, limit));
  }
  for (let i = 1; i < nodes.length; i++) {
    for (let j = 1; j <= 9; j++) {
      const x = nodes[i - 1] + (nodes[i] - nodes[i - 1]) * j / 10;
      section(m, s, x, 'right', ref.at(x, 'right'));
    }
  }
  equilibrium(s);
}

for (const entry of ['direct', 'MDL', 'JSON']) {
  for (const I of [null, 5000]) {
    for (const kind of Object.keys(profiles)) {
      for (const mm of [0.5, 0.999, 1, 1.001]) {
        test('B02 ' + entry + (I === null ? ' static ' : ' elastic ') + kind + ' ' + mm + ' mm', () => {
          for (const a of [0, 1, 2, 10]) boundaryCase(entry, I, kind, a, mm);
        });
      }
    }
  }
  for (const [id, I, magnitude] of [[1, 8000, 1e-5], [2, null, 1e-5], [3, 8000, 0]]) {
    test('B04-' + id + ' ' + entry + ' local jump, equilibrium and two free bodies', () => {
      const m = simple(6, [point(3.5, 20), point(3.502, magnitude, 8)], I);
      const s = solve(m, entry), { left, right } = s.probe(3.502);
      const jump = right.V - left.V;
      near(jump, -magnitude, 'V+ minus V-', 1e-8);
      if (magnitude) assert.ok(jump < 0, 'a downward force causes a downward step');
      near(right.N - left.N, -8, 'axial jump');
      near(right.M - left.M, 0, 'moment continuity');
      near(s.reactions[0].Rx, -8, 'pin horizontal reaction');
      near(s.reactions[1].Rx, 0, 'roller horizontal reaction');
      verifyPointBeam(m, s);
    });
  }
  test('20b ' + entry + ' 1.1 mm short element preserves actions, deflection and rotation', () => {
    const m = simple(4, [point(1, 1), point(1.0011, 2)]);
    const s = solve(m, entry);
    near(s.probe(1).right.V, 1.24945, 'short-element shear');
    near(s.extrema.M.M, 2.250824395, 'peak moment');
    near(s.extrema.M.x, 1.0011, 'peak position');
    verifyPointBeam(m, s);
  });
  test('Indeterminate ' + entry + ' propped cantilever with two forces 1.1 mm apart', () => {
    const m = beam(4, [{ kind: 'fixed', x: 0 }, roller(4), point(1.25, 7), point(1.2511, 5)]);
    verifyPointBeam(m, solve(m, entry), true);
  });
  test('Indeterminate ' + entry + ' equal continuous spans, full UDL split at a 1.1 mm patch', () => {
    const d = 3, q = 9, EI = 10000;
    const m = beam(2 * d, [pin(0), roller(d), roller(2 * d),
      udl(0, 1.25, q), udl(1.25, 1.2511, q), udl(1.2511, 2 * d, q)]);
    const s = solve(m, entry);
    // Two equal spans: by symmetry, the middle support has zero rotation.
    const A = 3 * q * d / 8, B = 5 * q * d / 4, theta0 = -q * d ** 3 / (48 * EI);
    [A, B, A].forEach((value, i) => near(s.reactions[i].R, value, 'continuous reaction ' + i));
    for (const x of [0, 1, 1.25, 1.25055, 1.2511, d, 4.5, 2 * d]) {
      for (const limit of ['left', 'right']) {
        const t = Math.max(0, x - d);
        section(m, s, x, limit, {
          N: 0, V: A - q * x + (x > d || (x === d && limit === 'right') ? B : 0),
          M: A * x - q * x ** 2 / 2 + B * t,
          slope: theta0 + (A * x ** 2 / 2 - q * x ** 3 / 6 + B * t ** 2 / 2) / EI,
          w: theta0 * x + (A * x ** 3 / 6 - q * x ** 4 / 24 + B * t ** 3 / 6) / EI,
        });
      }
    }
    equilibrium(s);
  });
}


for (const angle of [0.5, 30, 90, 120]) {
  test('B04 inclined propped cantilever, support normal at ' + angle + ' degrees', () => {
    const L = 6, a = 3.5, b = 3.5011, EI = 16000, EA = 1200000;
    const m = beam(L, [{ kind: 'fixed', x: 0 }, { ...roller(L), angle }, point(a, 20), point(b, 1e-5, 8)], 8000);
    // Release the prop and enforce zero normal displacement by the force method.
    const nx = Math.cos(angle * Math.PI / 180), ny = Math.sin(angle * Math.PI / 180);
    const u = 8 * b / EA, w = -(20 * a*a * (3*L-a) + 1e-5 * b*b * (3*L-b)) / (6*EI);
    const S = -(nx*u + ny*w) / (nx*nx * L/EA + ny*ny * L**3/(3*EI));
    const s = solveGeneralBeam(m), end = s.probe(L).left, limits = s.probe(b);
    near(s.reactions[1].S, S, 'normal force');
    near(s.reactions[1].Rx, S*nx, 'prop horizontal');
    near(s.reactions[1].R, S*ny, 'prop vertical');
    near(nx*end.u + ny*end.w, 0, 'prop displacement', 1e-13);
    near(limits.right.V - limits.left.V, -1e-5, 'inclined jump', 1e-8);
    equilibrium(s);
  });
}
test('B04 hinge with a short segment on each side', () => {
  const d = 0.0011;
  const m = beam(6, [{ kind: 'fixed', x: 0 }, { kind: 'hinge', x: 3 }, roller(6),
    point(3-d, 20), point(3+d, 1e-5)], 8000);
  const s = solveGeneralBeam(m), h = s.probe(3);
  near(s.reactions[1].R, 1e-5*d/3, 'right reaction', 1e-14);
  near(h.left.M, 0, 'left hinge moment');
  near(h.right.M, 0, 'right hinge moment');
  near(h.left.w, h.right.w, 'w');
  assert.ok(Math.abs(h.left.slope - h.right.slope) > 1e-6);
  equilibrium(s);
});
for (const reverse of [false, true]) {
  test('B02 1 mm end span of a 50 m continuous beam, mirrored=' + reverse, () => {
    const a = 0.001, L = 50, b = L-a, middle = reverse ? b : a;
    const s = solveGeneralBeam(beam(L, [pin(0), roller(middle), roller(L), udl(0, L, 1)], 8000));
    // Three-moment equation for constant EI, uniform load 1 kN/m on both spans.
    const M = -(a**3 + b**3) / (8*L);
    near(s.probe(middle).left.M, M, 'interior support moment');
    near(s.reactions[reverse ? 2 : 0].R, a/2 + M/a, 'short-span end reaction');
    near(s.reactions[reverse ? 0 : 2].R, b/2 + M/b, 'long-span end reaction');
    near(s.probe(middle).right.w, 0, 'w');
  });
}
test('A short element cannot stabilize an internal mechanism', () => {
  const supports = [pin(0), roller(6), { kind: 'hinge', x: 2.999 }];
  assert.throws(() => solveGeneralBeam(beam(6, [...supports, point(3, 0)])), /不稳定|机构|约束/);
});
test('Large opposing load terms may cancel at a moment-free support', () => {
  const m = simple(5, [{ kind: 'linear', x: 0, end: 5, value: 100000, endValue: -30000 }], 1e8);
  const s = solveGeneralBeam({ ...m, A: 100000 });
  near(s.reactions[0].R, 5 * (2*100000 - 30000) / 6, 'left reaction');
  near(s.reactions[1].R, 5 * (100000 - 2*30000) / 6, 'right reaction');
  near(s.probe(5).left.M, 0, 'free moment', 1e-8);
  assert.equal(s.smallDeflection, true);
});
test('B02 checks the final millimetre against the exact beam endpoint', () => {
  for (const I of [null, 5000]) {
    const s = solveBeamForAvailableData(simple(4, [point(3.999, 2), point(3.9999999998, 1)], I));
    assert.equal(s.elements.at(-1).b, 4);
    near(s.reactions[0].R, 0.0005, 'left reaction');
  }
});
test('Three sliding supports 1 mm apart with a stiff axial response', () => {
  const m = beam(50, [roller(0), { ...roller(.001), angle: 45 }, roller(.002),
    { kind: 'fixed', x: 50 }, point(23, 1e-5)], .01);
  const s = solveGeneralBeam({ ...m, A: 1e6 });
  // Exact rational force-method reference for a right-fixed cantilever. Distances
  // a = [50,49.999,49.998] from the clamp. G(x,y) = min²(3 max - min)/(6 EI).
  // Solve [G(ai,aj)+δi1 δj1 a1/EA] Rj = 1e-5 G(ai,27), with zero-based indices.
  const vertical = [.005159063505296653, -.07738363107051768, .07223016654627968, 4.40101894134058e-6];
  vertical.forEach((v, i) => near(s.reactions[i].R, v, 'vertical reaction ' + i));
  near(s.reactions[1].S, -.10943698056560213, 'inclined reaction');
  near(s.reactions[3].C, -5.712764908907069e-5, 'fixed moment');
  near(s.probe(23).left.w, -.31927427279492476, 'w');
  near(s.probe(.001).left.u, -1.9345520849474067e-10, 'u', 1e-20);
  near(s.probe(.001).left.w, 1.9345520849474067e-10, 'w', 1e-20);
  equilibrium(s);
});
