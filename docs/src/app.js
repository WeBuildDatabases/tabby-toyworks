// Tinsel Ridge Toyworks: heat-wave replay. Reads heat.json (scripts/export_heat_trace.py).
// Every number shown comes from heat.json or from RESULTS (results/runs/heat_*.json, injected at build).
const RESULTS = @@RESULTS@@;
const SPEEDS = [0.8, 0.875, 0.95, 1.025, 1.1];
const FACT = ['frozen', 'adaptive', 'fixed', 'rule'];
const NAME = {frozen: 'TabPFN', adaptive: 'TabPFN + new examples', fixed: 'Fixed speed', rule: 'Expert’s rule'};
const W = 1200, H = 560, CW = 420, VIS_MAX = 3, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = id => document.getElementById(id), fmt = n => Math.round(n).toLocaleString('en-US');
const pc = s => +(s * 100).toFixed(1) + '%', hhmm = m => String(6 + Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0');
let D, M, N;

// ---------- reading the recording ----------
const isMotor = m => M.machines[m].kind !== 'thermal';
const lineMachines = li => M.machines.map((x, i) => i).filter(i => M.machines[i].line === li);
const limitOf = m => isMotor(m) ? D.meta.trip_c : 84;
function downFor(k, m, t) { const s = D.run[k].state; let n = 0; while (t + n < N && s[t + n][m] === 2) n++; return n }
function causeText(k, m, t) {
  const c = D.run[k].cause[t][m];
  return c === 3 ? (isMotor(m) ? 'Overheated' : 'Too hot') : c === 2 ? 'Jammed' : c === 1 ? 'Bearing broke' : c === 4 ? 'Service stop' : 'Stopped';
}
function events(k, li) {
  const f = D.run[k].fault, out = [];
  for (let t = 0; t < N; t++) for (const m of lineMachines(li)) if (f[t][m]) out.push({k, t, m, li, cause: D.run[k].cause[t][m]});
  return out;
}
function decisionBefore(t) { const e = D.meta.decide_every; return Math.floor(t / e) }
function riskAt(k, m, t) {   // TabPFN's stop chance for machine m at the speed its line ran, at the last decision at or before t
  if (!D.pred[k]) return null;
  const d = decisionBefore(t), s = D.run[k].speed[d * D.meta.decide_every][M.machines[m].line], j = SPEEDS.indexOf(s);
  return j < 0 ? null : D.pred[k].risk[d][m][j];
}
function goodAfter(k, t1) { let g = 0; for (let t = D.meta.heat_at; t <= t1; t++) g += D.run[k].good[t].reduce((a, b) => a + b, 0); return g }
function stopsAfter(k, t1, motorOnly) { let n = 0; for (let t = D.meta.heat_at; t <= t1; t++) D.run[k].fault[t].forEach((f, m) => { if (f && (!motorOnly || (D.run[k].cause[t][m] === 3))) n++ }); return n }

// ---------- one line, drawn big ----------
class Stage {
  constructor(canvas, card) { this.c = canvas.getContext('2d'); this.card = card; this.k = 'frozen'; this.li = 0; this.minute = 0; this.toys = []; this.carry = 0 }
  set(k, li, minute) { if (k !== this.k || li !== this.li) { this.toys = []; this.carry = 0 } this.k = k; this.li = li; this.minute = minute; this.prefill() }
  prefill() { this.toys = []; this.carry = 0; const m = this.minute; for (let x = Math.max(0, m - 12); x < m; x += 0.25) this.animate(0.25, Math.floor(x)) }
  animate(dt, tt) {   // visual only: belt and toys
    const t = tt ?? Math.min(N - 1, Math.floor(this.minute)), r = D.run[this.k], run = r.run[t][this.li], v = run ? 95 * r.speed[t][this.li] : 0;
    if (run) { this.carry += r.toys[t][this.li] / 10 * dt; while (this.carry >= 1) { this.carry--; this.toys.push({x: 200 + Math.random() * 8, sku: M.sku[t][this.li]}) } }
    this.toys.forEach(p => p.x += v * dt); this.toys = this.toys.filter(p => p.x < 1130);
  }
  draw() {
    const cv = this.c.canvas, compact = cv.clientWidth > 0 && cv.clientWidth < 640;
    if (this.race) { this.compact = null; return this.drawRace(compact) }
    const ch = 96 + lineMachines(this.li).length * 86 + 90;
    if (compact !== this.compact || (compact && cv.height !== ch * 2)) { this.compact = compact; cv.width = compact ? CW * 2 : 2400; cv.height = compact ? ch * 2 : 1120; cv.style.aspectRatio = compact ? `${CW}/${ch}` : '1200/560' }
    if (compact) return this.drawCompact();
    const c = this.c, t = Math.min(N - 1, Math.floor(this.minute)), r = D.run[this.k], L = M.lines[this.li], ms = lineMachines(this.li);
    c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, W, H);
    const amb = D.ambient[t], hot = Math.max(0, Math.min(1, (amb - 25) / 17));
    c.fillStyle = '#f3eddf'; c.fillRect(0, 0, W, H);
    if (hot > 0) { c.fillStyle = `rgba(232,150,90,${0.16 * hot})`; c.fillRect(0, 0, W, H) }
    // title row
    c.fillStyle = '#153d34'; c.font = '700 30px Caslon, Georgia'; c.textAlign = 'left'; c.fillText(L.name, 28, 48);
    c.font = '600 16px "Segoe UI", Arial'; c.fillStyle = this.k === 'frozen' ? '#a23129' : '#356899';
    const tag = NAME[this.k] + ' factory'; c.fillText(tag, 30, 74);
    c.textAlign = 'right'; c.fillStyle = '#153d34'; c.font = '700 34px Caslon, Georgia'; c.fillText(hhmm(this.minute), W - 28, 50);
    // room thermometer
    this.gauge(70, 130, 250, amb, 10, 50, null, 'Room', amb.toFixed(0) + '°C', '#8a6a3a');
    c.font = '13px "Segoe UI", Arial'; c.fillStyle = '#6b5a3a'; c.textAlign = 'center';
    c.fillText('the controller', 70, 432); c.fillText('can’t see this', 70, 448);
    // machines
    const x0 = 210, x1 = 1170, step = (x1 - x0) / ms.length;
    ms.forEach((m, j) => {
      const x = x0 + step * (j + 0.5), st = r.state[t][m], T = r.temp[t][m], lim = limitOf(m), motor = isMotor(m);
      if (this.flashOn(m)) { c.fillStyle = `rgba(${this.flash.col || '192,53,43'},${this.flashA()})`; c.beginPath(); c.roundRect(x - step / 2 + 8, 90, step - 16, 380, 10); c.fill() }
      c.textAlign = 'center'; c.fillStyle = '#153d34'; c.font = '600 18px "Segoe UI", Arial'; c.fillText(M.machines[m].name, x, 112);
      let status = st === 0 ? 'Running' : st === 1 ? 'Waiting' : causeText(this.k, m, t), col = st === 2 && r.cause[t][m] !== 4 ? '#a23129' : st === 1 ? '#7a6a4a' : '#24644d';
      if (st === 2) { let left = 0; while (t + left < N && r.state[t + left][m] === 2) left++; status += ' · ' + left + ' min left' }
      c.font = '600 15px "Segoe UI", Arial'; c.fillStyle = col; c.fillText(status, x, 134);
      const vb = r.vib[t][m], shake = st === 0 && vb > 2.2, wob = shake ? Math.sin(this.minute * 47 + m) * Math.min(6, (vb - 2.2) * 6) : 0;
      this.gauge(x - 40 + wob, 160, 220, T, motor ? 40 : 50, motor ? 150 : 90, lim, motor ? 'Motor' : 'Booth', T.toFixed(0) + '°C', null);
      { const ly = 160 + 220 * (1 - (lim - (motor ? 40 : 50)) / (motor ? 110 : 40)); c.font = '12px "Segoe UI", Arial'; c.fillStyle = '#a23129'; c.textAlign = 'right';
        c.fillText((motor ? 'cuts out' : 'stops'), x - 64, ly - 2); c.fillText(lim + '°C', x - 64, ly + 12) }
      c.textAlign = 'left'; c.font = '700 15px "Segoe UI", Arial'; c.fillStyle = shake ? '#a23129' : '#506862'; c.fillText(st === 0 ? 'Shaking ' + vb.toFixed(1) : 'Shaking —', x + 24, 404);
      c.font = '12px "Segoe UI", Arial'; c.fillStyle = '#6b7f78'; c.fillText('alarm level 2.2', x + 24, 420);
      const rk = this.noRisk ? null : riskAt(this.k, m, t);
      if (rk != null) { c.textAlign = 'center'; c.font = '600 14px "Segoe UI", Arial'; c.fillStyle = rk > 0.25 ? '#a23129' : '#356899'; c.fillText('TabPFN: ' + Math.round(rk * 100) + '% chance', x, 440); c.font = '12px "Segoe UI", Arial'; c.fillText('of a stop in 10 min', x, 455) }
    });
    // belt
    const by = 498, run = r.run[t][this.li];
    c.fillStyle = '#2d3b36'; c.beginPath(); c.roundRect(190, by, 950, 16, 8); c.fill();
    c.fillStyle = '#9fb3aa'; const off = (this.belt = ((this.belt || 0))) % 24;
    for (let x = 198 - off + 24; x < 1130; x += 24) { c.beginPath(); c.arc(x, by + 8, 3, 0, 7); c.fill() }
    this.toys.forEach(p => paintToy(c, this.li, p.x, by - 2, 0, false, 0.62));
    c.textAlign = 'left'; c.font = '600 16px "Segoe UI", Arial'; c.fillStyle = run ? '#153d34' : '#a23129';
    c.fillText(run ? 'Belt ' + pc(r.speed[t][this.li]) : 'Line stopped', 190, by + 44);
    c.textAlign = 'right'; c.fillStyle = '#153d34';
    if (t >= D.meta.heat_at) c.fillText('Good toys since noon, this line: ' + fmt(this.lineGood(t)), 1140, by + 44);
  }
  drawCompact() {   // phones: one row per machine, horizontal thermometers, bigger type
    const c = this.c, t = Math.min(N - 1, Math.floor(this.minute)), r = D.run[this.k], L = M.lines[this.li], ms = lineMachines(this.li), w = CW, rowH = 86, h = 96 + ms.length * rowH + 90;
    c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, w, h);
    const amb = D.ambient[t], hot = Math.max(0, Math.min(1, (amb - 25) / 17));
    c.fillStyle = '#f3eddf'; c.fillRect(0, 0, w, h); if (hot > 0) { c.fillStyle = `rgba(232,150,90,${0.16 * hot})`; c.fillRect(0, 0, w, h) }
    c.textAlign = 'left'; c.fillStyle = '#153d34'; c.font = '700 24px Caslon, Georgia'; c.fillText(L.name, 14, 34);
    c.textAlign = 'right'; c.font = '700 26px Caslon, Georgia'; c.fillText(hhmm(this.minute), w - 14, 34);
    c.textAlign = 'left'; c.font = '600 14px "Segoe UI", Arial'; c.fillStyle = this.k === 'frozen' ? '#a23129' : '#356899'; c.fillText(NAME[this.k] + ' factory', 14, 56);
    c.textAlign = 'right'; c.fillStyle = '#8a6a3a'; c.fillText('Room ' + amb.toFixed(0) + '°C, unseen by TabPFN', w - 14, 56);
    c.textAlign = 'left'; c.fillStyle = '#a23129'; c.font = '13px "Segoe UI", Arial'; c.fillText('Red line: motor cuts out at ' + D.meta.trip_c + '°C', 14, 80);
    ms.forEach((m, j) => {
      const y = 92 + j * rowH, st = r.state[t][m], T = r.temp[t][m], lim = limitOf(m), motor = isMotor(m), lo = motor ? 40 : 50, hi = motor ? 150 : 90;
      if (this.flashOn(m)) { c.fillStyle = `rgba(${this.flash.col || '192,53,43'},${this.flashA()})`; c.fillRect(6, y, w - 12, rowH - 6) }
      let status = st === 0 ? 'Running' : st === 1 ? 'Waiting' : causeText(this.k, m, t);
      if (st === 2) { let left = 0; while (t + left < N && r.state[t + left][m] === 2) left++; status += ', ' + left + ' min' }
      c.textAlign = 'left'; c.fillStyle = '#153d34'; c.font = '600 17px "Segoe UI", Arial'; c.fillText(M.machines[m].name, 14, y + 22);
      c.fillStyle = st === 2 && r.cause[t][m] !== 4 ? '#a23129' : '#24644d'; c.font = '600 13px "Segoe UI", Arial'; c.fillText(status, 14, y + 42);
      const x0 = 168, x1 = 350, f = Math.max(0, Math.min(1, (T - lo) / (hi - lo))), near = (T - lo) / (lim - lo);
      c.fillStyle = '#fff'; c.strokeStyle = '#9fb3aa'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(x0, y + 10, x1 - x0, 22, 11); c.fill(); c.stroke();
      c.fillStyle = near > 0.95 ? '#c0352b' : near > 0.85 ? '#e0892a' : '#2f7d62'; c.beginPath(); c.roundRect(x0 + 3, y + 13, (x1 - x0 - 6) * f, 16, 8); c.fill();
      const lx = x0 + (x1 - x0) * (lim - lo) / (hi - lo); c.strokeStyle = '#a23129'; c.lineWidth = 3; c.beginPath(); c.moveTo(lx, y + 4); c.lineTo(lx, y + 38); c.stroke();
      c.textAlign = 'right'; c.fillStyle = '#153d34'; c.font = '700 20px Caslon, Georgia'; c.fillText(T.toFixed(0) + '°', w - 12, y + 29);
      { const vb = r.vib[t][m]; c.textAlign = 'left'; c.font = '600 13px "Segoe UI", Arial'; c.fillStyle = st === 0 && vb > 2.2 ? '#a23129' : '#506862'; c.fillText(st === 0 ? 'Shaking ' + vb.toFixed(1) + ' (alarm 2.2)' : '', 14, y + 62) }
      const rk = this.noRisk ? null : riskAt(this.k, m, t); if (rk != null) { c.fillStyle = rk > 0.25 ? '#a23129' : '#356899'; c.font = '600 14px "Segoe UI", Arial'; c.textAlign = 'left'; c.fillText('TabPFN: ' + pct(rk) + ' stop chance', x0, y + 52) }
      else if (!motor) { c.fillStyle = '#a23129'; c.font = '13px "Segoe UI", Arial'; c.textAlign = 'left'; c.fillText('booth limit ' + lim + '°C', x0, y + 52) }
    });
    const by = 92 + ms.length * rowH + 20, run = r.run[t][this.li];
    c.fillStyle = '#2d3b36'; c.beginPath(); c.roundRect(14, by, w - 28, 12, 6); c.fill();
    this.toys.forEach(p => paintToy(c, this.li, 14 + (p.x - 200) * (w - 40) / 930, by - 2, 0, false, 0.42));
    c.textAlign = 'left'; c.font = '600 15px "Segoe UI", Arial'; c.fillStyle = run ? '#153d34' : '#a23129'; c.fillText(run ? 'Belt ' + pc(r.speed[t][this.li]) : 'Line stopped', 14, by + 38);
    if (t >= D.meta.heat_at) { c.textAlign = 'right'; c.fillStyle = '#153d34'; c.fillText('Good toys since noon: ' + fmt(this.lineGood(t)), w - 14, by + 38) }
  }
  serviceCard({t, m}) {   // why TabPFN chose a service stop: its one-hour forecast, in toys
    const li = M.machines[m].line, P = D.pred.frozen, d = t / D.meta.decide_every, j = SPEEDS.indexOf(D.run.frozen.speed[t][li]), rate = M.lines[li].rate, sm = D.meta.service_min || 4;
    let why = 'Its forecast said a short stop now would cost less than running on.';
    if (P.lost60 && j >= 0) why = `TabPFN’s one-hour forecast: keep running and lose about ${fmt(P.lost60[d][m][j] * rate)} toys; service now and lose about ${fmt((P.lost60[d][m][5] + sm * SPEEDS[j]) * rate)}, counting the ${sm} stopped minutes.`;
    this.card.innerHTML = `<b class="t ok">🔧 ${M.machines[m].name}: service stop at ${hhmm(t)}</b><dl><div><dt>What happened</dt><dd>TabPFN stopped it for ${sm} minutes to service the bearing. The line waits.</dd></div><div><dt>Why</dt><dd>${why}</dd></div><div><dt>What TabPFN saw</dt><dd>Vibration ${D.run.frozen.vib[lastRun('frozen', m, t - 1)][m].toFixed(1)}, motor ${D.run.frozen.temp[lastRun('frozen', m, t - 1)][m].toFixed(0)}°C. TabPFN never saw a heat wave; this forecast comes from its examples of normal days.</dd></div></dl>`;
    this.card.hidden = false; this.card.classList.add('ok');
  }
  flashOn(m) { return this.flash && this.flash.m === m && performance.now() - this.flash.at < 1800 }
  flashA() { const e = (performance.now() - this.flash.at) / 1800; return 0.28 * (1 - e) * (0.6 + 0.4 * Math.cos(e * 18)) }
  drawRace(compact) {   // the afternoon as a race: good toys since noon, whole factory, one bar per copy
    const c = this.c, cv = c.canvas, w = compact ? CW : 1200, h = compact ? 330 : 440;
    if (cv.height !== h * 2 || cv.width !== w * 2) { cv.width = w * 2; cv.height = h * 2; cv.style.aspectRatio = `${w}/${h}` }
    const t = Math.min(N - 1, Math.floor(this.minute)), ks = STORY_FACT, fin = t >= N - 1, max = Math.max(...ks.map(k => D.run[k].good_after));
    c.setTransform(2, 0, 0, 2, 0, 0); c.fillStyle = '#f3eddf'; c.fillRect(0, 0, w, h);
    c.fillStyle = `rgba(232,150,90,${0.16 * Math.max(0, Math.min(1, (D.ambient[t] - 25) / 17))})`; c.fillRect(0, 0, w, h);
    c.textAlign = 'left'; c.fillStyle = '#153d34'; c.font = `700 ${compact ? 20 : 30}px Caslon, Georgia`; c.fillText(compact ? 'Good toys since noon' : 'Good toys since noon, whole factory', compact ? 14 : 24, compact ? 34 : 50);
    c.textAlign = 'right'; c.font = `700 ${compact ? 22 : 34}px Caslon, Georgia`; c.fillText(hhmm(this.minute), w - (compact ? 14 : 24), compact ? 34 : 50);
    const x0 = compact ? 14 : 250, x1 = w - (compact ? 14 : 150), bh = compact ? 34 : 56, gap = compact ? 92 : 110;
    ks.forEach((k, i) => {
      const y = (compact ? 80 : 110) + i * gap, g = fin ? D.run[k].good_after : goodAfter(k, t), col = k === 'frozen' ? '#a23129' : k === 'rule' ? '#153d34' : '#8fa89d';
      c.textAlign = 'left'; c.fillStyle = '#153d34'; c.font = `600 ${compact ? 16 : 20}px "Segoe UI", Arial`;
      if (compact) c.fillText(NAME[k], x0, y - 8); else { c.textAlign = 'right'; c.fillText(NAME[k], x0 - 16, y + bh / 2 + 7) }
      c.fillStyle = '#e4dccb'; c.fillRect(x0, y, x1 - x0, bh);
      c.fillStyle = col; c.fillRect(x0, y, (x1 - x0) * g / max, bh);
      c.textAlign = compact ? 'right' : 'left'; c.fillStyle = compact ? '#fff' : '#153d34'; c.font = '700 24px Caslon, Georgia';
      c.fillText(fmt(g), compact ? x0 + Math.max(90, (x1 - x0) * g / max) - 8 : x1 + 12, y + bh / 2 + 8);
      c.font = `${compact ? 13 : 15}px "Segoe UI", Arial`; c.fillStyle = '#6b5a3a'; c.textAlign = 'left';
      const all = faults(k).filter(e => e.t <= t), n = all.length, o = all.filter(e => D.run[k].cause[e.t][e.m] === 3).length, b = all.filter(e => D.run[k].cause[e.t][e.m] === 1).length;
      const pl = (x, w) => x + ' ' + w + (x === 1 ? '' : 's'); c.fillText(`${pl(n, 'breakdown')}: ${pl(b, 'broken bearing')}, ${pl(o, 'heat stop')}, ${pl(n - b - o, 'jam')}`, x0, y + bh + (compact ? 17 : 20));
    });
  }
  lineGood(t) { let g = 0; for (let k = D.meta.heat_at; k <= t; k++) g += D.run[this.k].good[k][this.li]; return g }
  gauge(x, y, h, v, lo, hi, lim, label, txt, colFixed) {
    const c = this.c, f = Math.max(0, Math.min(1, (v - lo) / (hi - lo))), w = 26;
    c.fillStyle = '#fff'; c.strokeStyle = '#9fb3aa'; c.lineWidth = 1.5; c.beginPath(); c.roundRect(x - w / 2, y, w, h, 13); c.fill(); c.stroke();
    const near = lim ? (v - lo) / (lim - lo) : 0, col = colFixed || (near > 0.95 ? '#c0352b' : near > 0.85 ? '#e0892a' : '#2f7d62');
    c.fillStyle = col; c.beginPath(); c.roundRect(x - w / 2 + 4, y + h * (1 - f) + 2, w - 8, h * f - 2, 9); c.fill();
    c.beginPath(); c.arc(x, y + h + 14, 18, 0, 7); c.fill();
    if (lim) { const ly = y + h * (1 - (lim - lo) / (hi - lo)); c.strokeStyle = '#a23129'; c.lineWidth = 2.5; c.setLineDash([6, 4]); c.beginPath(); c.moveTo(x - 22, ly); c.lineTo(x + 22, ly); c.stroke(); c.setLineDash([]) }
    c.fillStyle = '#153d34'; c.textAlign = 'left'; c.font = '700 24px Caslon, Georgia'; c.fillText(txt, x + 24, y + h * (1 - f) + 8);
    c.font = '12px "Segoe UI", Arial'; c.fillStyle = '#6b7f78'; c.fillText(label, x + 24, y + h * (1 - f) + 24);
  }
  showCard(e) {
    this.card.classList.remove('ok'); if (!e) { this.card.hidden = true; return }
    const {k, m, t} = e, r = D.run[k], li = M.machines[m].line, name = M.machines[m].name, c = r.cause[t][m];
    const down = downFor(k, m, t), s = r.speed[Math.max(0, t - 1)][li], hot = t >= D.meta.heat_at;
    let what;
    if (c === 3 && isMotor(m)) what = `Its motor hit ${D.meta.trip_c}°C and the safety switch cut it out.`;
    else if (c === 3) what = `The booth passed its ${limitOf(m)}°C limit${hot ? '; the hot room pushed it there' : ''}.`;
    else if (c === 2) what = `A part jammed. Jams are more likely at high belt speed; the belt was at ${pc(s)}.`;
    else if (c === 1) what = `A worn bearing gave out${hot ? '. Heat thins the grease, so bearings wear faster' : ''}.`;
    else what = 'A planned service stop.';
    const cost = c === 3 && isMotor(m) ? `${down} minutes to cool down. The whole line waits.` : `${down} minutes stopped. The whole line waits.`;
    const rk = riskAt(k, m, Math.max(0, t - 1)), u = rk == null ? null : usualRisk(m, k);
    const warn = rk == null ? 'None. This copy has no model.' : `${pct(rk)} chance of a stop in the next 10 minutes (its usual before noon: ${pct(u)}).`;
    this.card.innerHTML = `<b class="t">⚠ ${name} ${causeText(k, m, t).toLowerCase()} at ${hhmm(t)}</b><dl><div><dt>What happened</dt><dd>${what}</dd></div><div><dt>Cost</dt><dd>${cost}</dd></div><div><dt>TabPFN’s forecast</dt><dd>${warn}</dd></div></dl>`;
    this.card.hidden = false;
  }
}

// ---------- story ----------
let S, story = [], step = 0, clip = null, guess = null;
const STORY_FACT = ['rule', 'frozen', 'fixed'];   // the race leaves out the learning copy; Results shows it
function overheats(k, li) {   // motor cut-outs after noon, optionally on one line
  const out = [];
  for (let t = D.meta.heat_at; t < N; t++) for (let m = 0; m < M.machines.length; m++)
    if (D.run[k].fault[t][m] && D.run[k].cause[t][m] === 3 && isMotor(m) && (li == null || M.machines[m].line === li)) out.push({k, t, m, li: M.machines[m].line});
  return out;
}
function usualRisk(m, k = 'frozen') {   // median TabPFN stop chance for machine m at the speed it ran, over decisions before noon
  const a = []; for (let t = 0; t < D.meta.heat_at; t += D.meta.decide_every) { const r = riskAt(k, m, t); if (r != null) a.push(r) }
  a.sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null;
}
const pct = r => r < 0.005 ? 'under 1%' : Math.round(r * 100) + '%';
function faults(k, cause) {   // unplanned stops after noon, optionally of one cause
  const out = []; for (let t = D.meta.heat_at; t < N; t++) for (let m = 0; m < M.machines.length; m++)
    if (D.run[k].fault[t][m] && (cause == null || D.run[k].cause[t][m] === cause)) out.push({k, t, m, li: M.machines[m].line});
  return out;
}
function lastRun(k, m, t) { while (t > 0 && D.run[k].state[t][m] !== 0) t--; return t }   // last minute machine m was running, at or before t
function idle(k, li) { let n = 0; for (let t = D.meta.heat_at; t < N; t++) if (!D.run[k].run[t][li]) n++; return n }
function lineGoodK(k, li, t0, t1) { let g = 0; for (let t = t0; t <= t1; t++) g += D.run[k].good[t][li]; return g }
function buildStory() {
  const heat = D.meta.heat_at, fz = D.run.frozen, R = RESULTS, sm = D.meta.service_min || 4;
  // The service moment: after noon, TabPFN services a motor-driven machine, and the fixed-speed copy's same machine breaks a bearing within the hour.
  let V = null;
  for (const [t, list] of fz.stops) if (!V && t >= heat) for (const m of list) {
    const b = faults('fixed', 1).find(e => e.m === m && e.t > t && e.t <= t + 60);
    if (!V && b) V = {t, m, b, li: M.machines[m].line};
  }
  const li = V ? V.li : 1, L = M.lines[li].name, ms = lineMachines(li).filter(isMotor);
  const avgT = t => Math.round(ms.reduce((a, m) => a + fz.temp[t][m], 0) / ms.length);
  const vr = V ? lastRun('frozen', V.m, V.t - 1) : 0;
  story = [
    {k: 'frozen', li, from: heat - 20, to: heat + 60, rate: 5, h: `Noon: a heat wave hits ${L}`,
     p: `At noon the cooling fails. The room climbs to ${D.meta.heat_peak}°C. Hot motors cut out at ${D.meta.trip_c}°C. Heat also wears out bearings faster. Every two minutes TabPFN picks the belt speed. It can also stop a machine for a ${sm}-minute service. It has only seen 20 normal days. It can’t see the room thermometer.`},
  ];
  if (V) story.push({k: 'frozen', li, at: vr, guessSvc: V, h: 'Your turn',
    p: `It’s ${hhmm(V.t)}. The ${M.machines[V.m].name} is shaking harder. It reads ${fz.vib[vr][V.m].toFixed(1)}, up from ${fz.vib[Math.max(0, vr - 10)][V.m].toFixed(1)} ten minutes ago. A service stops the whole line for ${sm} minutes. Would you stop it now?`,
    fine: `Why this moment: it’s the first time after noon that TabPFN serviced a machine whose twin in the fixed-speed copy broke a bearing within the hour.`});
  const so = R.service_only, fs = R.fixed_service;
  if (so && fs) story.push({k: 'frozen', li, at: V ? V.t + 6 : heat + 200, bars: [['Fixed speed + hand-set vibration alarm', fs], ['TabPFN deciding only service stops', so], ['Expert’s rule', R.threshold], ['Fixed speed, no servicing', R.fixed]], h: 'A simple alarm does this too',
    p: `A plain alarm does this job too. It services any machine shaking above 2.2. It finished first. We ran both with every belt at 100% for ${so.seeds.length} shifts. TabPFN came within ${Math.abs(Math.round((so.mean / fs.mean - 1) * 100))}% of the alarm. It won ${so.per_seed.filter((v, i) => v > fs.per_seed[i]).length} of ${so.seeds.length} shifts. Nobody told it which reading matters.`});
  const T = overheats('frozen')[0];
  if (T) story.push({k: 'frozen', li: T.li, from: T.t - 24, to: T.t, rate: 2, card: T, h: 'Where TabPFN goes wrong: speed',
    p: `TabPFN also sets belt speed. Here it goes wrong. At ${hhmm(T.t)} it runs ${M.lines[T.li].name} at ${pc(fz.speed[T.t - 1][T.li])}. The ${M.machines[T.m].name} cuts out. Just before, TabPFN gave it ${/^(8|11|18)/.test(pct(riskAt('frozen', T.m, T.t - 1))) ? 'an' : 'a'} ${pct(riskAt('frozen', T.m, T.t - 1))} chance of a stop. That is high for this machine, which is usually at ${pct(usualRisk(T.m))}. It still did not slow down. Nobody told it about the ${D.meta.trip_c}°C switch.`,
    after: so ? `Then we held every belt at 100% and let TabPFN decide only service stops. No motor cut out in ${so.seeds.length} shifts. Choosing speeds cost TabPFN about ${fmt(so.mean - R.model.mean)} good toys per shift (${Math.round((1 - R.model.mean / so.mean) * 100)}%).` : ''});
  story.push({k: 'frozen', li, from: heat, to: N - 1, rate: (N - 1 - heat) / 12, race: true, h: 'The whole afternoon'});
  story.forEach((s, i) => s.n = (i + 1) + ' of ' + story.length);
}
function barsHtml(rows) {
  const max = Math.max(...rows.map(r => r[1].mean));
  return '<div class="cbars">' + rows.map(([n, r]) => `<div class="${/TabPFN/.test(n) ? 'tab' : ''}"><span>${n}</span><i style="width:${(r.mean / max * 100).toFixed(1)}%"></i><b>${fmt(r.mean)}</b></div>`).join('') + '</div><p class="fine">Good toys after noon, average of ' + rows[0][1].seeds.length + ' shifts.</p>';
}
function raceText() {
  const R = RESULTS;
  let h = '<p>' + STORY_FACT.map(k => `${NAME[k]}: <b>${fmt(D.run[k].good_after)}</b>`).join(' · ') + ' good toys after noon in this shift.</p>';
  if (R.model && R.fixed && R.threshold) {
    const n = R.fixed.seeds.length, beatF = R.model.per_seed.filter((v, i) => v > R.fixed.per_seed[i]).length;
    h += `<p>Over ${n} shifts, TabPFN made ${Math.round((R.model.mean / R.fixed.mean - 1) * 100)}% more than fixed speed and beat it in ${beatF === n ? 'every shift' : beatF + ' of ' + n}, all of it from its service stops; its own speed choices cost it toys. The expert’s rule made ${Math.round((R.threshold.mean / R.model.mean - 1) * 100)}% more than TabPFN. The best result of all came from fixed speed plus a simple vibration alarm.</p>`;
  }
  return h + '<p class="fine">Every controller and every shift is in Results.</p>';
}
function revealSvc(s, stop, btn) {
  const V = s.guessSvc, li = V.li, d = V.t / D.meta.decide_every, P = D.pred.frozen, j = SPEEDS.indexOf(D.run.frozen.speed[V.t][li]), rate = M.lines[li].rate, sm = D.meta.service_min || 4;
  btn.parentElement.querySelectorAll('button').forEach(b => { b.disabled = true; b.classList.toggle('picked', b === btn) });
  let f = '';
  if (P.lost60 && j >= 0) {
    const run = P.lost60[d][V.m][j] * rate, svc = (P.lost60[d][V.m][5] + sm * SPEEDS[j]) * rate;
    f = `<table class="reveal"><caption>TabPFN’s forecast for the next hour</caption><tr><th>Choice</th><th>Toys lost</th></tr><tr><td>Keep running</td><td>${fmt(run)}</td></tr><tr class="chosen"><td>Stop ${sm} minutes now</td><td>${fmt(svc)}</td></tr></table>`;
  }
  el('rev').innerHTML = f + `<p>TabPFN stopped it for service. ${stop ? 'You did too.' : 'You kept it running.'} Now watch the fixed-speed copy, where nobody services anything: same machine, same luck.</p>`;
  el('next').disabled = false;
  clip = {to: V.b.t, rate: 1.5, s: {to: V.b.t, card: V.b, after: `The fixed-speed copy’s ${M.machines[V.m].name} broke its bearing at ${hhmm(V.b.t)}. The line stood still for ${downFor('fixed', V.m, V.b.t)} minutes. TabPFN’s service cost ${sm}.`}};
  S.noRisk = false; S.set('fixed', li, V.b.t - 10); S.draw();
}
function renderStep() {
  const s = story[step]; S.showCard(null); S.flash = null; guess = null;
  el('back').disabled = step === 0; el('next').textContent = step === story.length - 1 ? 'Explore the shift' : 'Next';
  el('replay').hidden = s.from == null;
  let html = `<small>${s.n}</small><h3>${s.h}</h3>`;
  if (s.p) html += `<p>${s.p}</p>`;
  if (s.guess) {
    const j = SPEEDS.indexOf(s.guess.cur), opts = [[j - 1, 'Slow down'], [j, 'Keep'], [j + 1, 'Speed up']].filter(o => o[0] >= 0 && o[0] < SPEEDS.length);
    html += '<div class="choices">' + opts.map(([q, w]) => `<button data-j="${q}">${w} · ${pc(SPEEDS[q])}</button>`).join('') + '</div><div id="rev"></div>';
    el('next').disabled = true;
  } else el('next').disabled = false;
  if (s.guessSvc) { html += '<div class="choices"><button data-s="1">Stop it for service</button><button data-s="0">Keep running</button></div><div id="rev"></div>'; el('next').disabled = true }
  if (s.bars) html += barsHtml(s.bars);
  if (s.fine) html += `<p class="fine">${s.fine}</p>`;
  html += '<div id="after"></div>';
  el('cap').innerHTML = html;
  if (s.guess) el('cap').querySelectorAll('.choices button').forEach(b => b.onclick = () => reveal(s, +b.dataset.j, b));
  if (s.guessSvc) el('cap').querySelectorAll('.choices button').forEach(b => b.onclick = () => revealSvc(s, b.dataset.s === '1', b));
  if (s.from != null) { S.set(s.k, s.li, s.from); clip = {to: Math.min(N - 1, s.to), rate: reduce ? 600 : s.rate, s} } else { S.set(s.k, s.li, s.at); clip = null }
  S.race = !!s.race; S.noRisk = !!(s.guess || s.guessSvc); S.draw();
  if (reduce && clip) finishClip();
}
function finishClip() {   // runs when a story clip reaches its last minute
  const s = clip.s; clip = null; S.minute = s.to; S.draw();
  if (s.service) { S.flash = {m: s.service.m, at: performance.now(), col: '47,125,98'}; S.serviceCard(s.service) }
  if (s.card) { const st = step; S.flash = {m: s.card.m, at: performance.now()}; setTimeout(() => { if (step === st) S.showCard(s.card) }, reduce ? 0 : 700) }
  if (s.after || s.chart || s.race) {
    let h = '';
    if (s.chart) h += '<canvas id="mini" width="1120" height="300" role="img" aria-label="Motor temperature in both factories through the afternoon"></canvas>';
    if (s.after) h += `<p>${s.after}</p>`;
    if (s.race) h += raceText();
    el('after').innerHTML = h;
    if (s.chart) drawMini(el('mini'), s.chart);
  }
}
function drawMini(cv, {m, t: mark}) {   // one motor, TabPFN's factory vs fixed speed, noon to end of shift
  const w = Math.min(760, cv.clientWidth || 760), h = w < 450 ? 180 : 200; cv.width = w * 2; cv.height = h * 2; const c = cv.getContext('2d'), x0 = 44, x1 = w - 10, y0 = 30, y1 = h - 26, heat = D.meta.heat_at, lo = 60, hi = 150;
  c.setTransform(2, 0, 0, 2, 0, 0); c.clearRect(0, 0, w, h);
  const X = t => x0 + (x1 - x0) * (t - heat) / (N - 1 - heat), Y = v => y1 - (y1 - y0) * (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo);
  c.font = '11px "Segoe UI", Arial'; c.fillStyle = '#cfe0d8'; c.textAlign = 'right';
  [80, 110, 140].forEach(v => c.fillText(v + '°', x0 - 6, Y(v) + 4));
  c.textAlign = 'center'; for (let t = heat; t < N; t += 180) c.fillText(hhmm(t), X(t), h - 8);
  c.strokeStyle = '#f08a80'; c.setLineDash([5, 4]); c.lineWidth = 1.5; c.beginPath(); c.moveTo(x0, Y(D.meta.trip_c)); c.lineTo(x1, Y(D.meta.trip_c)); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#f08a80'; c.textAlign = 'left'; c.fillText('cuts out at ' + D.meta.trip_c + '°C', x0 + 4, Y(D.meta.trip_c) - 5);
  [['fixed', '#9cc3ea'], ['frozen', '#f3ce87']].forEach(([k, col]) => {
    c.strokeStyle = col; c.lineWidth = 2; c.beginPath();
    for (let t = heat; t < N; t++) { const v = D.run[k].temp[t][m]; t === heat ? c.moveTo(X(t), Y(v)) : c.lineTo(X(t), Y(v)) } c.stroke();
    overheats(k).filter(e => e.m === m).forEach(e => { const d = downFor(k, m, e.t); c.fillStyle = '#f08a8033'; c.fillRect(X(e.t), y0, X(e.t + d) - X(e.t), y1 - y0); c.fillStyle = '#f08a80'; c.beginPath(); c.arc(X(e.t), Y(D.meta.trip_c), 4, 0, 7); c.fill(); c.font = '600 11px "Segoe UI", Arial'; c.textAlign = 'center'; c.fillText('cut out ' + d + ' min', X(e.t) + (X(e.t + d) - X(e.t)) / 2, y0 + 12) });
  });
  c.strokeStyle = '#ffffff55'; c.beginPath(); c.moveTo(X(mark), y0); c.lineTo(X(mark), y1); c.stroke();
  c.font = '600 12px "Segoe UI", Arial'; c.textAlign = 'right';
  c.fillStyle = '#9cc3ea'; c.fillText('Fixed speed', x1, y1 + 0 - 4 - 14); c.fillStyle = '#f3ce87'; c.fillText('TabPFN', x1, y1 - 4);
  c.fillStyle = '#fffaf1'; c.textAlign = 'left'; c.fillText(M.machines[m].name + ' motor, ' + M.lines[M.machines[m].line].name, x0, 16);
}
function reveal(s, pick, btn) {
  const {d, m, t, cur} = s.guess, li = s.li, L = M.lines[li], ids = lineMachines(li), P = D.pred.frozen;
  const j0 = SPEEDS.indexOf(cur), rows = SPEEDS.map((v, j) => ({v, j, risk: P.risk[d][m][j], good: L.rate * (10 * v - ids.reduce((a, q) => a + P.lost[d][q][j], 0))})).filter(r => Math.abs(r.j - j0) <= 1);
  const chose = D.run.frozen.speed[t][li], cr = rows.find(r => r.v === chose), fast = rows[rows.length - 1];
  btn.parentElement.querySelectorAll('button').forEach(b => { b.disabled = true; b.classList.toggle('picked', b === btn) });
  el('rev').innerHTML = `<table class="reveal"><caption>TabPFN’s forecast for the next 10 minutes</caption><tr><th>Belt speed</th><th>Good toys</th><th>${M.machines[m].name} stop chance</th></tr>` +
    rows.map(r => `<tr class="${r.v === chose ? 'chosen' : ''} ${r.j === pick ? 'mine' : ''}"><td>${pc(r.v)}</td><td>${fmt(r.good)}</td><td>${pct(r.risk)}</td></tr>`).join('') +
    `</table><p>TabPFN ${chose < cur ? 'slowed the belt' : chose > cur ? 'sped the belt up' : 'kept the belt'} to <b>${pc(chose)}</b>.` +
    (fast.v !== chose && cr ? ` At ${pc(fast.v)} it expected ${fmt(cr.good - fast.good)} fewer good toys, because a stop costs more than a slower belt.` : '') +
    ` ${pick === SPEEDS.indexOf(chose) ? 'You picked the same.' : 'You picked ' + pc(SPEEDS[pick]) + '.'} These are TabPFN’s predictions, not results.</p>`;
  el('next').disabled = false;
}

// ---------- explore ----------
let X, playing = false, rate = 1, last = performance.now(), evs = [], lastEv = -1;
function setupExplore() {
  FACT.forEach(k => el('fac').add(new Option(NAME[k], k))); M.lines.forEach((l, i) => el('line').add(new Option(l.name, i)));
  el('scrub').max = N - 1;
  const upd = () => { X.set(el('fac').value, +el('line').value, +el('scrub').value); listEvents(); X.showCard(null); drawExplore() };
  el('fac').onchange = upd; el('line').onchange = upd;
  el('scrub').oninput = () => { X.set(X.k, X.li, +el('scrub').value); X.showCard(null); drawExplore() };
  el('play').onclick = () => { playing = !playing; X.showCard(null); el('play').textContent = playing ? 'Pause' : 'Play' };
  document.querySelectorAll('[data-rate]').forEach(b => b.onclick = () => { rate = +b.dataset.rate; document.querySelectorAll('[data-rate]').forEach(x => x.classList.toggle('on', x === b)) });
  el('line').value = story[0].li; el('fac').value = 'frozen'; X.set('frozen', story[0].li, D.meta.heat_at); listEvents(); drawExplore();
}
function listEvents() {
  evs = events(X.k, X.li).filter(e => e.cause !== 4);
  el('evhead').textContent = `Unplanned stops on this line in the ${NAME[X.k]} factory: ${evs.length}`;
  el('events').innerHTML = evs.map((e, i) => `<button data-i="${i}">${hhmm(e.t)} · ${M.machines[e.m].name} · ${causeText(e.k, e.m, e.t).toLowerCase()}</button>`).join('');
  el('events').querySelectorAll('button').forEach(b => b.onclick = () => { const e = evs[+b.dataset.i]; playing = false; el('play').textContent = 'Play'; X.set(X.k, X.li, e.t); el('scrub').value = e.t; X.showCard(e); drawExplore() });
}
function drawExplore() {
  X.draw(); const t = Math.min(N - 1, Math.floor(X.minute)); el('clock').textContent = hhmm(X.minute);
  el('room').textContent = `Room ${D.ambient[t].toFixed(0)}°C`;
  el('shiftScore').innerHTML = FACT.map(k => `<div class="${k === X.k ? 'me' : ''}">${NAME[k]}<b>${t >= D.meta.heat_at ? fmt(goodAfter(k, t)) : '—'}</b><span>good toys since noon · ${t >= D.meta.heat_at ? faults(k).filter(e => e.t <= t).length : 0} breakdowns</span></div>`).join('');
}

// ---------- animation ----------
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (S && S.flash && now - S.flash.at < 1800) S.draw();
  if (clip && S) {
    const stepM = clip.rate * dt, before = S.minute;
    S.animate(Math.min(stepM, VIS_MAX * dt)); S.belt = (S.belt || 0) + Math.min(stepM, VIS_MAX * dt) * 95 * D.run[S.k].speed[Math.floor(S.minute)][S.li];
    S.minute = Math.min(clip.to, S.minute + stepM);
    if (S.minute >= clip.to) finishClip(); else S.draw();
  }
  if (playing && X) {
    const stepM = rate * dt, t0 = Math.floor(X.minute);
    X.animate(Math.min(stepM, VIS_MAX * dt)); X.belt = (X.belt || 0) + Math.min(stepM, VIS_MAX * dt) * 95 * D.run[X.k].speed[t0][X.li];
    X.minute = Math.min(N - 1, X.minute + stepM);
    const t1 = Math.floor(X.minute);
    if (el('pauseOnStop').checked) { const e = evs.find(e => e.t > t0 && e.t <= t1); if (e) { X.minute = e.t; playing = false; el('play').textContent = 'Play'; X.showCard(e) } }
    if (X.minute >= N - 1) { playing = false; el('play').textContent = 'Play' }
    el('scrub').value = Math.floor(X.minute); drawExplore();
  }
  requestAnimationFrame(frame);
}

// ---------- results ----------
function renderResults() {
  const R = RESULTS, complete = r => r && r.per_seed.length === R.fixed.seeds.length, rows = [['Fixed speed + vibration alarm', R.fixed_service, 'lead'], ['TabPFN, service stops only', R.service_only, 'feature'], ['Expert’s rule', R.threshold, ''], ['TabPFN, speed and service', R.model, 'feature'], ['TabPFN + new examples', R.rolling_noexplore, ''], ['LightGBM + new examples', R.lgbm_rolling_noexplore, ''], ['Fixed speed', R.fixed, '']].filter(r => complete(r[1]));
  const max = Math.max(...rows.map(r => r[1].mean)), full = r => r.per_seed.length === R.fixed.seeds.length && r.per_seed.every(v => v != null);
  el('bars').innerHTML = rows.map(([n, r, k]) => `<div class="row ${k}"><span>${n}${full(r) ? '' : ` <em>(${r.per_seed.filter(v => v != null).length} shifts so far)</em>`}</span><div><i style="width:${r.mean / max * 100}%"></i></div><b>${fmt(r.mean)}</b></div>`).join('');
  const avg = a => { a = a.filter(v => v != null); return a.reduce((x, y) => x + y, 0) / a.length };
  el('stopsT').innerHTML = '<tr><th>Controller</th><th>Heat stops (motors and booths)</th><th>All unplanned stops</th></tr>' + rows.map(([n, r]) => `<tr><td>${n}</td><td>${avg(r.over_temp_stops).toFixed(1)}</td><td>${avg(r.fault_stops).toFixed(1)}</td></tr>`).join('');
  const seeds = R.fixed.seeds;
  el('seedT').innerHTML = '<tr><th>Shift</th>' + rows.map(r => `<th>${r[0]}</th>`).join('') + '</tr>' + seeds.map((s, i) => `<tr><td>${s}${s === D.meta.seed ? ' · replayed above' : ''}</td>${rows.map(r => `<td>${r[1].per_seed[i] == null ? '—' : fmt(r[1].per_seed[i])}</td>`).join('')}</tr>`).join('');
  const n = seeds.length, T = R.model, E = R.threshold, F = R.fixed, wins = (a, b) => a.per_seed.filter((v, i) => v > b.per_seed[i]).length;
  const SO = R.service_only, FS = R.fixed_service;
  el('resH').textContent = R.headline || 'From 20 normal days, TabPFN learned when to service a machine, within 1% of a hand-set alarm. The alarm still finished first, and TabPFN lost ground when it set belt speeds.';
  let p = `TabPFN deciding only service stops, with belts at 100%, made ${fmt(SO.mean)} good toys, with no limits written by anyone. Fixed speed plus an alarm that services any machine shaking above 2.2 made the most: ${fmt(FS.mean)}, ${Math.abs(Math.round((SO.mean / FS.mean - 1) * 100))}% more (TabPFN was ahead in ${wins(SO, FS)} of ${n} shifts). `
    + `When TabPFN also chose belt speeds it often ran them above 100% in the heat, motors cut out, and it made ${fmt(T.mean)}: still ${Math.round((T.mean / F.mean - 1) * 100)}% more than fixed speed without servicing (${fmt(F.mean)}), but ${Math.round((1 - T.mean / E.mean) * 100)}% less than the expert’s rule (${fmt(E.mean)}).`;
  const A = R.rolling_noexplore;
  if (complete(A)) p += ` Adding new examples during the shift ${A.mean < T.mean ? 'made it worse' : 'helped'} (${fmt(A.mean)}).`;
  el('resP').textContent = R.summary || p;
  el('resNote').textContent = R.note;

}

// ---------- start ----------
fetch('heat.json').then(r => r.json()).then(d => {
  D = d; M = d.meta; N = M.minutes;
  S = new Stage(el('stage'), el('card')); X = new Stage(el('floor'), el('card2'));
  buildStory(); renderStep(); setupExplore(); renderResults();
  el('next').onclick = () => { if (step < story.length - 1) { step++; renderStep() } else el('explore').scrollIntoView({behavior: 'smooth'}) };
  el('back').onclick = () => { if (step > 0) { step--; renderStep() } };
  el('replay').onclick = () => renderStep();
  el('go').onclick = () => { step = 0; renderStep(); el('story').scrollIntoView({behavior: reduce ? 'auto' : 'smooth'}) };
  el('toExplore').onclick = () => el('explore').scrollIntoView(); el('toResults').onclick = () => el('results').scrollIntoView();
  el('heatNotes').innerHTML = RESULTS.heatNotes || '';
  document.fonts.ready.then(() => { S.draw(); drawExplore() });
  requestAnimationFrame(frame);
}).catch(e => { el('cap').textContent = 'Could not load heat.json. Serve this folder over HTTP. (' + e + ')' });
