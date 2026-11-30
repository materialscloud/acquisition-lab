# Acquisition Function Lab

Customer-facing interactive guide: how AI suggestions pick the next experiment (uncertainty, exploration vs exploitation vs greedy, imperfect starting data). Static site, no build.

Live: https://materialscloud.github.io/acquisition-lab/

- `index.html` - the long-scroll guide (sidebar sections)
- `app.js` - one block per section's figure
- `gp.js` - the shared Gaussian-process engine + strategies (`node -e` friendly, `module.exports` at the bottom)
- `playground.html` - the full lab (from the internal artifact claude.ai/artifact/28CVkqQKFNYuVSAnhjRDgd), embedded as the last section
- `styles.css`, `logo.svg`

Preview: `python3 -m http.server 8000`, open http://localhost:8000
Deploy: commit + push to `main`; GitHub Pages redeploys in ~1 min.
