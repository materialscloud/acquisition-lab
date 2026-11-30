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
  const W = 700, H = o.h || 340, T = 12;
  const k = Math.max(1, 640 / (svg.clientWidth || W)), L = 14 + 24 * k, R = W - 6 - 12 * k; // keep text readable on small charts
  const B = o.score ? H - 150 : H - 34, T2 = B + 34, B2 = H - 26;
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
  (o.data || []).forEach(d => { const isNew = (o.fresh || []).includes(d);
    if (isNew) el("circle", {cx: sx(d.x), cy: sy(d.y), r: 10, fill: "none", stroke: "var(--accent)", "stroke-width": 2});
    el("circle", {cx: sx(d.x), cy: sy(d.y), r: 5, fill: "var(--pt)", stroke: "var(--panel)", "stroke-width": 1.5}); });
  if (o.star) { el("circle", {cx: sx(o.star.x), cy: sy(o.star.y), r: 9, fill: "var(--accent)"});
    el("text", {x: sx(o.star.x), y: sy(o.star.y) + (o.star.below ? 30 : -16), "text-anchor": "middle", fill: "var(--fg)", "font-weight": 700, "font-family": "var(--font)", "font-size": 14 * k}).textContent = o.star.label; }
  if (o.score) {
    const v = o.score.vals, mn = Math.min(...v), mx = Math.max(...v), span = (mx - mn) || 1;
    const sy2 = y => B2 - (y - mn) / span * (B2 - T2);
    el("line", {x1: L, x2: R, y1: B2, y2: B2, stroke: "var(--grid)"});
    el("text", {x: L, y: T2 - 8, fill: "var(--muted)", "font-family": "var(--font)", "font-size": 13 * k}).textContent = o.score.label;
    el("path", {d: path([[sx(0), B2], ...g.map((x, i) => [sx(x), sy2(v[i])]), [sx(1), B2]]) + "Z", fill: o.score.color, opacity: .15});
    el("path", {d: path(g.map((x, i) => [sx(x), sy2(v[i])])), fill: "none", stroke: o.score.color, "stroke-width": 2});
    (o.picks || []).slice(0, 1).forEach(p => el("circle", {cx: sx(p.x), cy: sy2(v[Math.round(p.x * (g.length - 1))]), r: 5, fill: o.score.color}));
  }
}

function seg(id, onPick) { // segmented control; returns getter
  const box = $(id); let val = box.querySelector("[aria-pressed=true]").dataset.v;
  box.addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
    box.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); val = b.dataset.v; onPick(val); });
  return () => val;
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
  seg("g1mode", v => { mode = v; render(); }); render();
})();

// ---------- 2. scenario ----------
const r0 = rng(7), START_DATA = START.map(x => measure(x, r0));
(() => {
  const xs = GRID.filter((_, i) => i % 2 === 0); let curve = null, n = 0;
  const render = () => draw($("g2"), {h: 300, data: START_DATA, yLabel: "score", samples: curve ? [{xs, ys: curve, op: .9}] : []});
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
    $("g3farV").textContent = max < 1 ? "only the likely ones" : max < 2 ? "likely and less likely" : "including the unlikely ones"; };
  $("g3far").oninput = render; $("g3band").onchange = render; $("g3mean").onchange = render;
  $("g3new").onclick = () => { regen(); render(); };
  regen(); render();
})();

// ---------- 4. next best ----------
(() => {
  const f = fit(START_DATA); let strat = "explore", picks = [], last = {};
  const SCORE = {
    explore: {label: "Score = uncertainty (width of the band)", fn: x => f.at(x).sd},
    exploit: {label: "Score = expected improvement over the best so far", fn: (() => { const bar = Math.max(...START_DATA.map(o => f.at(o.x).mu));
      return x => { const p = f.at(x), z = (p.mu - bar) / p.sd, ph = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI);
        const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = ph * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))), P = z >= 0 ? 1 - d : d;
        return p.sd * (z * P + ph); }; })()},
    greedy: {label: "Score = predicted value", fn: x => f.at(x).mu}
  };
  const DESC = {
    explore: "<b>Go where we know least.</b> Picks the points where the band is widest. Each pick is then treated as known, so the next one goes somewhere else. Great for mapping the space; it ignores how good the results might be.",
    exploit: "<b>Go where a better result is most likely.</b> Weighs two things: how good the prediction is, and how unsure it is. A high prediction scores well, and so does a so-so prediction with a wide band, because the real value could turn out much higher. This is the balanced choice.",
    greedy: "<b>Go to the highest predicted point.</b> Uncertainty is ignored. Simple, but it never looks anywhere new, so it can get stuck. With a batch of 4 it proposes the same spot 4 times."
  };
  const render = () => {
    const sc = SCORE[strat];
    draw($("g4"), {h: 470, f, data: START_DATA, picks, yLabel: "score", score: {vals: GRID.map(sc.fn), label: sc.label, color: COL[strat]}});
    $("g4desc").innerHTML = DESC[strat];
    $("g4tbl").innerHTML = "<tr><th>#</th><th>additive</th><th>predicted score</th></tr>" + picks.map((p, i) => { const q = f.at(p.x);
      return `<tr><td style="color:${COL[p.cat]};font-weight:700">#${i + 1}</td><td>${pct(p.x)}</td><td>${q.mu.toFixed(1)} ± ${(2 * q.sd).toFixed(1)}</td></tr>`; }).join("");
  };
  const run = (regen) => { const prev = last[strat]; picks = suggest(START_DATA, strat); last[strat] = picks;
    if (regen && prev) { const key = p => p.x.toFixed(2), a = prev.map(key), moved = picks.filter(p => !a.includes(key(p))).length;
      $("g4status").textContent = moved ? `${moved} of 4 points moved slightly.` : "Same 4 points as before.";
    } else $("g4status").textContent = "";
    render(); };
  seg("g4strat", v => { strat = v; run(false); });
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
    draw($("g5"), {h: 340, f, data, ghost, fresh, picks, truth: $("g5true").checked, yLabel: "score"});
    $("g5n").textContent = data.length; $("g5sd").textContent = (2 * avgSd(f)).toFixed(1); $("g5best").textContent = bestOf(data).toFixed(1); };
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
    draw($("g6"), {h: 320, f, data, picks, truth: $("g6true").checked, yLabel: "score"});
    $("g6msg").textContent = !data.length ? "No data: flat guess, same uncertainty everywhere. The first 4 points are spread evenly across the range."
      : `${rounds} round${rounds > 1 ? "s" : ""} done. From here on, the selected strategy decides.`; };
  $("g6go").onclick = () => { data = data.concat(picks.map(p => measure(p.x, r))); rounds++; plan(); };
  $("g6reset").onclick = reset; $("g6true").onchange = render;
  reset();
})();

// ---------- 6b. clustered ----------
(() => {
  const S = ["greedy", "explore", "exploit"]; let st, rounds;
  const reset = () => { const r = rng(11), base = CLUSTER.map(x => measure(x, r));
    st = Object.fromEntries(S.map((s, i) => [s, {data: base.slice(), r: rng(3 + i)}])); rounds = 0; render(); };
  const render = () => { const show = $("g7true").checked;
    S.forEach(s => { const d = st[s].data, picks = suggest(d, s);
      draw($("g7" + s), {h: 300, f: fit(d), data: d, picks, truth: show, yLabel: "", fresh: d.slice(CLUSTER.length + 4 * Math.max(rounds - 1, 0))});
      $("g7" + s + "b").textContent = bestOf(d).toFixed(1); });
    $("g7n").textContent = rounds; };
  $("g7go").onclick = () => { S.forEach(s => { const o = st[s]; o.data = o.data.concat(suggest(o.data, s).map(p => measure(p.x, o.r))); }); rounds++; render(); };
  $("g7reset").onclick = reset; $("g7true").onchange = render;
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

// ---------- theme toggle (light default) ----------
(() => {
  const root = document.documentElement, b = $("theme");
  const set = t => { root.dataset.theme = t; b.textContent = t === "dark" ? "Light mode" : "Dark mode"; try { localStorage.setItem("theme", t); } catch (e) {}
    const fr = document.querySelector("iframe.play"); try { fr.contentDocument.documentElement.dataset.theme = t; } catch (e) {} };
  let t = "light"; try { t = localStorage.getItem("theme") || "light"; } catch (e) {}
  set(t); b.onclick = () => set(root.dataset.theme === "dark" ? "light" : "dark");
  // playground iframe: same theme + auto height
  const fr = document.querySelector("iframe.play");
  fr.addEventListener("load", () => { try { const d = fr.contentDocument; d.documentElement.dataset.theme = root.dataset.theme;
    new ResizeObserver(() => fr.style.height = d.documentElement.scrollHeight + "px").observe(d.body); } catch (e) {} });
})();
