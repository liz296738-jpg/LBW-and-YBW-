// Run with: node --test tests-p0.mjs
// Standalone release regressions. Test both the MDL draft workflow and the public solvers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBeamDraft, confirmBeamDraft } from './dist/beam-model.mjs';
import { solveBeamStatics, solveBeamForAvailableData } from './dist/beam-statics.mjs';
import { solveGeneralBeam, beamSegmentAt } from './dist/general-beam.mjs';
import { cutFreeBody } from './dist/beam-teaching.mjs';

const pin = x => ({ kind: 'pin', x });
const roller = (x, angle = 90) => ({ kind: 'roller', x, angle });
const point = (x, value, fx = 0) => ({ kind: 'point', x, value, fx });
const couple = (x, value) => ({ kind: 'couple', x, value });
const simple = [pin(0), roller(4)];
const sliding = [roller(0), roller(4)];
function beam(full, components) {
  const properties = full ? { E: 200, A: 60, I: 5000 } : { E: null, A: null, I: null };
  return { L: 4, ...properties, components: components.map((c, i) => ({ id: i + 1, ...c })) };
}

// Explicit fixtures avoid using the product's encoder to generate its own expected input.
function toMDL(m) {
  const rows = ['MDL 1.0', 'UNITS m kN GPa cm2 cm4',
    'BEAM L=4 E=' + (m.E ?? '?') + ' A=' + (m.A ?? '?') + ' I=' + (m.I ?? '?')];
  for (const t of m.components) {
    const x = ' X=' + t.x;
    if (t.kind === 'point') rows.push('FORCE' + x + ' FX=' + t.fx + ' FY=' + (-t.value));
    else if (t.kind === 'couple') rows.push('MOMENT' + x + ' M=' + t.value);
    else if (t.kind === 'udl') rows.push('UDL' + x + ' END=' + t.end + ' Q=' + t.value);
    else if (t.kind === 'hinge') rows.push('HINGE' + x);
    else rows.push('SUPPORT ' + t.kind.toUpperCase() + x + (t.angle == null ? '' : ' ANGLE=' + t.angle));
  }
  return rows.join('\n');
}

function near(actual, expected, label, tolerance = 1e-9) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ', received ' + actual);
}

// At a discontinuity, each limit must agree separately with either retained free body.
function section(m, s, x, left, right = left) {
  const pair = s.probe(x);
  for (const [limit, ref] of [['left', left], ['right', right]]) {
    for (const key of Object.keys(ref)) near(pair[limit][key], ref[key], 'probe ' + x + ' ' + limit + ' ' + key);
    for (const side of ['left', 'right']) {
      const cut = cutFreeBody(m, s, x, side, limit);
      for (const key of Object.keys(ref)) near(cut.result[key], ref[key], 'cut ' + x + ' ' + side + '/' + limit + ' ' + key);
    }
  }
}

const routes = [
  ['MDL', m => {
    const model = confirmBeamDraft(decodeBeamDraft(toMDL(m)));
    return { model, solution: solveBeamForAvailableData(model) };
  }],
  ['direct', model => ({ model, solution: model.E === null ? solveBeamStatics(model) : solveGeneralBeam(model) })],
];

function expectRejection(run, m, pattern, label) {
  assert.throws(() => run(m), error => {
    assert.ok(error instanceof Error && !(error instanceof TypeError) && !(error instanceof ReferenceError),
      label + ' should produce a model diagnostic, got ' + error);
    assert.doesNotMatch(error.message, /undefined|null|NaN|Cannot read|is not a function/i);
    assert.match(error.message, pattern, label + ' unexpected message: ' + error.message);
    return true;
  }, label + ' must be rejected');
}

const horizontal = /水平|轴向|横向|[Xx]方向/;
const spacing = /坐标|间距|间隔|距离|位置过近|节点过近|结点过近|节点太近|结点太近/;
const chain = [1, 1.00000000027, 1.00000000053];
const permutations = [[0,1,2], [0,2,1], [1,0,2], [1,2,0], [2,0,1], [2,1,0]];
const transforms = [['original', x => x], ['translated', x => x + 0.75], ['mirrored', x => 4 - x]];

for (const [entry, run] of routes) {
  for (const full of [false, true]) {
    const label = entry + (full ? ' elastic' : ' statics');
    const accept = cs => {
      const { model, solution: s } = run(beam(full, cs));
      assert.equal(s.analysis, full ? 'elastic' : 'statics');
      near(s.eqX, 0, 'horizontal equilibrium');
      near(s.eqF, 0, 'vertical equilibrium');
      near(s.eqM, 0, 'moment equilibrium');
      return [model, s];
    };
    for (const [id, down, fx] of [[full ? 2 : 1, 1e6, 0.005], [full ? 4 : 3, 0, 1e-9]]) {
      test('B01-' + id + ' ' + label + ' rejects unsupported horizontal resultant', () => {
        expectRejection(run, beam(full, [...sliding, point(2, down, fx)]), horizontal, 'B01-' + id);
      });
    }
    test('B01 ' + label + ' horizontal equilibrium is independent of vertical scale and sign', () => {
      for (const down of [0, 20, 1e6, -1e6]) {
        for (const fx of [-0.005, 1e-9, -1e-9]) {
          expectRejection(run, beam(full, [...sliding, point(2, down, fx)]), horizontal, 'sliding supports');
        }
      }
      // The loads nearly cancel, but the remaining 1e-9 kN is not round-off.
      expectRejection(run, beam(full, [...sliding, point(1, 0, 0.1), point(2, 0, 0.2), point(3, 0, -0.299999999)]),
        horizontal, 'nonzero remainder');
      expectRejection(run, beam(full, [{ kind: 'guide', x: 0 }, point(4, 0, 1e-9)]), horizontal, 'horizontal guide');
    });
    test('B01 ' + label + ' self-balanced pair and unloaded axial datum', () => {
      const [m, s] = accept([...sliding, point(1, 8, -3), point(3, 8, 3)]);
      assert.equal(s.axialFree, true);
      for (const support of s.reactions) near(support.Rx, 0, 'roller cannot supply horizontal force', 1e-12);
      section(m, s, 2, { N: 3, V: 0, M: 8 });
      section(m, s, 1, { N: 0, V: 8, M: 8 }, { N: 3, V: 0, M: 8 });
      const [pure, transverse] = accept([...sliding, point(2, 20)]);
      section(pure, transverse, 2, { N: 0, V: 10, M: 20 }, { N: 0, V: -10, M: 20 });
    });
    test('B01 ' + label + ' detects a small remainder between opposite large forces', () => {
      for (const fx of [1e-9, -1e-12]) {
        const loads = [point(1, 0, 1e6), point(2, 0, fx), point(3, 0, -1e6)];
        for (const order of permutations) {
          expectRejection(run, beam(full, [...sliding, ...order.map(i => loads[i])]), horizontal, 'nonzero resultant');
        }
      }
    });
    test('B01 ' + label + ' accepts decimal cancellation without an artificial reaction', () => {
      const loads = [point(1, 0, 0.1), point(2, 0, 0.2), point(3, 0, -0.3)];
      for (const order of permutations) {
        const [m, s] = accept([...sliding, ...order.map(i => loads[i])]);
        for (const support of s.reactions) assert.equal(support.Rx, 0, 'free horizontal reaction');
        section(m, s, 2, { N: -0.1, V: 0, M: 0 }, { N: -0.3, V: 0, M: 0 });
      }
    });
    test('B01 ' + label + ' genuine horizontal restraints retain the applied load', () => {
      for (const fx of [1e-9, 0.005, -8]) {
        const [m, s] = accept([...simple, point(2, 20, fx)]);
        assert.equal(s.axialFree, false);
        near(s.reactions[0].Rx, -fx, 'pin reaction', 1e-13);
        near(s.reactions[1].Rx, 0, 'roller reaction', 1e-13);
        near(s.probe(1).right.N, fx, 'axial force left of point', 1e-13);
        section(m, s, 2, { N: fx, V: 10, M: 20 }, { N: 0, V: -10, M: 20 });
      }
      const [guide, supported] = accept([{ kind: 'guide', x: 0 }, roller(4, 0), point(2, 5, 3)]);
      near(supported.reactions[1].Rx, -3, 'horizontal roller reaction');
      section(guide, supported, 3, { N: -3, V: 0, M: 0 });
    });
    for (const [name, transform] of transforms) {
      test('B03 ' + label + ' rejects ' + name + ' near-coordinate chains in every order', () => {
        for (const order of permutations) {
          const loads = order.map(i => point(transform(chain[i]), i + 1));
          expectRejection(run, beam(full, [...simple, ...loads]), spacing, name + ' ' + order.join(','));
        }
      });
    }
    test('B03 ' + label + ' detects chains including distributed endpoints and a couple', () => {
      const loads = [{ kind: 'udl', x: 0, end: chain[0], value: 3 }, couple(chain[1], 2), point(chain[2], 3)];
      expectRejection(run, beam(full, [...simple, ...loads]), spacing, 'mixed coordinate chain');
    });
    test('B03 ' + label + ' a compact pair uses one position for both cuts and the probe', () => {
      const [m, s] = accept([...simple, point(1, 0), point(1.00000000039, 12)]);
      assert.equal(m.components[3].x, 1.00000000039, 'do not rewrite inputs');
      assert.equal(s.elements.length, 2);
      section(m, s, 1.00000000039, { V: 9, M: 9 }, { V: -3, M: 9 });
      // Beyond the first point's tolerance but still within the second point's.
      const x = 1.000000000401;
      section(m, s, x, { V: -3, M: 3 * (4 - x) });
      const snapshot = JSON.parse(JSON.stringify(s));
      assert.equal(beamSegmentAt(snapshot, x, 'left').a, 1);
      near(cutFreeBody(m, snapshot, x, 'right', 'left').result.V, -3, 'stored section');
    });
    test('B03 ' + label + ' a merged distributed endpoint preserves the physical span', () => {
      const [m, s] = accept([...simple, { kind: 'udl', x: 0, end: 3.99999999965, value: 6 }]);
      assert.equal(s.elements.at(-1).b, 4);
      section(m, s, 2, { V: 0, M: 12 });
      section(m, s, 4, { V: -12, M: 0 });
    });
    test('B03 ' + label + ' exact coincident forces each contribute once', () => {
      const loads = [point(1, 1), point(1, 2), point(1, 3)];
      for (const order of permutations) {
        const [m, s] = accept([...simple, ...order.map(i => loads[i])]);
        near(s.reactions[0].R, 4.5, 'left reaction');
        near(s.reactions[1].R, 1.5, 'right reaction');
        section(m, s, 1, { N: 0, V: 4.5, M: 4.5 }, { N: 0, V: -1.5, M: 4.5 });
        section(m, s, 3, { N: 0, V: -1.5, M: 1.5 });
      }
    });
    test('B03 ' + label + ' coincident couples and a support load preserve jumps', () => {
      // Sum of couples = +14. An additional 2 kN at the pin only changes that reaction.
      const [m, s] = accept([...simple, couple(2, 12), couple(2, -3), couple(2, 5), point(0, 2)]);
      near(s.reactions[0].R, 5.5, 'left reaction including support load');
      near(s.reactions[1].R, -3.5, 'right reaction');
      section(m, s, 2, { N: 0, V: 3.5, M: 7 }, { N: 0, V: 3.5, M: -7 });
    });
  }
}

