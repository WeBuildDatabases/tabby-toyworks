"""Plant models. Every backend predicts 2 outputs (lost, fault) from ONE pooled table:
each machine-option row is repeated once per output with an output-id column, so one
predict call answers everything (the duckpfn / control-loop notebook trick)."""
import os, time, numpy as np
os.environ.setdefault("TABPFN_ALLOW_CPU_LARGE_DATASET", "1")
from .sim import Factory

FEATS = Factory.FEATURES
# The PLCs have no dock thermometer: the model never sees ambient temperature.
HIDDEN = {"ambient"}
ORACLE = ["o_wear", "o_absdev", "o_cold"]
OUTPUTS = ["lost", "fault", "lost60"]

class Pooled:
    def __init__(self, backend="tabpfn", oracle=False, checkpoint=None, device=None):
        self.backend, self.oracle, self.checkpoint, self.device = backend, oracle, checkpoint, device
        full = FEATS + (ORACLE if oracle else [])
        self.cols = [c for c in full if c not in HIDDEN]
        self.idx = [full.index(c) for c in self.cols]; self.full_width = len(full)
        self.call_seconds = []

    def _table(self, X):
        k = len(OUTPUTS)
        rows = np.repeat(X, k, axis=0)
        ids = np.tile(np.arange(k), len(X))[:, None]
        return np.hstack([rows, ids]).astype(np.float32)

    def _new(self):
        if self.backend == "tabpfn":
            from tabpfn import TabPFNRegressor
            from tabpfn.constants import ModelVersion
            import torch
            dev = self.device or ("cuda" if torch.cuda.is_available() else "cpu")
            return TabPFNRegressor.create_default_for_version(
                ModelVersion.V3_5_FAST, model_path=self.checkpoint, device=dev,
                n_estimators=1, fit_mode="fit_with_cache", random_state=0,
                categorical_features_indices=[0, len(self.cols)])
        import lightgbm as lgb
        return lgb.LGBMRegressor(n_estimators=300, learning_rate=0.05, num_leaves=31,
                                 min_child_samples=20, verbose=-1)

    def fit(self, df):
        """Rows may miss an output (NaN), e.g. a live row whose hour has not passed yet:
        the pooled table simply leaves that (row, output) pair out."""
        X = df[self.cols].values; Y = df[OUTPUTS].values.astype(float)
        if not hasattr(self, "mean"):
            self.mean, self.std = np.nanmean(Y, 0), np.nanstd(Y, 0) + 1e-6
        T = self._table(X); y = ((Y - self.mean) / self.std).reshape(-1)
        keep = ~np.isnan(y)
        self.model = self._new()
        self.model.fit(T[keep], y[keep])
        self.n_context = len(df); self.n_table = int(keep.sum())
        return self

    def predict(self, X):
        """X: (n, len(cols)) -> (n, 3): lost next 10 min, fault probability next 10 min, lost next hour."""
        t0 = time.perf_counter()
        X = np.atleast_2d(X)
        if X.shape[1] == self.full_width: X = X[:, self.idx]
        out = self.model.predict(self._table(X))
        self.call_seconds.append(time.perf_counter() - t0)
        out = out.reshape(-1, len(OUTPUTS)) * self.std + self.mean
        out[:, 1] = out[:, 1].clip(0, 1); out[:, [0, 2]] = out[:, [0, 2]].clip(0)
        return out
