"""Toy factory simulator. One step = one sim-minute; every PLC writes one tag read per step.

All random draws for a run are made up front from one seed, so two factories with the same
seed get the same luck whatever their controllers do. That is what makes paired comparisons
(and the ghost twin) fair.
"""
import numpy as np
from .config import LINES, MACHINES, N_MACHINES, KINDS, MINUTES_PER_DAY, MICRO_STOP_MIN, CHANGEOVER_MIN

KIND = np.array([KINDS.index(k) for _, _, _, k in MACHINES])
LINE = np.array([li for li, _, _, _ in MACHINES])
N_LINES = len(LINES)
RATE = np.array([l["rate"] for l in LINES], float)
WEAR_SCALE = np.array([LINES[li].get("wear_scale", 1.0) for li in LINE])
IS_WEAR = np.isin(KIND, [0, 1, 3])
IS_THERMAL = KIND == 2
IS_SLIP = np.isin(KIND, [1, 3])                      # belts and grippers slip in the cold
WEAR_RATE = np.array([6.5e-4, 5.5e-4, 0.0, 4.5e-4])[KIND] * WEAR_SCALE
JAM0 = np.array([5e-4, 1.8e-3, 0.0, 1.5e-3])[KIND]
CUR0 = np.array([6.0, 9.0, 3.0, 7.0])[KIND]
SETPOINT = np.where(IS_THERMAL, 70.0, 40.0)

# Motor heat (heat-wave experiment only; off unless motor_model=True or heat_at is set).
# A first-order winding-temperature model, as used by motor protection relays:
#   steady rise above the room = RISE_RATED * load^2   (copper losses grow with current squared)
#   time constant TAU_RUN while running (shaft fan cools it), TAU_STOP when stopped (no fan)
#   a thermal overload trips at TRIP_C and the motor may restart only once it has cooled to RESET_C
# Rated rise 80 K over a 40 C design ambient keeps class F insulation (155 C) inside its limit.
# Bearing grease life roughly halves for every 15 C hotter, so wear speeds up by 2^((T_bearing - 52) / 15).
RISE_RATED, TAU_RUN, TAU_STOP, TRIP_C, RESET_C = 70.0, 25.0, 60.0, 140.0, 100.0
HEAT_PEAK = 42.0      # a heat wave with the roof vents stuck: the floor reaches about 42 C

# down causes
NONE, BEARING, JAM, THERMAL, MICRO = 0, 1, 2, 3, 4
CAUSE_NAMES = ["", "bearing", "jam", "over-temp", "micro-stop"]
# misfit looks (for the page): what the defect does to the toy
LOOKS = ["fine", "wobbly", "squashed", "droopy"]


class Factory:
    def __init__(self, seed, days, cold_snap_at=None, ambient_base=19.0, heat_at=None, motor_model=None):
        self.seed, self.T = seed, int(days * MINUTES_PER_DAY)
        r = np.random.default_rng(seed)
        M, T = N_MACHINES, self.T
        self.U = r.random((T, M, 6), dtype=np.float32)
        self.N = r.standard_normal((T, M, 4), dtype=np.float32)
        # ambient: daily swing + day-to-day offset; cold snap drops it to 3 C over 15 minutes
        t = np.arange(T)
        day_off = np.repeat(r.normal(0, 3.0, days + 1), MINUTES_PER_DAY)[:T]
        self.ambient = np.clip(ambient_base + 2.5 * np.sin(2 * np.pi * t / MINUTES_PER_DAY) + day_off, 9, 25)
        if cold_snap_at is not None:
            ramp = np.clip((t - cold_snap_at) / 15, 0, 1)
            self.ambient = self.ambient * (1 - ramp) + 3.0 * ramp
        if heat_at is not None:
            # the room heats up over 60 minutes to about HEAT_PEAK and stays hot for the rest of the shift
            ramp = np.clip((t - heat_at) / 60, 0, 1)
            self.ambient = self.ambient * (1 - ramp) + (HEAT_PEAK + (self.ambient - ambient_base) * 0.5) * ramp
        self.motor_model = (heat_at is not None) if motor_model is None else motor_model
        # toy schedule: 1-3 toy types per line per day, equal blocks, changeover between them
        self.sku = np.zeros((T, N_LINES), int)
        self.changeover_starts = np.zeros((T, N_LINES), bool)
        for d in range(days):
            for li, line in enumerate(LINES):
                n = r.integers(1, min(3, len(line["toys"])) + 1)
                pick = r.choice(len(line["toys"]), n, replace=False)
                a = d * MINUTES_PER_DAY
                for j, k in enumerate(pick):
                    s = a + j * MINUTES_PER_DAY // n
                    self.sku[s:a + MINUTES_PER_DAY, li] = k
                    if j > 0 or d > 0:
                        self.changeover_starts[s, li] = True
        # state
        self.w = r.uniform(0.05, 0.6, M) * IS_WEAR          # bearing wear, 1.0 = worn out
        self.tdev = np.zeros(M)                              # temperature minus setpoint
        self.drift = np.zeros(M)
        self.down = np.zeros(M, int)
        self.cause = np.zeros(M, int)
        self.line_co = np.zeros(N_LINES, int)
        self.kcycles = np.zeros(M)
        self.since_stop = np.full(M, 300.0)
        self.t = 0
        # online feature buffers
        self.vbuf = np.zeros((M, 12)); self.cbuf = np.zeros((M, 12))
        self.vbuf[:] = 0.8 + 2.6 * self.w[:, None] ** 2; self.cbuf[:] = CUR0[:, None]
        self.tag_temp = SETPOINT.copy()
        self.Tw = self.ambient[0] + 0.8 * RISE_RATED * np.ones(M)    # motor winding temperature, C
        # history
        H = lambda dt=float: np.zeros((T, M), dt)
        self.h_toys, self.h_mis, self.h_vib, self.h_cur, self.h_temp = H(), H(), H(), H(), H()
        self.h_state = H(int)       # 0 run, 1 idle (line stopped elsewhere), 2 down
        self.h_cause = H(int)       # cause when down, fault start marked in h_fault
        self.h_fault = H(bool)
        self.h_look = H(int)
        self.h_w = H()              # hidden truth (oracle only)
        self.h_pmis = H()
        self.l_speed = np.zeros((T, N_LINES)); self.l_good = np.zeros((T, N_LINES))
        self.l_toys = np.zeros((T, N_LINES)); self.l_run = np.zeros((T, N_LINES), bool)
        self.l_co = np.zeros((T, N_LINES), bool)

    def cold(self, t=None):
        a = self.ambient[self.t if t is None else t]
        return float(np.clip((15 - a) / 11, 0, 1))

    def sku_cx(self, li, t=None):
        t = self.t if t is None else t
        return LINES[li]["toys"][self.sku[min(t, self.T - 1), li]][1]

    def step(self, speeds, stops=None):
        """Advance one minute. speeds: per line (fraction of nameplate). stops: machine ids to micro-stop now."""
        t, M = self.t, N_MACHINES
        U, N = self.U[t], self.N[t]
        speeds = np.asarray(speeds, float)
        if stops is not None:
            for m in stops:
                if self.down[m] == 0:
                    self.down[m], self.cause[m] = MICRO_STOP_MIN, MICRO
                    self.w[m] = min(self.w[m], 0.05) if IS_WEAR[m] else 0
                    self.tdev[m] = 0.0; self.drift[m] = 0.0
                    self.kcycles[m] = 0; self.since_stop[m] = 0
        for li in range(N_LINES):
            if self.changeover_starts[t, li]:
                self.line_co[li] = CHANGEOVER_MIN
        line_down = np.array([(self.down[LINE == li] > 0).any() or self.line_co[li] > 0 for li in range(N_LINES)])
        running = ~line_down[LINE]
        s = speeds[LINE]
        cold = self.cold()
        cold_s = cold * np.clip((s - 0.75) / 0.35, 0, 1)
        cx = np.array([self.sku_cx(li) for li in range(N_LINES)])[LINE]
        toys = np.where(running, RATE[LINE] * s, 0.0)
        # wear and drift advance only while running
        amb = self.ambient[t]
        grease = 1.0
        if self.motor_model:
            load = s * (1 + 0.2 * self.w)
            target = amb + np.where(running, RISE_RATED * load ** 2, 0.0)
            self.Tw = self.Tw + (target - self.Tw) / np.where(running, TAU_RUN, TAU_STOP)
            t_bear = amb + 0.45 * (self.Tw - amb)
            grease = np.clip(2.0 ** ((t_bear - 52.0) / 15.0), 0.5, 8.0)
        self.w = np.where(running & IS_WEAR, self.w + WEAR_RATE * grease * s ** 2 * (1 + 0.3 * N[:, 3]).clip(0.2), self.w)
        start = IS_THERMAL & running & (self.drift == 0) & (U[:, 2] < 0.002)
        self.drift = np.where(start, np.where(U[:, 3] < 0.5, -1, 1) * (0.015 + 0.04 * (U[:, 3] * 2 % 1)), self.drift)
        self.tdev = np.where(IS_THERMAL & running, self.tdev + self.drift + 0.15 * N[:, 2], self.tdev)
        if self.motor_model:   # booths shed heat to the room; a hot room pushes paint and glue above setpoint
            self.tdev = np.where(IS_THERMAL & running, self.tdev + 0.03 * max(0.0, amb - 30) * (0.6 + 0.4 * s), self.tdev)
        self.tdev = np.where(IS_THERMAL & (self.drift == 0), self.tdev * 0.9, self.tdev)
        # misfit probability by cause
        p_speed = 0.004 * cx + 0.035 * np.maximum(0, s - 0.95) ** 2 / 0.0225
        p_bear = 0.02 * np.maximum(0, self.w - 0.6) * IS_WEAR
        p_heat = (0.0009 * np.maximum(0, np.abs(self.tdev) - 2) ** 2 * (0.6 + 0.4 * s) + 0.03 * cold_s) * IS_THERMAL
        p = np.clip(p_speed + p_bear + p_heat, 0, 0.5)
        mis = np.where(running, np.minimum(np.floor(toys * p + U[:, 4]), toys), 0)
        look = np.argmax(np.stack([np.zeros(M) + 1e-9, p_bear, p_speed - 0.004 * cx, p_heat]), 0)
        # faults
        h_b = np.where(IS_WEAR, 0.01 * np.exp(9.5 * (self.w - 1)), 0)
        h_j = JAM0 * np.exp(7 * (s - 1)) * (1 + 25 * cold_s * IS_SLIP)
        f_b = running & (U[:, 0] < h_b)
        f_j = running & ~f_b & (U[:, 1] < h_j)
        f_t = running & IS_THERMAL & (np.abs(self.tdev) > 14)
        f_m = np.zeros(M, bool)
        if self.motor_model:   # thermal overload trip
            f_m = running & IS_WEAR & ~f_b & ~f_j & (self.Tw > TRIP_C)
            f_t = f_t | f_m
        fault = f_b | f_j | f_t
        dur = np.where(f_b, 20 + 25 * U[:, 5], np.where(f_t, 15 + 20 * U[:, 5], 3 + 5 * U[:, 5])).astype(int)
        if self.motor_model:   # restart only after cooling (no fan) from the trip point to RESET_C
            cool = np.ceil(TAU_STOP * np.log((self.Tw - amb) / max(RESET_C - amb, 1.0))).clip(5, 90)
            dur = np.where(f_m, cool, dur).astype(int)
        self.down = np.where(fault, dur, self.down)
        self.cause = np.where(f_b, BEARING, np.where(f_t, THERMAL, np.where(f_j, JAM, self.cause)))
        self.w = np.where(f_b, 0.05, self.w)
        self.kcycles = np.where(f_b, 0, self.kcycles + toys / 1000)
        self.tdev = np.where(f_t & ~f_m, 0, self.tdev); self.drift = np.where(f_t & ~f_m, 0, self.drift)
        # sensors
        vib = np.where(IS_WEAR, 0.8 + 2.6 * self.w ** 2, 0.5) + 0.15 * N[:, 0] + 0.05 * cold * IS_SLIP
        cur = CUR0 * (0.55 + 0.45 * s) * (1 + 0.3 * self.w) + 0.1 * N[:, 1]
        temp = np.where(IS_THERMAL, SETPOINT + self.tdev, SETPOINT + 15 * self.w + 3 * s + 0.4 * N[:, 2] - 0.2 * (19 - self.ambient[t]))
        if self.motor_model:   # motors report winding temperature (built-in sensor)
            temp = np.where(IS_WEAR, self.Tw + 0.5 * N[:, 2], temp)
        was_down = self.down > 0
        state = np.where(was_down & ~fault, 2, np.where(running, 0, 1))
        state = np.where(fault, 2, state)
        rec = running.copy()
        self.vbuf[rec] = np.roll(self.vbuf[rec], -1, 1); self.vbuf[rec, -1] = vib[rec]
        self.cbuf[rec] = np.roll(self.cbuf[rec], -1, 1); self.cbuf[rec, -1] = cur[rec]
        self.tag_temp = np.where(rec, temp, self.tag_temp)
        # history
        self.h_toys[t], self.h_mis[t] = toys, mis
        self.h_vib[t] = np.where(rec, vib, 0.1); self.h_cur[t] = np.where(rec, cur, 0.3); self.h_temp[t] = temp
        self.h_state[t], self.h_cause[t], self.h_fault[t], self.h_look[t] = state, np.where(state == 2, self.cause, 0), fault, np.where(mis > 0, look, 0)
        self.h_w[t], self.h_pmis[t] = self.w, p
        for li in range(N_LINES):
            sel = LINE == li
            self.l_speed[t, li] = speeds[li]
            self.l_toys[t, li] = toys[sel].max() if running[sel].any() else 0
            self.l_good[t, li] = max(0.0, self.l_toys[t, li] - mis[sel].sum())
            self.l_run[t, li] = running[sel].all()
            self.l_co[t, li] = self.line_co[li] > 0
        # countdowns
        self.since_stop = np.where(state == 2, 0, self.since_stop + 1).clip(0, 600)
        self.down = np.where(was_down & ~fault, self.down - 1, self.down).clip(0)
        self.cause = np.where(self.down == 0, NONE, self.cause)
        self.line_co = (self.line_co - 1).clip(0)
        self.t += 1

    # ---------- features the controller sees (tags only, no hidden state) ----------
    FEATURES = ["kind", "speed", "micro_stop", "vib", "vib_slope10", "cur_mean5", "temp_dev",
                "misfit_rate10", "min_since_stop", "kcycles_since_maint", "ambient", "toy_cx"]

    def features(self):
        """One row per machine describing the state right now (before choosing speed)."""
        t = self.t
        a = max(0, t - 10)
        toys10 = self.h_toys[a:t].sum(0); mis10 = self.h_mis[a:t].sum(0)
        cx = np.array([self.sku_cx(li) for li in range(N_LINES)])[LINE]
        return np.column_stack([
            KIND, np.zeros(N_MACHINES), np.zeros(N_MACHINES),
            self.vbuf[:, -1], (self.vbuf[:, -3:].mean(1) - self.vbuf[:, :3].mean(1)) / 9,
            self.cbuf[:, -5:].mean(1), self.tag_temp - SETPOINT,
            np.where(toys10 > 0, mis10 / np.maximum(toys10, 1), 0), self.since_stop, self.kcycles,
            np.full(N_MACHINES, self.ambient[min(t, self.T - 1)]), cx])

    def oracle_features(self):
        """Hidden truth, for the upper-bound controller only."""
        return np.column_stack([self.w, np.abs(self.tdev), np.full(N_MACHINES, self.cold())])
