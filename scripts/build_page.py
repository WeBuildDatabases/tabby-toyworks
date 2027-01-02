"""Assemble docs/index.html from docs/src/ and the heat-wave result files.
Numbers on the Results section come straight from results/runs/heat_*.json; the words from results/heat_copy.json.
Usage: python -m scripts.build_page"""
import json, pathlib

root = pathlib.Path(__file__).resolve().parent.parent
src = root / "docs" / "src"
runs = root / "results" / "runs"

R = {}
for f in sorted(runs.glob("heat_*.json")):
    d = json.loads(f.read_text())
    for name, v in d.items():
        key = ("lgbm_" if "lgbm" in f.name else "") + name
        R[key] = v
R.update(json.loads((root / "results" / "heat_copy.json").read_text()))

page = (src / "page.html").read_text()
page = page.replace("@@HERO_SVG@@", (src / "hero.svg").read_text())
page = page.replace("@@PAINT_TOY@@", (src / "painttoy.js").read_text())
page = page.replace("@@APP@@", (src / "app.js").read_text().replace("@@RESULTS@@", json.dumps(R)))
(root / "docs" / "index.html").write_text(page)
print("docs/index.html", len(page), "bytes; result sets:", sorted(k for k in R if isinstance(R[k], dict)))
