"""Log the factory under a dithered speed policy and build the context table."""
import numpy as np, pandas as pd
from .config import SPEEDS, HORIZON, HORIZON_LONG, MINUTES_PER_DAY, LINES
from .sim import Factory, N_LINES, LINE, RATE, N_MACHINES

def log_run(seed, days, explore_stop=0.01, cold_snap_at=None, ambient_base=19.0, motor_model=False):
    """Run with random speeds (held 20 min) and random exploratory micro-stops. Returns (factory, rows)."""
    f = Factory(seed, days, cold_snap_at=cold_snap_at, ambient_base=ambient_base, motor_model=motor_model)
    r = np.random.default_rng(seed + 10_000)
    speeds = np.ones(N_LINES); rows = []
    for t in range(f.T):
        if t % 20 == 0:
            speeds = r.choice(SPEEDS, N_LINES)
        stops = []
        if t % 5 == 0 and t % 20 != 15 and t + HORIZON_LONG < f.T:
            X = f.features(); X[:, 1] = speeds[LINE]
            ok = (f.down == 0) & (f.line_co[LINE] == 0)
            stops = [m for m in range(N_MACHINES) if ok[m] and r.random() < explore_stop]
            X[stops, 2] = 1
            for m in range(N_MACHINES):
                rows.append((t, m, *X[m], *f.oracle_features()[m]))
        f.step(speeds, stops)
    cols = ["t", "machine"] + Factory.FEATURES + ["o_wear", "o_absdev", "o_cold"]
    df = pd.DataFrame(rows, columns=cols)
    add_targets(f, df)
    return f, df

def add_targets(f, df):
    t, m = df.t.values.astype(int), df.machine.values.astype(int)
    lost = np.zeros(len(df)); fault = np.zeros(len(df)); lost60 = np.zeros(len(df))
    down = (f.h_state == 2)
    for i, (ti, mi) in enumerate(zip(t, m)):
        w = slice(ti, ti + HORIZON); W = slice(ti, ti + HORIZON_LONG)
        lost[i] = f.h_mis[w, mi].sum() / RATE[LINE[mi]] + down[w, mi].sum() * df.speed.values[i]
        lost60[i] = f.h_mis[W, mi].sum() / RATE[LINE[mi]] + down[W, mi].sum() * df.speed.values[i]
        fault[i] = f.h_fault[w, mi].any()
    df["lost"] = lost            # nameplate-minutes of production this machine costs its line in the next 10 min
    df["fault"] = fault          # 1 if it stops on a fault in the next 10 min
    df["lost60"] = lost60        # same as lost, over the next hour (prices a micro-stop)
    df["line"] = LINE[m]; df["day"] = t // MINUTES_PER_DAY
    df["test_line"] = [LINES[l]["test_line"] for l in df.line]

def sample_context(df, n, seed=0):
    """Pick n rows, favouring unusual states (high vibration, hot or cold, misfits, micro-stops).
    Sampling on the features, never on the label, keeps E[target | features] unbiased."""
    thermal = df.kind == 2
    w = (1 + 10 * (df.vib > 1.8) + 10 * (thermal & (df.temp_dev.abs() > 5)) + 4 * (df.misfit_rate10 > 0.03)
         + 8 * (df.micro_stop == 1) + 3 * (df.speed >= 1.025) * df.kind.isin([1, 3])).astype(float)
    r = np.random.default_rng(seed)
    idx = r.choice(len(df), size=min(n, len(df)), replace=False, p=w / w.sum())
    return df.iloc[np.sort(idx)].reset_index(drop=True)
