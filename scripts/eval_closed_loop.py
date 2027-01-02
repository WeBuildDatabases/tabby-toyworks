"""Closed-loop comparison on the same seeds. Usage:
python -m scripts.eval_closed_loop --backend tabpfn --days 1 --seeds 100 101 102 [--cold 240]"""
import argparse, json, time, numpy as np, pandas as pd
from toyworks.data import log_run, sample_context
from toyworks.models import Pooled
from toyworks.controller import Fixed, FixedService, Threshold, ModelPredictive, run

ap = argparse.ArgumentParser()
ap.add_argument("--backend", default="tabpfn"); ap.add_argument("--checkpoint", default="checkpoints/tabpfn-v3.5-fast-20260909.safetensors")
ap.add_argument("--days", type=float, default=1); ap.add_argument("--seeds", type=int, nargs="+", default=[100, 101, 102])
ap.add_argument("--cold", type=int, default=None); ap.add_argument("--heat", type=int, default=None); ap.add_argument("--ctx", type=int, default=3000)
ap.add_argument("--controllers", nargs="+", default=["fixed", "threshold", "model"])
ap.add_argument("--roll_every", type=int, default=30); ap.add_argument("--roll_max", type=int, default=1500)
ap.add_argument("--log", default=None); ap.add_argument("--out", default=None)
a = ap.parse_args()
df = pd.read_parquet(a.log) if a.log else log_run(1, 20, motor_model=a.heat is not None)[1]
ctx = sample_context(df[(~df.test_line) & (df.day < 16)], a.ctx)
days = int(np.ceil(a.days))
res = {}
for name in a.controllers:
    goods = []; lines = []; trips = []; faults = []; t0 = time.time()
    for seed in a.seeds:
        if name == "fixed": c = Fixed()
        elif name == "threshold": c = Threshold()
        elif name == "fixed_service": c = FixedService()
        else:
            roll = name.startswith("rolling")
            c = ModelPredictive(Pooled(a.backend, checkpoint=a.checkpoint), name,
                                rolling=roll, explore=0.03 if name == "rolling" else 0,
                                surprise_explore=(name == "rolling"), roll_every=a.roll_every, roll_max=a.roll_max,
                                hold_speed=(name == "service_only"))
            c.set_context(ctx)
        f = run(c, seed, days, cold_snap_at=a.cold, heat_at=a.heat)
        w0 = a.cold or a.heat or 0
        goods.append(float(f.l_good[w0:].sum()))
        lines.append(f.l_good[w0:].sum(0).round(1).tolist())   # good toys per line, same window
        trips.append(int((f.h_fault & (f.h_cause == 3))[w0:].sum())); faults.append(int(f.h_fault[w0:].sum()))
    res[name] = dict(mean=float(np.mean(goods)), per_seed=goods, per_line=lines, seeds=a.seeds, over_temp_stops=trips, fault_stops=faults, secs=round(time.time() - t0))
    print(name, round(np.mean(goods)), [round(x) for x in goods], res[name]["secs"], "s", flush=True)
if a.out: json.dump(res, open(a.out, "w"), indent=1)
