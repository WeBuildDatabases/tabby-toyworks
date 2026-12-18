# Tabby Toyworks

TabPFN runs a simulated toy factory. Five assembly lines, 18 machines and one PLC per machine write tag reads every sim-minute. Every 2 sim-minutes, **one TabPFN predict call** scores 108 options: 18 machines × (5 belt speeds + "micro-stop now"). The controller then sets each line's speed and decides which machine, if any, to service. When a Cold Snap ices the belts, the controller adapts by adding new rows to TabPFN's context. Nothing is retrained.

Built for the Prior Labs "Give Tabby Limbs" challenge. **[Watch the floor page](https://webuilddatabases.github.io/tabby-toyworks/)**. It runs on the open TabPFN 3.5 weights on a laptop CPU and uses no API credits.

![floor page](docs/floor.png)

## The factory

| Line | Machines (one PLC each) | Toys (1-3 a day) |
|---|---|---|
| Nutcracker Row | Lathe, Paint booth, Drying tunnel, Palletizer | Red Guard, Blue Drummer, Gold Captain |
| Jingle Junction | Bell press, Axle press, Palletizer | Bell pull-duck, Bell pony |
| Snowdrift Plush | Fabric cutter, Stuffer, Seam sewer, Eye-glue station, Palletizer | Teddy, Snow Owl, Polar Cub |
| Gingerbread Blocks | Block molder, Palletizer | 24-block set, 48-block set |
| Aurora Sleds (**held out**: never in the training context) | Router, Runner bender, Lacquer booth, Palletizer | Mini sled, Racer sled |

Each PLC reports:

- state and stop cause
- speed
- good count and Misfit count
- motor current, vibration and temperature

The simulator has four failure modes:

- **Bearing wear.** Vibration and current creep up, then the motor faults.
- **Heat drift.** Glue or lacquer runs hot, Misfits rise, then the machine stops on over-temperature.
- **Speed jams.** The faster the belt runs, the more often it jams.
- **Cold.** Icy belts jam at high speed. The PLCs have no dock thermometer, so the cold leaves no trace in the tags until a jam happens.

OEE is computed per line as Availability × Performance × Quality (`toyworks/oee.py`).

## What TabPFN does

`toyworks/models.py` and `toyworks/controller.py` work like this:

1. **Context.** The simulator logs 20 days with dithered speeds and occasional exploratory micro-stops. Speed dither keeps "what if I ran faster" learnable. 3,000 machine-rows are sampled from the 4 training lines. Sampling picks unusual states, never by label, so predictions stay unbiased.
2. **Outputs.** There are 3 targets per row: production lost in the next 10 minutes, fault in the next 10 minutes, and production lost in the next hour. They are pooled into one table with an output-id column, which is the trick from the [control-loop notebook](https://docs.priorlabs.ai/cookbook/tabpfn_in_the_control_loop) and duckpfn.
3. **Decision.** Every 2 sim-minutes the controller builds 108 rows, makes one `predict` call, and picks the speed with the most expected good toys for each line. It micro-stops a machine when servicing it now is predicted to lose less over the next hour than running on.
4. **Memory.** Live rows join the context as soon as their outcome is known. The 10-minute outputs join after 10 minutes and the 1-hour output after an hour. New rows push out the oldest. The context table is the factory's memory.

TabPFN settings: `tabpfn==10.2.0`, TabPFN 3.5 Fast checkpoint, `n_estimators=1` and `fit_mode="fit_with_cache"`. Each predict call takes about 0.4 s on a 4-core CPU.

## Results (Cold Snap: 5 seeds; normal day: 2 seeds)

| | Fixed speed | Threshold rule | TabPFN frozen | TabPFN learning |
|---|---|---|---|---|
| Normal day, good toys | 74.3k | **76.3k** | 74.8k | n/a |
| After the Cold Snap | 42.9k | **44.1k** | 37.7k | 42.8k |

- After the Cold Snap, the learning controller makes about **14% more good toys than its frozen ghost twin** on average, and beats it on all five seeds (by 157 to 8,476 toys). It runs the same factory with the same random luck and learns only from new rows.
- Learning gets TabPFN back to about fixed-speed output after the cold. A threshold rule with alarm limits tuned by hand to this simulator is still better in both conditions.

Full numbers are in [results/closed_loop.md](results/closed_loop.md).

## Run it

```bash
pip install -r requirements.txt
python scripts/download_weights.py                      # open weights, no token needed
python -m scripts.eval_closed_loop --days 1 --seeds 100 101 --controllers fixed threshold model
OMP_NUM_THREADS=1 python -m scripts.eval_closed_loop --days 1 --cold 240 --seeds 100 101 102 103 104 --controllers fixed threshold model rolling_noexplore --roll_every 40 --roll_max 3000
python -m scripts.export_trace --seed 100               # writes docs/trace.json (live + ghost twin)
cd docs && python -m http.server 8000                   # open http://localhost:8000
```

On CPU, a 1-day closed-loop run takes about 4 minutes for a frozen controller and about 10 minutes with the rolling context. A GPU is much faster. To develop without the weights, pass `--backend lgbm`, which swaps in LightGBM as a stand-in plant model.

## Floor page

`docs/index.html` replays a recorded run from `docs/trace.json`. It runs no inference in the browser.

- **Factory floor**: pick one line for a close view (machines, stop-risk forecast, toys, Misfit bin, packing arm) or switch to all five lines with PLC cards and OEE bars. A table lists each machine's sensor readings and TabPFN's stop-risk forecast.
- The page opens with a **1-minute tour**: the whole shift in about a minute, fast through the quiet morning and slow around the Cold Snap. Or play at 1×, 4× or 16× (1, 4 or 16 shift minutes per second), scrub the shift, or jump to 5 minutes before the Cold Snap. "Show baseline" toggles the frozen twin's toys.
- Each Misfit shows its cause: wobbly for bearings, squashed for jams, droopy for heat or cold. Each moving toy stands for several real toys; counts are exact.
- **How it works** explains the control loop. **Results** quotes the published benchmark from `results/closed_loop.md`.

## Layout

```
toyworks/config.py      lines, machines, speeds, horizons
toyworks/sim.py         the factory simulator and PLC tag features
toyworks/data.py        logging policy, targets, context sampling
toyworks/models.py      pooled TabPFN (or LightGBM) plant model
toyworks/controller.py  fixed, threshold and TabPFN model-predictive controllers
toyworks/oee.py         OEE per line
scripts/                weights download, closed-loop evaluation, trace export
docs/                   floor page (served by GitHub Pages)
```
