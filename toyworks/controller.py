"""Controllers. All see only PLC tags (the oracle also sees hidden machine state)."""
import numpy as np, pandas as pd
from .config import SPEEDS, HORIZON, HORIZON_LONG, MICRO_STOP_MIN
from .sim import LINE, N_LINES, N_MACHINES, IS_THERMAL, Factory
from .models import FEATS, ORACLE

class Fixed:
    name = "fixed nameplate speed"
    def act(self, f):
        return np.ones(N_LINES), []

class Threshold:
    """What a plant does today: alarm limits on vibration and temperature, slow down on scrap."""
    name = "threshold rule"
    def __init__(self, vib=2.2, tdev=8.0, scrap=0.05):
        self.vib, self.tdev, self.scrap = vib, tdev, scrap
    def act(self, f):
        X = f.features()
        speeds = np.ones(N_LINES)
        for li in range(N_LINES):
            if (X[LINE == li, 7] > self.scrap).any():
                speeds[li] = 0.875
        # motor winding temperature alarms (heat-wave experiment): 20 C and 10 C below the 140 C trip.
        # Without the motor model, motor tags read about 40-55 C and these never fire.
        for li in range(N_LINES):
            hot = X[(LINE == li) & ~IS_THERMAL, 6] + 40.0
            if (hot > 130).any(): speeds[li] = min(speeds[li], 0.8)
            elif (hot > 120).any(): speeds[li] = min(speeds[li], 0.875)
        alarm = (X[:, 3] > self.vib) | (IS_THERMAL & (np.abs(X[:, 6]) > self.tdev))
        ok = (f.down == 0) & (X[:, 8] > 30)
        stops = []
        for li in range(N_LINES):
            c = np.where(alarm & ok & (LINE == li))[0]
            if len(c): stops.append(int(c[0]))
        return speeds, stops


class FixedService(Threshold):
    """Fixed speed plus the rule's service stops: splits servicing from speed choice."""
    name = "fixed speed + rule's service stops"
    def act(self, f):
        _, stops = super().act(f)
        return np.ones(N_LINES), stops

class ModelPredictive:
    """Each decision: 18 machines x (5 speeds + micro-stop) = 108 rows, ONE predict call.
    Per line pick the speed with the most expected good output; micro-stop a machine when
    stopping now is predicted to lose less than running on."""
    def __init__(self, model, name, every=2, rolling=False, roll_every=30, roll_max=1200,
                 explore=0.0, margin=0.5, hysteresis=0.3, surprise_explore=True, seed=0, hold_speed=False):
        self.model, self.name, self.every = model, name, every
        self.rolling, self.roll_every, self.roll_max, self.explore, self.margin = rolling, roll_every, roll_max, explore, margin
        self.hysteresis = hysteresis; self.surprise_explore = surprise_explore
        self.hold_speed = hold_speed   # diagnostic: belt held at 100%, TabPFN only decides service stops
        self.base = None; self.pending = []; self.buffer = []
        self.speeds = np.ones(N_LINES); self.r = np.random.default_rng(seed); self.last_pred = None
        self.calls = 0
        self.surprise = []          # |predicted - actual| lost, for matured live rows
        self.base_err = None; self.exploring_until = -1

    def set_context(self, ctx):
        self.base = ctx.copy(); self.model.fit(ctx)
        # what a machine's tags look like just after maintenance (recently serviced rows, per kind)
        fresh = ctx[(ctx.kcycles_since_maint < 3) & (ctx.micro_stop == 0)]
        self.fresh = fresh.groupby("kind")[["vib", "vib_slope10", "cur_mean5", "temp_dev", "misfit_rate10"]].median()

    def _rows(self, f):
        X = f.features()
        if self.model.oracle:
            X = np.hstack([X, f.oracle_features()])
        B = np.repeat(X, len(SPEEDS) + 1, axis=0)
        sp = np.tile(SPEEDS + [np.nan], N_MACHINES)
        cur = np.repeat(self.speeds[LINE], len(SPEEDS) + 1)
        micro = np.isnan(sp)
        B[:, 1] = np.where(micro, cur, sp); B[:, 2] = 0
        # micro-stop option = the same machine after a service: fresh tags, counters reset.
        # Its price = 4 stopped minutes + what the serviced machine is predicted to lose.
        fr = self.fresh.reindex(B[micro, 0].astype(int)).values
        B[np.ix_(micro, [3, 4, 5, 6, 7])] = fr
        B[micro, 8] = 60; B[micro, 9] = 0
        if self.model.oracle:
            B[micro, -3] = 0.05; B[micro, -2] = 0
        return X, B

    def act(self, f):
        if self.rolling:
            self._roll(f)
        if f.t % self.every:
            return self.speeds, []
        X, B = self._rows(f)
        P = self.model.predict(B); self.calls += 1
        k = len(SPEEDS) + 1
        lost = P[:, 0].reshape(N_MACHINES, k); risk = P[:, 1].reshape(N_MACHINES, k); lost60 = P[:, 2].reshape(N_MACHINES, k)
        speeds = np.empty(N_LINES); stops = []
        for li in range(N_LINES):
            sel = LINE == li
            value = HORIZON * np.array(SPEEDS) - lost[sel, :-1].sum(0)
            # move at most one speed step per decision, and only for a clear predicted gain
            cur = int(np.argmin(np.abs(np.array(SPEEDS) - self.speeds[li])))
            j = int(np.argmax(value))
            j = cur if value[j] - value[cur] < self.hysteresis else cur + int(np.sign(j - cur))
            eps = 0.5 if (self.surprise_explore and f.t < self.exploring_until) else self.explore
            if eps and self.r.random() < eps:
                j = int(self.r.integers(len(SPEEDS)))      # try a random speed so live rows teach the model
            if self.hold_speed: j = int(np.argmin(np.abs(np.array(SPEEDS) - 1.0)))   # nearest option to 100% for the service forecast
            speeds[li] = 1.0 if self.hold_speed else SPEEDS[j]
            gain = lost60[sel, j] - (lost60[sel, -1] + MICRO_STOP_MIN * SPEEDS[j])
            ok = (f.down[sel] == 0) & (X[sel, 8] > 30)
            gain = np.where(ok, gain, -np.inf)
            if gain.max() > self.margin and f.line_co[li] == 0:
                stops.append(int(np.where(sel)[0][np.argmax(gain)]))
        self.speeds = speeds
        self.last_pred = dict(lost=lost, risk=risk, lost60=lost60, speeds=speeds.copy(), stops=list(stops))
        if self.rolling:
            Xr = X.copy(); Xr[:, 1] = speeds[LINE]; Xr[stops, 2] = 1
            chosen = np.array([lost[m, SPEEDS.index(speeds[LINE[m]])] for m in range(N_MACHINES)])
            self.pending.append((f.t, Xr, speeds[LINE].copy(), False, chosen))
        return speeds, stops

    def _surprise(self, f, err):
        """When predictions go wrong (the world changed), explore speeds for 45 minutes so the
        new rows cover every option."""
        self.surprise.append(err)
        if len(self.surprise) == 60:
            self.base_err = float(np.mean(self.surprise))
        if self.base_err and len(self.surprise) > 60:
            recent = float(np.mean(self.surprise[-10:]))
            if recent > 2.0 * self.base_err and f.t >= self.exploring_until + 60:
                self.exploring_until = f.t + 45

    def _roll(self, f):
        """Live rows join the context as soon as an outcome is known: the 10-minute outputs
        after 10 minutes, the one-hour output after an hour. No retraining, just a longer table."""
        from .data import RATE
        cols = FEATS + (ORACLE if self.model.oracle else [])
        keep = []
        for p in self.pending:
            t, Xr, sp, have10, pred = p
            if not have10 and t + HORIZON <= f.t:
                w = slice(t, t + HORIZON)
                Xr = Xr.copy(); Xr[:, 1] = f.l_speed[w][:, LINE].mean(0)   # the speed it actually ran at
                d = pd.DataFrame(Xr, columns=cols)
                d["lost"] = f.h_mis[w].sum(0) / RATE[LINE] + (f.h_state[w] == 2).sum(0) * sp
                d["fault"] = f.h_fault[w].any(0).astype(float); d["lost60"] = np.nan
                self.buffer.append(d); p = (t, Xr, sp, True, pred)
                self._surprise(f, float(np.mean(np.abs(d["lost"].values - pred))))
            if t + HORIZON_LONG <= f.t:
                W = slice(t, t + HORIZON_LONG)
                Xr = Xr.copy(); Xr[:, 1] = f.l_speed[W][:, LINE].mean(0)
                d = pd.DataFrame(Xr, columns=cols); d["lost"] = np.nan; d["fault"] = np.nan
                d["lost60"] = f.h_mis[W].sum(0) / RATE[LINE] + (f.h_state[W] == 2).sum(0) * sp
                self.buffer.append(d)
            else:
                keep.append(p)
        self.pending = keep
        if self.buffer and f.t % self.roll_every == 0:
            buf = pd.concat(self.buffer, ignore_index=True).tail(self.roll_max)
            self.buffer = [buf]
            # fixed-size memory: newest live rows push out the oldest base rows
            keep = self.base.sample(max(0, len(self.base) - len(buf)), random_state=0)
            self.model.fit(pd.concat([keep, buf], ignore_index=True))

def run(controller, seed, days, cold_snap_at=None, heat_at=None):
    f = Factory(seed, days, cold_snap_at=cold_snap_at, heat_at=heat_at)
    for _ in range(f.T):
        speeds, stops = controller.act(f)
        f.step(speeds, stops)
    return f
