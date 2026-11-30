// Wires each section's figure to the GP engine in gp.js.
const $ = id => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";
const COL = {explore: "var(--explore)", exploit: "var(--exploit)", greedy: "var(--greedy)", sobol: "var(--sobol)"};
const NAME = {explore: "Exploration", exploit: "Exploitation", greedy: "Greedy exploitation", sobol: "Spread evenly"};
const START = [0.08, 0.28, 0.42, 0.6];
const CLUSTER = [0.1, 0.14, 0.18, 0.2, 0.22, 0.24, 0.27, 0.31];
const pct = x => (x * 10).toFixed(1) + "%";

// ---------- plotting ----------
// draw(svg, o): o.f = fitted model, o.data = measured points, plus optional layers.
function draw(svg, o) {
  const W = 700, res = +svg.dataset.reserve || 0;
  const cap = res && innerWidth > 1000 ? (innerHeight - res) * W / (svg.clientWidth || W) : Infinity; // fit one screen
  const H = Math.round(Math.max((o.h || 340) * 0.55, Math.min(o.h || 340, cap)));
  const k = Math.max(1, 640 / (svg.clientWidth || W)), T = o.topTitle ? 14 + 20 * k : 12, L = 14 + 24 * k + (o.yTitle ? 20 * k : 0), R = W - 6 - 12 * k; // keep text readable on small charts
  const B = o.score ? H - 150 : H - 34 - (o.xTitle ? 22 * k : 0), T2 = B + 34 + 14 * k, B2 = H - 26;
  const lo = o.lo ?? 55, hi = o.hi ?? 100;
  const sx = x => L + x * (R - L), sy = y => B - (y - lo) / (hi - lo) * (B - T);
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.textContent = "";
  svg.style.fontSize = 12 * k + "px";
  const cid = svg.id + "-clip";
  const el = (tag, a, parent = svg) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); parent.appendChild(e); return e; };
  const path = (pts) => pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join("");
  for (let v = 60; v <= hi; v += 10) { el("line", {x1: L, x2: R, y1: sy(v), y2: sy(v), stroke: "var(--grid)"});
    el("text", {x: L - 8, y: sy(v) + 4, "text-anchor": "end", fill: "var(--muted)"}).textContent = v; }
  el("text", {x: L, y: T + 2, fill: "var(--muted)", dy: "-2"}).textContent = o.yLabel ?? "";
  const ttl = {fill: "var(--fg)", "font-family": "var(--font)", "font-weight": 700, "font-size": 13 * k, "text-anchor": "middle"};
  if (o.xTitle) el("text", {...ttl, x: (L + R) / 2, y: B + 30 * k}).textContent = o.xTitle;
  if (o.yTitle) el("text", {...ttl, x: 0, y: 0, transform: `translate(${14 * k},${(T + B) / 2}) rotate(-90)`}).textContent = o.yTitle;
  const lt = {...ttl, "text-anchor": "start"};
  if (o.topTitle) el("text", {...lt, x: L, y: T - 10 * k}).textContent = o.topTitle;
  svg._geo = {W, L, R};
  const axisY = o.score ? B2 : B;
  for (let i = 0; i <= 10; i += 2) el("text", {x: sx(i / 10), y: axisY + 6 + 12 * k, "text-anchor": "middle", fill: "var(--muted)"}).textContent = i + "%";
  el("rect", {x: L, y: T, width: R - L, height: B - T}, el("clipPath", {id: cid}));
  const plotG = el("g", {"clip-path": `url(#${cid})`});
  const g = GRID, post = o.f ? g.map(x => o.f.at(x)) : null;
  if (o.ghost) { const gp = g.map(x => o.ghost.at(x));
    el("path", {d: path(g.map((x, i) => [sx(x), sy(gp[i].mu + 2 * gp[i].sd)])), fill: "none", stroke: "var(--ghost)", "stroke-dasharray": "4 4"}, plotG);
    el("path", {d: path(g.map((x, i) => [sx(x), sy(gp[i].mu - 2 * gp[i].sd)])), fill: "none", stroke: "var(--ghost)", "stroke-dasharray": "4 4"}, plotG); }
  if (post && o.band !== false) el("path", {d: path(g.map((x, i) => [sx(x), sy(post[i].mu + 2 * post[i].sd)]).concat(g.slice().reverse().map((x, j) => { const i = g.length - 1 - j; return [sx(x), sy(post[i].mu - 2 * post[i].sd)]; }))) + "Z", fill: "var(--band)"}, plotG);
  (o.samples || []).forEach(s => el("path", {d: path(s.xs.map((x, i) => [sx(x), sy(s.ys[i])])), fill: "none", stroke: "var(--accent-ink)", "stroke-width": 1.4, opacity: s.op}, plotG));
  if (o.truth) el("path", {d: path(g.map(x => [sx(x), sy(truth(x))])), fill: "none", stroke: o.truthColor || "var(--true)", "stroke-width": o.truthW || 2, "stroke-dasharray": o.truthDash ?? "6 4", opacity: o.truthOp ?? 1}, plotG);
  if (post && o.mean !== false) el("path", {d: path(g.map((x, i) => [sx(x), sy(post[i].mu)])), fill: "none", stroke: "var(--accent)", "stroke-width": 3}, plotG);
  (o.picks || []).forEach((p, i, all) => {
    el("line", {x1: sx(p.x), x2: sx(p.x), y1: T, y2: B, stroke: COL[p.cat], "stroke-width": 2, opacity: .75});
    const n = all.slice(0, i).filter(q => Math.abs(sx(q.x) - sx(p.x)) < 30 * k).length; // stack labels of nearby picks
    const lbl = el("text", {x: sx(p.x) + 5, y: T + 14 * k * (n + 1), fill: COL[p.cat], "font-weight": 700});
    lbl.textContent = "#" + (i + 1);
    if (p.x > 0.95) { lbl.setAttribute("x", sx(p.x) - 5); lbl.setAttribute("text-anchor", "end"); }
    if (post) el("circle", {cx: sx(p.x), cy: sy(o.f.at(p.x).mu), r: 5, fill: "var(--panel)", stroke: COL[p.cat], "stroke-width": 2});
  });
  if (o.probe && post) { // inspector: the range of possible results at one x, drawn as a sideways bell
    const pr = o.probe, p = o.f.at(pr.x), X = sx(pr.x), dir = pr.x > 0.78 ? -1 : 1, col = COL[pr.mode];
    el("line", {x1: X, x2: X, y1: T, y2: o.score ? B2 : B, stroke: "var(--fg)", "stroke-dasharray": "3 3", "stroke-width": 1.5, opacity: .7});
    if (pr.mode === "exploit") { el("line", {x1: L, x2: R, y1: sy(pr.bar), y2: sy(pr.bar), stroke: col, "stroke-dasharray": "8 4", "stroke-width": 1.5});
      el("text", {x: L + 6, y: sy(pr.bar) - 6, fill: col, "font-weight": 700}).textContent = "best so far " + pr.bar.toFixed(1); }
    const ys = Array.from({length: 61}, (_, i) => p.mu - 3 * p.sd + i * p.sd / 10), wM = 90;
    const poly = yy => path([[X, sy(yy[0])], ...yy.map(y => [X + dir * wM * Math.exp(-(((y - p.mu) / p.sd) ** 2) / 2), sy(y)]), [X, sy(yy[yy.length - 1])]]) + "Z";
    el("path", {d: poly(ys), fill: pr.mode === "explore" ? col : "var(--ghost)", opacity: pr.mode === "explore" ? .3 : .22, stroke: "var(--ghost)"}, plotG);
    if (pr.mode === "exploit") { const up = ys.filter(y => y > pr.bar); if (up.length > 1) el("path", {d: poly([pr.bar, ...up]), fill: col, opacity: .6}, plotG); }
    if (pr.mode === "explore") { const xa = X - dir * 7, y1 = sy(p.mu - 2 * p.sd), y2 = sy(p.mu + 2 * p.sd);
      el("line", {x1: xa, x2: xa, y1, y2, stroke: col, "stroke-width": 3}, plotG);
      [y1, y2].forEach(y => el("line", {x1: xa - 6, x2: xa + 6, y1: y, y2: y, stroke: col, "stroke-width": 3}, plotG)); }
    el("circle", {cx: X, cy: sy(p.mu), r: 6, fill: pr.mode === "greedy" ? col : "var(--fg)", stroke: "var(--panel)", "stroke-width": 1.5});
  }
  (o.data || []).forEach(d => { const isNew = (o.fresh || []).includes(d);
    if (isNew) el("circle", {cx: sx(d.x), cy: sy(d.y), r: 10, fill: "none", stroke: "var(--accent)", "stroke-width": 2});
    el("circle", {cx: sx(d.x), cy: sy(d.y), r: 5, fill: "var(--pt)", stroke: "var(--panel)", "stroke-width": 1.5}); });
  if (o.star) { el("circle", {cx: sx(o.star.x), cy: sy(o.star.y), r: 9, fill: "var(--accent)"});
    el("text", {x: sx(o.star.x), y: sy(o.star.y) + (o.star.below ? 30 : -16), "text-anchor": "middle", fill: "var(--fg)", "font-weight": 700, "font-family": "var(--font)", "font-size": 14 * k}).textContent = o.star.label; }
  if (o.score) {
    const v = o.score.vals, mn = Math.min(...v), mx = Math.max(...v), span = (mx - mn) || 1;
    const sy2 = y => B2 - (y - mn) / span * (B2 - T2);
    el("line", {x1: L, x2: R, y1: B2, y2: B2, stroke: "var(--grid)"});
    el("text", {...lt, x: L, y: T2 - 10 * k}).textContent = o.score.label;
    if (mx > mn && k < 1.3 && o.score.label.length > 25) el("text", {x: R, y: T2 - 10 * k, "text-anchor": "end", fill: "var(--muted)", "font-family": "var(--font)", "font-size": 12 * k}).textContent = "higher = test here first";
    el("path", {d: path([[sx(0), B2], ...g.map((x, i) => [sx(x), sy2(v[i])]), [sx(1), B2]]) + "Z", fill: o.score.color, opacity: .15});
    el("path", {d: path(g.map((x, i) => [sx(x), sy2(v[i])])), fill: "none", stroke: o.score.color, "stroke-width": 2});
    (o.picks || []).slice(0, 1).forEach(p => el("circle", {cx: sx(p.x), cy: sy2(v[Math.round(p.x * (g.length - 1))]), r: 5, fill: o.score.color}));
    if (o.probe) { const X = sx(o.probe.x), Y = sy2(v[Math.round(o.probe.x * (g.length - 1))]);
      el("circle", {cx: X, cy: Y, r: 6, fill: "var(--panel)", stroke: "var(--fg)", "stroke-width": 2}); }
  }
}

const RENDERS = []; // redraw on resize so charts keep fitting the screen
addEventListener("resize", () => { clearTimeout(RENDERS.t); RENDERS.t = setTimeout(() => RENDERS.forEach(f => f()), 150); });

function seg(id, onPick) { // segmented control; returns getter
  const box = $(id); let val = box.querySelector("[aria-pressed=true]").dataset.v;
  box.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
    box.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); val = b.dataset.v; onPick(val); });
  return () => val;
}
// acquisition function curve for the bottom panel
const ACQ_NAME = {explore: "uncertainty", exploit: "expected improvement", greedy: "predicted value"};
function acq(f, data, strat, short) {
  if (!data.length) return {vals: GRID.map(() => 0), color: COL.sobol, label: short ? "acquisition: flat" : "BOTTOM: acquisition function is flat (no data: every point scores the same)"};
  const bar = Math.max(...data.map(o => f.at(o.x).mu));
  const fn = strat === "explore" ? x => f.at(x).sd : strat === "greedy" ? x => f.at(x).mu : x => { const p = f.at(x); return ei(p.mu, p.sd, bar); };
  return {vals: GRID.map(fn), color: COL[strat], label: short ? "acquisition function" : "BOTTOM: acquisition function = " + ACQ_NAME[strat]};
}
const avgSd = f => GRID.reduce((s, x) => s + f.at(x).sd, 0) / GRID.length;
const bestOf = d => d.length ? Math.max(...d.map(o => o.y)) : null;

// ---------- 1. goal ----------
(() => {
  let mode = "max";
  const xs = GRID, ys = xs.map(truth);
  const render = () => { const i = mode === "max" ? ys.indexOf(Math.max(...ys)) : ys.indexOf(Math.min(...ys));
    draw($("g1"), {h: 300, truth: true, truthDash: "", truthColor: "var(--fg)", truthW: 2.5, truthOp: .55, lo: 60, hi: 95, yLabel: "result",
      star: {x: xs[i], y: ys[i], label: mode === "max" ? "the maximum" : "the minimum", below: mode === "min"}}); };
  seg("g1mode", v => { mode = v; render(); }); render(); RENDERS.push(render);
})();

// ---------- 2. scenario ----------
const r0 = rng(7), START_DATA = START.map(x => measure(x, r0));
(() => {
  const xs = GRID.filter((_, i) => i % 2 === 0); let curve = null, n = 0;
  const render = () => draw($("g2"), {h: 320, data: START_DATA, xTitle: "Additive amount (%)", yTitle: "Quality score", samples: curve ? [{xs, ys: curve, op: .9}] : []});
  RENDERS.push(() => render());
  $("g2draw").onclick = () => { const s = sampleDevs(START_DATA, xs, 1, Math.random); curve = s.mean.map((m, i) => m + s.devs[0][i]); n++;
    $("g2draw").textContent = "Draw another curve"; $("g2msg").textContent = n === 1 ? "This curve passes near every point." : `Curve #${n}. Also passes near every point. Which one is right?`; render(); };
  render();
})();

// ---------- 3. curves ----------
(() => {
  const xs = GRID.filter((_, i) => i % 2 === 0), f = fit(START_DATA); let curves = [];
  const C = [0.3, 0.5, 0.7, 0.9, 1.1, 1.3, 1.5, 1.8, 2.1, 2.5, 3.0]; // how far from the mean, in "typical deviations"
  const regen = () => { const s = sampleDevs(START_DATA, xs, C.length * 2, Math.random), sd = xs.map(x => f.at(x).sd);
    curves = s.devs.map((d, k) => { const rms = Math.sqrt(d.reduce((a, v, i) => a + (v / sd[i]) ** 2, 0) / d.length) || 1, c = C[k % C.length];
      return {c, ys: s.mean.map((m, i) => m + c * d[i] / rms)}; }); };
  const render = () => { const max = +$("g3far").value;
    draw($("g3"), {h: 320, f, data: START_DATA, yLabel: "score", band: $("g3band").checked, mean: $("g3mean").checked,
      samples: curves.filter(c => c.c <= max).map(c => ({xs, ys: c.ys, op: Math.max(.12, Math.exp(-c.c * c.c / 2))}))});
    $("g3farV").textContent = max < 1 ? "showing only the most likely curves" : max < 2 ? "showing likely and less likely curves" : "showing all, including unlikely curves"; };
  RENDERS.push(() => render());
  $("g3far").oninput = render; $("g3band").onchange = render; $("g3mean").onchange = render;
  $("g3new").onclick = () => { regen(); render(); };
  regen(); render();
})();

// ---------- 4. next best ----------
(() => {
  const f = fit(START_DATA); let strat = "explore", picks = [], last = {}, probe = null;
  const bar = Math.max(...START_DATA.map(o => f.at(o.x).mu)); // best the model believes it has measured
  const SCORE = {
    explore: {label: "BOTTOM: acquisition function = uncertainty", fn: x => f.at(x).sd},
    exploit: {label: "BOTTOM: acquisition function = expected improvement", fn: x => { const p = f.at(x); return ei(p.mu, p.sd, bar); }},
    greedy: {label: "BOTTOM: acquisition function = predicted value", fn: x => f.at(x).mu}
  };
  const HOW = { // step-by-step readout for the inspected point
    explore: (x, p) => `<li>At <b>${pct(x)}</b> the model predicts <b>${p.mu.toFixed(1)} ± ${(2 * p.sd).toFixed(1)}</b>. The bell shows the range of results it thinks are possible here.</li>
      <li>Exploration only looks at how wide that range is (the bar next to the bell).</li><li>Wider range = higher score. Score here: <b>±${(2 * p.sd).toFixed(1)}</b>.</li>`,
    exploit: (x, p) => { const P = Phi((p.mu - bar) / p.sd), e = ei(p.mu, p.sd, bar);
      return `<li>At <b>${pct(x)}</b> the model predicts <b>${p.mu.toFixed(1)} ± ${(2 * p.sd).toFixed(1)}</b>. The bell shows the range of possible results.</li>
      <li>The dashed line is the best result so far (${bar.toFixed(1)}). The <b style="color:var(--exploit)">shaded part of the bell</b> is where this experiment would beat it: <b>${(100 * P).toFixed(0)}% chance</b>.</li>
      <li>Average the gain over the best, counting "doesn't beat it" as zero: <b>+${e.toFixed(2)}</b>. That is the score. A big bell above the line wins, whether it got there by a high prediction or by wide uncertainty.</li>`; },
    greedy: (x, p) => `<li>At <b>${pct(x)}</b> the model predicts <b>${p.mu.toFixed(1)}</b>.</li><li>Greedy uses that number as the score. The ± ${(2 * p.sd).toFixed(1)} range is ignored, so a point it knows little about never gets a chance.</li>`
  };
  const DESC = {
    explore: "<b>Go where we know least.</b> Picks the points where the band is widest. Each pick is then treated as known, so the next one goes somewhere else. Great for mapping the space; it ignores how good the results might be.",
    exploit: "<b>Go where a better result is most likely.</b> Weighs two things: how good the prediction is, and how unsure it is. A high prediction scores well, and so does a so-so prediction with a wide band, because the real value could turn out much higher. This is the balanced choice.",
    greedy: "<b>Go to the highest predicted point.</b> Uncertainty is ignored. Simple, but it never looks anywhere new, so it can get stuck. With a batch of 3 it proposes the same spot 3 times."
  };
  const render = () => {
    const sc = SCORE[strat];
    const px = probe ?? picks[0].x;
    draw($("g4"), {h: 540, f, data: START_DATA, picks, yTitle: "Quality score", topTitle: "TOP: what the model predicts",
      probe: {x: px, mode: strat, bar}, score: {vals: GRID.map(sc.fn), label: sc.label, color: COL[strat]}});
    $("g4how").innerHTML = HOW[strat](px, f.at(px));
    $("g4desc").innerHTML = DESC[strat];
  };
  const run = (regen) => { const prev = last[strat]; picks = suggest(START_DATA, strat); last[strat] = picks;
    if (regen && prev) { const key = p => p.x.toFixed(2), a = prev.map(key), moved = picks.filter(p => !a.includes(key(p))).length;
      $("g4status").textContent = moved ? `${moved} of 3 points moved slightly.` : "Same 3 points as before.";
    } else $("g4status").textContent = "";
    render(); };
  RENDERS.push(() => render());
  seg("g4strat", v => { strat = v; probe = null; run(false); });
  const svg4 = $("g4"), toX = e => { const r = svg4.getBoundingClientRect(), g = svg4._geo; return Math.min(1, Math.max(0, ((e.clientX - r.left) / r.width * g.W - g.L) / (g.R - g.L))); };
  svg4.addEventListener("pointermove", e => { if (e.pointerType === "mouse" || e.buttons) { probe = toX(e); render(); } });
  svg4.addEventListener("pointerdown", e => { probe = toX(e); render(); });
  $("g4regen").onclick = () => run(true);
  run(false);
})();

// ---------- 5. run ----------
(() => {
  let data, ghost, fresh, picks, r;
  const getStrat = seg("g5strat", () => plan());
  const reset = () => { r = rng(21); data = START_DATA.slice(); ghost = null; fresh = []; $("g5hist").textContent = ""; plan(); };
  const plan = () => { picks = suggest(data, getStrat()); render(); };
  const render = () => { const f = fit(data);
    draw($("g5"), {h: 520, f, data, ghost, fresh, picks, truth: $("g5true").checked, yTitle: "Quality score", topTitle: "TOP: what the model predicts", score: acq(f, data, getStrat())});
    $("g5n").textContent = data.length; $("g5sd").textContent = (2 * avgSd(f)).toFixed(1); $("g5best").textContent = bestOf(data).toFixed(1); };
  RENDERS.push(() => render());
  $("g5go").onclick = () => { const before = fit(data), sd0 = 2 * avgSd(before);
    fresh = picks.map(p => measure(p.x, r)); data = data.concat(fresh); ghost = before;
    $("g5hist").textContent = `Average uncertainty went from ±${sd0.toFixed(1)} to ±${(2 * avgSd(fit(data))).toFixed(1)}. The dashed lines show the old band.`;
    plan(); };
  $("g5reset").onclick = reset; $("g5true").onchange = render;
  reset();
})();

// ---------- 6a. no data ----------
(() => {
  let data, picks, r, rounds;
  const getStrat = seg("g6strat", () => plan());
  const reset = () => { r = rng(5); data = []; rounds = 0; plan(); };
  const plan = () => { picks = suggest(data, getStrat()); render(); };
  const render = () => { const f = fit(data);
    draw($("g6"), {h: 500, f, data, picks, truth: $("g6true").checked, yTitle: "Quality score", topTitle: "TOP: what the model predicts", score: acq(f, data, getStrat())});
    $("g6msg").textContent = !data.length ? ""
      : `${rounds} round${rounds > 1 ? "s" : ""} done. From here on, the selected strategy decides.`; };
  RENDERS.push(() => render());
  $("g6go").onclick = () => { data = data.concat(picks.map(p => measure(p.x, r))); rounds++; plan(); };
  $("g6reset").onclick = reset; $("g6true").onchange = render;
  reset();
})();

// ---------- 6b. clustered ----------
(() => {
  const S = ["greedy", "explore", "exploit"]; let st, rounds;
  const DESC7 = {
    greedy: "<b>Greedy</b> keeps re-testing the hump it already knows. It never finds out there's something better.",
    explore: "<b>Exploration</b> maps the whole range evenly. It learns a lot, but doesn't focus on the best region.",
    exploit: "<b>Exploitation</b> checks unknown regions because they might hold something better, then focuses where it finds it."
  };
  const getStrat = seg("g7strat", () => render());
  const reset = () => { const r = rng(11), base = CLUSTER.map(x => measure(x, r));
    st = Object.fromEntries(S.map((s, i) => [s, {data: base.slice(), r: rng(3 + i)}])); rounds = 0; render(); };
  const render = () => { const s = getStrat(), d = st[s].data, f = fit(d);
    draw($("g7"), {h: 520, f, data: d, picks: suggest(d, s), truth: $("g7true").checked, yTitle: "Quality score", topTitle: "TOP: what the model predicts",
      fresh: rounds ? d.slice(-3) : [], score: acq(f, d, s)});
    S.forEach(k => $("g7" + k + "b").textContent = bestOf(st[k].data).toFixed(1));
    document.querySelectorAll(".score7 tr[data-s]").forEach(tr => tr.classList.toggle("on", tr.dataset.s === s));
    $("g7desc").innerHTML = DESC7[s]; $("g7n").textContent = rounds; };
  RENDERS.push(() => render());
  $("g7go").onclick = () => { S.forEach(s => { const o = st[s]; o.data = o.data.concat(suggest(o.data, s).map(p => measure(p.x, o.r))); }); rounds++; render(); };
  $("g7reset").onclick = reset; $("g7true").onchange = render;
  reset();
})();

// ---------- 8. playground ----------
(() => {
  let data, r, picks, hover = null, used = 0;
  const STARTS = {spread: START, empty: [], cluster: CLUSTER};
  const getStart = seg("g8start", () => reset()), getAcq = seg("g8acq", () => render());
  const mix = () => { const cl = (v, a, b) => Math.min(b, Math.max(a, Math.round(+v || 0)));
    const q = cl($("g8q").value, 1, 8), e = cl($("g8exp").value, 0, q), g = cl($("g8gr").value, 0, q - e);
    $("g8q").value = q; $("g8exp").value = e; $("g8gr").value = g; $("g8log").textContent = q - e - g; return {q, e, g, x: q - e - g}; };
  const plan = () => { const m = mix();
    if (!data.length) { picks = suggest([], "sobol", m.q, r, used + 1); render(); return; }
    const fant = data.slice(); picks = [];
    [["exploit", m.x], ["greedy", m.g], ["explore", m.e]].forEach(([s, n]) => { if (!n) return;
      const f = fit(fant.slice()), ps = suggest(fant, s, n);
      ps.forEach(p => { picks.push(p); fant.push({x: p.x, y: f.at(p.x).mu, n: 1e-4}); }); });
    render(); };
  const render = () => { const f = fit(data), s = getAcq();
    draw($("g8"), {h: 540, f, data, picks, truth: $("g8true").checked, yTitle: "Quality score", topTitle: "TOP: what the model predicts (click to measure)",
      score: acq(f, data, s), probe: hover == null || !data.length ? null : {x: hover, mode: s, bar: Math.max(...data.map(o => f.at(o.x).mu))}});
    $("g8n").textContent = data.length; $("g8best").textContent = data.length ? bestOf(data).toFixed(1) : "–";
    if (hover != null) { const p = f.at(hover); $("g8read").innerHTML = `At <b>${pct(hover)}</b>: predicted <b>${p.mu.toFixed(1)} ± ${(2 * p.sd).toFixed(1)}</b>. Click to measure it.`; } };
  const reset = () => { r = rng(9); used = 0; data = STARTS[getStart()].map(x => measure(x, r)); hover = null; plan(); };
  RENDERS.push(() => render());
  ["g8q", "g8exp", "g8gr"].forEach(id => $(id).onchange = plan);
  $("g8go").onclick = () => { if (!data.length) used += picks.length; data = data.concat(picks.map(p => measure(p.x, r))); plan(); };
  $("g8reset").onclick = reset; $("g8true").onchange = render;
  const svg = $("g8"), toX = e => { const b = svg.getBoundingClientRect(), g = svg._geo; return ((e.clientX - b.left) / b.width * g.W - g.L) / (g.R - g.L); };
  svg.addEventListener("pointermove", e => { const x = toX(e); if (e.pointerType !== "mouse" || x < 0 || x > 1) return; hover = x; render(); });
  svg.addEventListener("click", e => { const x = toX(e); if (x < 0 || x > 1) return; data = data.concat([measure(x, r)]); hover = x; plan(); });
  reset();
})();

// ---------- nav: highlight the section in view ----------
(() => {
  const links = [...document.querySelectorAll("nav.side a")], map = new Map(links.map(a => [a.getAttribute("href").slice(1), a]));
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { links.forEach(a => a.classList.remove("on"));
    const a = map.get(e.target.id); if (a) { a.classList.add("on"); a.scrollIntoView({block: "nearest", inline: "nearest"}); } } }),
    {rootMargin: "-20% 0px -70% 0px"});
  document.querySelectorAll("[data-nav]").forEach(s => io.observe(s));
})();

