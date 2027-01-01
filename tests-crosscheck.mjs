// node --test --test-reporter=spec tests-crosscheck.mjs
// The five closed forms are derived in docs/crosscheck.md. The last test
// repeats a known short-span family and is not a new standard case.
import test from 'node:test';
import assert from 'node:assert/strict';
import { referenceStiffness } from './scripts/reference-stiffness.mjs';
import { solveGeneralBeam } from './dist/general-beam.mjs';
import { solveBeamStatics } from './dist/beam-statics.mjs';

const EI = 12000, EA = 1400000; // kN·m², kN
const beam = (L, ...parts) => ({
  L, E:200, A:70, I:6000, components:parts.map((c,i) => ({id:i+1,...c}))
});
const pin = x => ({kind:'pin',x}), roll = x => ({kind:'roller',x,angle:90});
const clamp = x => ({kind:'fixed',x}), hinge = x => ({kind:'hinge',x});
const force = (x,value,fx=0) => ({kind:'point',x,value,fx});
const moment = (x,value) => ({kind:'couple',x,value});
const udl = (x,end,value) => ({kind:'udl',x,end,value});
const withoutStiffness = m => ({...m,E:null,A:null,I:null});
const displacement = k => ['u','w','slope'].includes(k);
const close = (v,target,k,context) => {
  const tol = (displacement(k) ? 1e-14 : 1e-11) + 1e-11*Math.abs(target);
  assert.ok(Number.isFinite(v) && Math.abs(v-target) <= tol,
    context+' '+k+': '+v+' vs '+target+' (limit '+tol+')');
};

function check(name, model, determinate, reactions, sections) {
  test(name, t => {
    const mixed = solveGeneralBeam(model);
    const direct = referenceStiffness(model, sections.map(p => p[0]));
    const rigid = determinate ? solveBeamStatics(withoutStiffness(model)) : null;
    if (!determinate) assert.throws(() => solveBeamStatics(withoutStiffness(model)), /超静定/);
    const maxDiff = {action:0,kinematic:0};
    const compare = (a,b,c,theory,location) => {
      for (const [k,v] of Object.entries(b)) {
        if (k === 'x') { assert.equal(a.x,v); continue; }
        const bucket = displacement(k) ? 'kinematic' : 'action';
        maxDiff[bucket] = Math.max(maxDiff[bucket], Math.abs(a[k]-v));
        close(a[k],v,k,location+' mixed/direct');
        if (c && !displacement(k)) close(c[k],v,k,location+' statics/direct');
        if (c && displacement(k)) assert.equal(c[k], null);
      }
      for (const [k,v] of Object.entries(theory ?? {})) {
        close(a[k],v,k,location+' mixed/theory');
        close(b[k],v,k,location+' direct/theory');
        if (c && !displacement(k)) close(c[k],v,k,location+' statics/theory');
      }
    };
    assert.equal(direct.reactions.length,reactions.length);
    assert.equal(mixed.reactions.length,reactions.length);
    reactions.forEach(([Rx,R,C],i) => compare(mixed.reactions[i], direct.reactions[i],
      rigid?.reactions[i], {Rx,R,C}, 'support '+i));
    for (const [x,node] of direct.nodes) {
      const p = mixed.probe(x), s = rigid?.probe(x);
      for (const side of ['left','right']) {
        if (!node[side]) continue; // Never invent a section outside the beam.
        const theory = sections.find(row => row[0] === x && row[1] === side)?.[2];
        compare(p[side], node[side], s?.[side], theory, 'x='+x+' '+side);
      }
    }
    // Make a mislabelled theoretical limit fail instead of silently skipping it.
    for (const [x,side] of sections) assert.ok(direct.nodes.get(x)[side]);
    t.diagnostic('max |mixed-direct| (kN or kN·m) '+maxDiff.action.toExponential(4)
      +', (m or rad) '+maxDiff.kinematic.toExponential(4));
  });
}

check('C1 simply supported, oblique force and clockwise couple at one point',
  beam(5, pin(0),roll(5),force(2,11,-6),moment(2,-3)), true,
  [[6,6,0],[0,5,0]], [
    [2,'left',{N:-6,V:6,M:12,u:-12/EA,w:-27.6/EI,slope:-5.8/EI}],
    [2,'right',{N:0,V:-5,M:15,u:-12/EA,w:-27.6/EI,slope:-5.8/EI}]
  ]);
check('C2 cantilever, triangle load and zero-slope tip under a couple',
  beam(4, clamp(0),{kind:'linear',x:0,end:4,value:0,endValue:3},moment(4,6)), true,
  [[0,6,10]], [
    [0,'right',{M:-10,V:6}], [2,'left',{M:1,V:4.5}],
    [4,'left',{M:6,V:0,w:-22.4/EI,slope:0}]
  ]);
check('C3 two continuous equal spans, uniform load on first span only',
  beam(8,pin(0),roll(4),roll(8),udl(0,4,6)), false,
  [[0,10.5,0],[0,15,0],[0,-1.5,0]], [
    [2,'right',{w:-14/EI}], [4,'left',{M:-6,V:-13.5,w:0,slope:8/EI}],
    [4,'right',{M:-6,V:1.5,w:0,slope:8/EI}], [6,'left',{w:6/EI}]
  ]);
check('C4 unequal spans, hinged connection and loaded suspended span',
  beam(8,clamp(0),hinge(3),roll(8),udl(3,8,4)), true,
  [[0,10,30],[0,10,0]], [
    [3,'left',{M:0,V:10,w:-90/EI,slope:-45/EI}],
    [3,'right',{M:0,V:10,w:-90/EI,slope:-17/(6*EI)}],
    [5.5,'left',{M:12.5,V:0,w:-(45+3125/96)/EI}]
  ]);
check('C5 fixed ends, axial force and couple at center',
  beam(6,clamp(0),clamp(6),force(3,0,14),moment(3,8)), false,
  [[-7,2,2],[-7,-2,2]], [
    [3,'left',{N:7,V:2,M:4,u:21/EA,w:0,slope:3/EI}],
    [3,'right',{N:-7,V:2,M:-4,u:21/EA,w:0,slope:3/EI}]
  ]);

test('B04 conditioning diagnostic, small downward step beside 20 kN', t => {
  for (const b of [3.8,3.502]) {
    const m = beam(6,pin(0),roll(6),force(3.5,20),force(b,1e-5,8));
    const direct = referenceStiffness(m).nodes.get(b);
    const mixed = solveGeneralBeam(m).probe(b);
    const rigid = solveBeamStatics(withoutStiffness(m)).probe(b);
    const jump = p => p.right.V-p.left.V;
    for (const p of [mixed,rigid]) {
      close(jump(p),-1e-5,'V','small load');
      close(p.right.N-p.left.N,-8,'N','horizontal');
      close(p.right.M-p.left.M,0,'M','continuous');
    }
    // The displacement reference is deliberately observed, not used as truth
    // for the ill-conditioned short element. Never relax the mixed solver check.
    assert.ok(Number.isFinite(jump(direct)));
    if (b === 3.8) close(jump(direct),-1e-5,'V','well-spaced reference');
    t.diagnostic('x='+b+' m, jump V (kN), theory=-1e-5, mixed='+jump(mixed)
      +', statics='+jump(rigid)+', direct='+jump(direct));
  }
});
