# 3-minute video script (draft)

About 420 spoken words. Screen = the floor page unless noted. Numbers are from `results/closed_loop.md`; check them again before recording.

## 0:00–0:20 · Hook
**Screen:** floor page at 09:55, "Jump to cold snap", 1×. The dock opens and snow starts.
**Voice:** "Ten a.m. at Tinsel Ridge Toyworks. The loading dock opens, the air drops to three degrees, and the belts start to ice. No sensor in this factory measures the temperature. The only way to find out is to run the belts and see what jams."

## 0:20–0:50 · The loop
**Screen:** `toyworks/controller.py` (`act` and `_rows`), then the "What TabPFN does in the loop" diagram from the README.
**Voice:** "Every two minutes, the controller builds 108 rows: eighteen machines, each at five belt speeds plus 'service it now'. One TabPFN predict call, about four tenths of a second on an ordinary four-core CPU, returns lost output and fault risk for each. The controller picks the speed with the most expected good toys. Ten and sixty minutes later, what actually happened is written back into TabPFN's context. Nothing is retrained."

## 0:50–1:50 · Watch it learn
**Screen:** the 1-minute tour from 09:45. Pause around 11:30 on the "What TabPFN expects" panel for one line.
**Voice:** "The red line is what the adaptive controller expects at each speed. The blue dashed line is its frozen twin: same factory, same luck, same model, but no new rows. After the snap, the adaptive curve bends down at high speed. It has seen the jams, so it slows the belts. The frozen twin still believes 110% is the best choice. It keeps running fast and keeps jamming. The counter shows the gap growing through the afternoon."

## 1:50–2:30 · Results, honestly
**Screen:** Results tab, both bar charts.
**Voice:** "Over five seeds, a frozen TabPFN is worse than doing nothing. Adding live rows recovers fourteen percent and brings it level with fixed speed. Is TabPFN doing the work? With the same controller and the same rows, LightGBM makes about six thousand fewer good toys, on every seed. TabPFN also handles Aurora Sleds, a line it never saw. The bar is an experienced employee with years on the floor, and they still lead in our example. On its first day on the job, TabPFN made within three percent as many good toys as the tenured expert, with no thermometer and no one telling it what to watch. That's a very good first day."

## 2:30–3:00 · Close
**Screen:** README "Run it" block, then the repo URL.
**Voice:** "Everything runs on the open TabPFN 3.5 weights, on a CPU, with one command per experiment. Every number here repeats exactly single-threaded. The context table is the factory's memory, and on a cold morning it's the thermometer the factory never had."

## Recording notes
- Record the page at 1440 × 900, 1× zoom. Use the tour, or scrub to the exact minutes above.
- Lock experiments by 30 Dec and record by 3 Jan. Entries close 7 Jan, 23:59 CET.
- On screen, the 0.4 s timing should be labelled "4-core CPU", not "laptop".
