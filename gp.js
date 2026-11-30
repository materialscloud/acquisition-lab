// Gaussian-process engine shared by every section. One input x in [0,1], one output (score).
// ponytail: fixed GP hyperparameters; a real model fits them to the data.
const LS = 0.09, NOISE = 0.02, SCALE = 8, MEAS_SD = 1.6, PRIOR_MEAN = 75, N = 200;
const GRID = Array.from({length: N}, (_, i) => i / (N - 1));

// The hidden "real world". True max ~85.5 at x≈0.83, a smaller local hump near x≈0.22.
const truth = x => 70 + 6*Math.exp(-(((x-0.22)/0.15)**2)) + 18*Math.exp(-(((x-0.83)/0.06)**2)) - 3*x;

function rng(seed) { // seeded uniform; seed null -> Math.random
  if (seed == null) return Math.random;
  let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const gauss = r => Math.sqrt(-2*Math.log(r() || 1e-12)) * Math.cos(2*Math.PI*r());
const measure = (x, r) => ({x, y: truth(x) + MEAS_SD*gauss(r)});

const kern = (a, b) => Math.exp(-((a-b)**2) / (2*LS*LS));
function chol(A) { const n = A.length, M = A.map(r => r.map(() => 0));
  for (let i=0;i<n;i++) for (let j=0;j<=i;j++) { let s = A[i][j]; for (let p=0;p<j;p++) s -= M[i][p]*M[j][p];
    M[i][j] = i===j ? Math.sqrt(Math.max(s,1e-10)) : s / M[j][j]; } return M; }
function fwd(M, b) { const v=[]; for (let i=0;i<b.length;i++){ let s=b[i]; for (let p=0;p<i;p++) s-=M[i][p]*v[p]; v.push(s/M[i][i]); } return v; }
function bwd(M, b) { const n=b.length, v=Array(n); for (let i=n-1;i>=0;i--){ let s=b[i]; for (let p=i+1;p<n;p++) s-=M[p][i]*v[p]; v[i]=s/M[i][i]; } return v; }

// fit(data) -> {at(x) -> {mu, sd}, cov(xs) -> posterior covariance matrix}
function fit(data) {
  if (!data.length) return { at: () => ({mu: PRIOR_MEAN, sd: SCALE}),
    cov: xs => xs.map(a => xs.map(b => SCALE*SCALE*kern(a,b))), mean0: PRIOR_MEAN };
  const ym = data.reduce((s,o)=>s+o.y,0)/data.length;
  const M = chol(data.map((a,i) => data.map((b,j) => kern(a.x,b.x) + (i===j ? (a.n ?? NOISE) : 0))));
  const alpha = bwd(M, fwd(M, data.map(o => (o.y-ym)/SCALE)));
  const at = x => { const ks = data.map(o => kern(x,o.x)), v = fwd(M, ks);
    return { mu: ym + SCALE*ks.reduce((s,kv,i)=>s+kv*alpha[i],0),
             sd: SCALE*Math.sqrt(Math.max(1 - v.reduce((s,a)=>s+a*a,0), 1e-9)) }; };
  const cov = xs => { const V = xs.map(x => fwd(M, data.map(o => kern(x,o.x))));
    return xs.map((a,i) => xs.map((b,j) => SCALE*SCALE*(kern(a,b) - V[i].reduce((s,v,p)=>s+v*V[j][p],0)))); };
  return {at, cov, mean0: ym};
}

// Draw n plausible curves through the data on the points xs. Returns {mean, dev[k]} (dev = curve - mean).
function sampleDevs(data, xs, n, r) {
  const f = fit(data), C = f.cov(xs).map((row,i) => row.map((v,j) => v + (i===j ? 1e-6*SCALE*SCALE : 0)));
  const Lc = chol(C);
  return { mean: xs.map(x => f.at(x).mu), devs: Array.from({length: n}, () => {
    const z = xs.map(() => gauss(r)); return xs.map((_, i) => { let s = 0; for (let p=0;p<=i;p++) s += Lc[i][p]*z[p]; return s; }); }) };
}

const phi = z => Math.exp(-z*z/2)/Math.sqrt(2*Math.PI);
const Phi = z => { const t = 1/(1+0.2316419*Math.abs(z)); const d = phi(z)*t*(0.31938153+t*(-0.356563782+t*(1.781477937+t*(-1.821255978+t*1.330274429))));
  return z >= 0 ? 1-d : d; };
const ei = (mu, sd, bar) => { const z = (mu-bar)/sd; return sd*(z*Phi(z) + phi(z)); };

// 1D Sobol = base-2 van der Corput: 0.5, 0.25, 0.75, 0.125 ...
const vdc = n => { let v = 0, f = 0.5; for (; n; n >>= 1, f /= 2) if (n & 1) v += f; return v; };
const argmax = (xs, fn) => { let bx = xs[0], bv = -Infinity; for (const x of xs) { const v = fn(x); if (v > bv) { bv = v; bx = x; } } return bx; };

// Next q experiments for a strategy. Returns [{x, cat}].
//  explore: most uncertain point; each pick then counts as measured, so the next pick goes elsewhere.
//  exploit: expected improvement over a noise-aware "bar" (best value the model believes it has seen).
//           Random by design, like the real method: the bar is estimated from 8 random draws of what the
//           tested points are really worth. Regenerate -> new draws. Each pick is then pretend-measured at its
//           predicted value so the next pick goes elsewhere.
//  greedy:  highest predicted value, uncertainty ignored. Every slot lands on the same spot.
//  no data at all -> every strategy spreads the batch evenly (Sobol).
function suggest(data, strat, q = 3, r = Math.random, sobolStart = 1) {
  if (!data.length) return Array.from({length: q}, (_, i) => ({x: vdc(sobolStart + i), cat: "sobol"}));
  const f0 = fit(data);
  if (strat === "greedy") { const x = argmax(GRID, x => f0.at(x).mu); return Array.from({length: q}, () => ({x, cat: strat})); }
  let bars = [];
  if (strat === "exploit") {
    const xs = data.map(o => o.x), C = f0.cov(xs).map((row,i) => row.map((v,j) => v + (i===j ? 1e-6 : 0))), Lc = chol(C), mus = xs.map(x => f0.at(x).mu);
    bars = Array.from({length: 8}, () => { const z = xs.map(() => gauss(r));
      return Math.max(...mus.map((m,i) => { let s = m; for (let p=0;p<=i;p++) s += Lc[i][p]*z[p]; return s; })); });
  }
  const fant = data.slice(), picks = [];
  for (let i = 0; i < q; i++) {
    const f = fit(fant);
    const x = strat === "explore" ? argmax(GRID, x => f.at(x).sd)
      : argmax(GRID, x => { const p = f.at(x); return bars.reduce((s,b) => s + ei(p.mu, p.sd, b), 0); });
    const p = f.at(x);
    fant.push({x, y: p.mu, n: 1e-4}); // pending experiment: treated as known at its predicted value
    bars = bars.map(b => Math.max(b, p.mu)); // ...and if it beats the bar, the bar rises, so repeating it gains nothing
    picks.push({x, cat: strat});
  }
  return picks;
}

if (typeof module !== "undefined") module.exports = {truth, fit, suggest, measure, rng, sampleDevs, GRID, MEAS_SD};
