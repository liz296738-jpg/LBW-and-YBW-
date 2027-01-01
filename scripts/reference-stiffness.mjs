// Test reference only. Independent displacement method, not recovered release code.
// All input nodes are exact fixture coordinates. Requested sections become extra
// nodes, so we need neither interpolation of displacements nor the app's probes.
import assert from 'node:assert/strict';

// Cholesky on the diagonally scaled, unconstrained stiffness matrix.
function solve(K, F, free) {
  const scale = free.map(i => Math.sqrt(K[i][i]));
  const L = free.map((i, a) => free.map((j, b) => K[i][j] / (scale[a] * scale[b])));
  const y = free.map((i, a) => F[i] / scale[a]);
  for (let a = 0; a < free.length; a++) {
    for (let b = 0; b <= a; b++) {
      let s = L[a][b];
      for (let k = 0; k < b; k++) s -= L[a][k] * L[b][k];
      if (a === b) assert.ok(s > 0, 'reference stiffness is not positive definite');
      L[a][b] = a === b ? Math.sqrt(s) : s / L[b][b];
    }
    for (let b = 0; b < a; b++) y[a] -= L[a][b] * y[b];
    y[a] /= L[a][a];
  }
  const d = Array(F.length).fill(0);
  for (let a = free.length - 1; a >= 0; a--) {
    for (let b = a + 1; b < free.length; b++) y[a] -= L[b][a] * y[b];
    y[a] /= L[a][a];
    d[free[a]] = y[a] / scale[a];
  }
  return d;
}

export function referenceStiffness({ L, E, A, I, components }, sections = []) {
  assert.ok(L > 0 && E > 0 && A > 0 && I > 0);
  const EA = E * 1e6 * (A * 1e-4), EI = E * 1e6 * (I * 1e-8); // kN, m
  const positions = new Set([0, L, ...sections]);
  const hinges = new Set(), supports = [], loads = [];
  for (const c of components) {
    positions.add(c.x);
    switch (c.kind) {
      case 'hinge': hinges.add(c.x); break;
      case 'fixed': case 'pin': case 'roller':
        if (c.kind === 'roller') assert.equal(c.angle ?? 90, 90);
        supports.push(c);
        break;
      case 'udl': case 'linear':
        positions.add(c.end);
        loads.push(c);
        break;
      case 'point': case 'couple': break;
      default: throw Error('Unsupported reference component ' + c.kind);
    }
  }

  let n = 0;
  const nodes = new Map();
  for (const x of [...positions].sort((a,b) => a-b)) {
    assert.ok(x >= 0 && x <= L);
    const u = n++, w = n++, l = n++, r = hinges.has(x) ? n++ : l;
    nodes.set(x, { x, u, w, l, r });
  }
  const locked = new Set();
  for (const c of supports) {
    const j = nodes.get(c.x);
    locked.add(j.w);
    if (c.kind !== 'roller') locked.add(j.u);
    if (c.kind === 'fixed') locked.add(j.l);
  }
  const K = Array.from({length:n}, () => Array(n).fill(0)), F = Array(n).fill(0);
  for (const c of components) {
    const j = nodes.get(c.x);
    if (c.kind === 'point') {
      F[j.u] += c.fx ?? 0;
      F[j.w] -= c.value;
    }
    if (c.kind === 'couple') {
      assert.equal(j.l, j.r, 'couple at hinge requires a specified side');
      F[j.l] += c.value;
    }
  }

  // Usual constant-EI cubic Hermite element. Integrating its four shape
  // functions against downward linear loading gives the consistent vector f.
  const elements = [], grid = [...nodes.values()];
  for (let i = 1; i < grid.length; i++) {
    const a = grid[i-1], b = grid[i], h = b.x - a.x;
    const p = EA/h, v = 12*EI/h**3, t = 6*EI/h**2, g = 2*EI/h;
    const ke = [
      [p,0,0,-p,0,0], [0,v,t,0,-v,t], [0,t,2*g,0,-t,g],
      [-p,0,0,p,0,0], [0,-v,-t,0,v,-t], [0,t,g,0,-t,2*g]
    ];
    const active = loads.filter(c => c.x <= a.x && c.end >= b.x);
    const q = x => active.reduce((s, c) => s + (c.kind === 'udl' ? c.value :
      ((c.end-x)*c.value + (x-c.x)*c.endValue)/(c.end-c.x)), 0);
    const q0 = q(a.x), q1 = q(b.x);
    const f = [0, -h*(7*q0+3*q1)/20, -h*h*(3*q0+2*q1)/60,
               0, -h*(3*q0+7*q1)/20,  h*h*(2*q0+3*q1)/60];
    const dofs = [a.u,a.w,a.r,b.u,b.w,b.l];
    dofs.forEach((row, j) => {
      F[row] += f[j];
      dofs.forEach((col, k) => K[row][col] += ke[j][k]);
    });
    elements.push({ a,b,ke,f,dofs });
  }

  const d = solve(K, F, F.map((_,i) => i).filter(i => !locked.has(i)));
  const residual = i => locked.has(i) ? K[i].reduce((s,k,j) => s+k*d[j], 0)-F[i] : 0;
  const reactions = supports.map(({x}) => {
    const j = nodes.get(x);
    return { x, Rx:residual(j.u), R:residual(j.w), C:residual(j.l) };
  });
  for (const {a,b,ke,f,dofs} of elements) {
    const [X1,Y1,C1,X2,Y2,C2] = ke.map((row,i) =>
      row.reduce((sum,k,j) => sum + k*d[dofs[j]], 0) - f[i]);
    a.right = {N:-X1, V:Y1, M:-C1, u:d[a.u], w:d[a.w], slope:d[a.r]};
    b.left  = {N:X2, V:-Y2, M:C2, u:d[b.u], w:d[b.w], slope:d[b.l]};
  }
  return { reactions, nodes };
}
