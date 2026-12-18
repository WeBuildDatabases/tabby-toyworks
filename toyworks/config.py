"""Factory layout: 5 lines, 18 machines, one PLC per machine."""

# kind decides which failure modes a machine has:
#   spindle    bearing wear (vibration, current), rare jams
#   press      bearing wear and speed jams
#   thermal    heat drift (glue, paint, lacquer temperature) -> misfits, over-temp stop
#   palletizer bearing wear and speed jams (the robot arm), counts toys by type
KINDS = ["spindle", "press", "thermal", "palletizer"]

LINES = [
    {"name": "Nutcracker Row", "rate": 12, "test_line": False,
     "toys": [("Red Guard", 1.0), ("Blue Drummer", 1.1), ("Gold Captain", 1.25)],
     "machines": [("Lathe", "spindle"), ("Paint booth", "thermal"), ("Drying tunnel", "thermal"), ("Palletizer", "palletizer")]},
    {"name": "Jingle Junction", "rate": 20, "test_line": False,
     "toys": [("Bell pull-duck", 1.0), ("Bell pony", 1.15)],
     "machines": [("Bell press", "press"), ("Axle press", "press"), ("Palletizer", "palletizer")]},
    {"name": "Snowdrift Plush", "rate": 15, "test_line": False,
     "toys": [("Teddy", 1.0), ("Snow Owl", 1.15), ("Polar Cub", 1.3)],
     "machines": [("Fabric cutter", "spindle"), ("Stuffer", "press"), ("Seam sewer", "spindle"), ("Eye-glue station", "thermal"), ("Palletizer", "palletizer")]},
    {"name": "Gingerbread Blocks", "rate": 30, "test_line": False,
     "toys": [("24-block set", 0.9), ("48-block set", 1.05)],
     "machines": [("Block molder", "press"), ("Palletizer", "palletizer")]},
    # Held out: never in the training context. Stronger wear and different rate.
    {"name": "Aurora Sleds", "rate": 8, "test_line": True, "wear_scale": 1.35,
     "toys": [("Mini sled", 1.0), ("Racer sled", 1.2)],
     "machines": [("Router", "spindle"), ("Runner bender", "press"), ("Lacquer booth", "thermal"), ("Palletizer", "palletizer")]},
]

SPEEDS = [0.8, 0.875, 0.95, 1.025, 1.1]   # candidate line speeds, fraction of nameplate
MINUTES_PER_DAY = 960                      # two 8-hour shifts
HORIZON = 10                               # speed decision window, sim-minutes
HORIZON_LONG = 60                          # micro-stop decision window: is stopping now worth it over the next hour?
MICRO_STOP_MIN = 4                         # a planned micro-stop takes 4 minutes
CHANGEOVER_MIN = 10

MACHINES = [(li, line["name"], mname, kind) for li, line in enumerate(LINES) for mname, kind in line["machines"]]
N_MACHINES = len(MACHINES)                 # 18
