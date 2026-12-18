"""OEE from the PLC history. Ideal rate = top candidate speed (1.1 x nameplate), so Performance <= 1."""
import numpy as np, pandas as pd
from .config import LINES, SPEEDS

def oee_table(f, t0=0, t1=None):
    t1 = t1 or f.t
    rows = []
    for li, line in enumerate(LINES):
        run = f.l_run[t0:t1, li].sum(); planned = t1 - t0
        toys = f.l_toys[t0:t1, li].sum(); good = f.l_good[t0:t1, li].sum()
        ideal = line["rate"] * max(SPEEDS)
        A = run / planned; P = toys / (ideal * run) if run else 0; Q = good / toys if toys else 0
        rows.append(dict(line=line["name"], availability=A, performance=P, quality=Q, oee=A * P * Q,
                         gross=toys, good=good, misfits=toys - good))
    return pd.DataFrame(rows)
