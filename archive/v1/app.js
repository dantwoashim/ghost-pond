const model = createStormLab(Maitighar, HydraulicRuns);
const byId = id => document.getElementById(id);
const rate = value => value.toFixed(1);
const litres = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
const colors = { A: '#7e8b83', B: '#b47a3c', C: '#18774f', I: '#577b81' };
const clock = minute => [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2, '0')).join(':');
const time = byId('time');
let run, selected = 'C', timer, minute = 0;

function context(id) {
  const element = byId(id);
  const {width, height} = element.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  if (element.width !== Math.round(width * scale) || element.height !== Math.round(height * scale)) {
    element.width = Math.round(width * scale);
    element.height = Math.round(height * scale);
  }
  const ctx = element.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return {ctx, width, height};
}

function line(ctx, points, color, width = 1, dash = []) {
  ctx.beginPath();
  ctx.setLineDash(dash);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.stroke();
  ctx.setLineDash([]);
}

const roofSite = new Map(model.tanks.flatMap((tank, i) => tank.roofs.map(id => [id, i])));

function network(frame) {
  const {ctx, width, height} = context('network');
  const [minX,minY,maxX,maxY] = Maitighar.bounds;
  const scale = Math.min((width - 16) / (maxX-minX), (height - 18) / (maxY-minY));
  const project = ([x,y]) => [
    width / 2 + (x - (minX+maxX)/2) * scale,
    height / 2 - (y - (minY+maxY)/2) * scale,
  ];
  const draw = (points, color, thickness, dash) => line(ctx, points.map(project), color, thickness, dash);
  for (const [,type, road] of Maitighar.roads) {
    const main = type === 'primary' || type === 'secondary';
    if (main) draw(road, '#203b33', 7);
    draw(road, main ? '#537166' : '#29473e', main ? 3.2 : 1.15);
  }
  for (const [,under, river] of Maitighar.river) {
    draw(river, '#173e3a', 7);
    draw(river, '#59b2a9', 2.1, under ? [3,3] : []);
  }
  const colors = ['#a0eab0','#79d4b6','#e2c494'];
  for (const [id, roof] of Maitighar.buildings) {
    ctx.beginPath();
    for (const [i, point] of roof.entries()) {
      const [x,y] = project(point);
      if (i) ctx.lineTo(x,y);
      else ctx.moveTo(x,y);
    }
    ctx.closePath();
    const site = roofSite.get(id);
    ctx.fillStyle = site === undefined ? '#38574d' : colors[site];
    ctx.fill();
  }
  const junction = Maitighar.junction;
  const outfall = Maitighar.outfall;
  const drain = frame.flood > .01 ? '#ffcb8e' : '#b4f0bb';
  for (const [i, tank] of model.tanks.entries()) {
    const decision = frame.decisions[i];
    const active = selected === 'A' ? frame.roof[i] > .05 : decision.actual > .05 || decision.spill > .05;
    draw([tank.anchor, junction], '#142b25', 4);
    draw([tank.anchor, junction], active ? colors[i] : '#79978a', active ? 1.7 : 1.05, [4,4]);
  }
  draw([junction,outfall], '#122a24', 7);
  draw([junction,outfall], drain, 2.1, [5,4]);

  function label(text, x, y, color = '#e1f3e7') {
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#142b25';
    ctx.strokeText(text,x,y);
    ctx.fillStyle = color;
    ctx.fillText(text,x,y);
  }
  function marker(point, color, radius) {
    const [x,y] = project(point);
    ctx.beginPath();
    ctx.arc(x,y,radius,0,Math.PI*2);
    ctx.fillStyle = '#142b25';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    return [x,y];
  }
  for (const [i, tank] of model.tanks.entries()) {
    const [x,y] = marker(tank.anchor, colors[i], 8);
    ctx.font = 'bold 9px Consolas, monospace';
    ctx.fillStyle = colors[i];
    ctx.textAlign = 'center';
    ctx.fillText(i+1, x, y+3);
  }
  const [jx,jy] = marker(junction, drain, 5);
  const [ox,oy] = marker(outfall, '#77d5ca', 5);
  ctx.textAlign = 'left';
  ctx.font = 'bold 11px Arial, sans-serif';
  label('Maitighar', jx+8,jy+4);
  label('Tukucha', ox+7,oy+4,'#84dacf');
  ctx.font = '10px Consolas, monospace';
  label('N ↑',10,16);
  const bar = 100 * scale;
  ctx.textAlign = 'right';
  label('100 m', width-10, height-21);
  line(ctx, [[width-10-bar,height-15],[width-10,height-15]], '#bcdecc', 1.4);
}

function weatherChart() {
  const {ctx, width, height} = context('weather');
  const { inputs } = run.weather;
  const scale = Math.max(...inputs.map(frame => frame.rain), .1);
  inputs.forEach((frame, i) => {
    const bar = frame.rain / scale * (height - 2);
    ctx.fillStyle = '#75bc8a80';
    ctx.fillRect(i * width / inputs.length, height - bar, Math.max(1, width / inputs.length - 1), bar);
  });
  line(ctx, inputs.map((frame, i) => [i * width / (inputs.length - 1), height - frame.stage / 1.8 * height]), '#d4e9d4', 1.15);
}

function resultsChart() {
  const {ctx, width, height} = context('results-chart');
  const visible = visibleCases();
  const peak = Math.max(1, ...Object.values(run.results).map(result => result.flood));
  const step = Math.max(1, Math.ceil(peak / 3 / 25) * 25);
  const top = peak <= 1 ? 1 : step * 3;
  const x = elapsed => 34 + elapsed / model.duration * (width - 44);
  const y = value => height - 15 - value / top * (height - 24);
  ctx.font = '11px Consolas, monospace';
  ctx.fillStyle = '#59685e';
  ctx.textAlign = 'left';
  for (let i = 0; i <= (top === 1 ? 1 : 3); i++) {
    const volume = top === 1 ? i : step * i;
    line(ctx, [[x(0),y(volume)],[x(model.duration),y(volume)]], '#dce3d9');
    ctx.fillText(volume, 4, y(volume) + 3);
  }
  for (const at of [0,30,60,90,model.duration]) {
    ctx.textAlign = at === model.duration ? 'right' : 'center';
    ctx.fillText(at, x(at), height - 1);
  }
  const cursor = x(minute + 1);
  line(ctx, [[cursor,7],[cursor,y(0)]], '#566f60', 1, [2,3]);
  for (const key of visible) {
    const trace = run.results[key].trace;
    line(ctx, [[x(0),y(0)], ...trace.map(frame => [x(frame.minute + 1),y(frame.cumulative)])],
      colors[key], key === selected ? 2.5 : 1.6, key === 'I' ? [4,3] : []);
    ctx.beginPath();
    ctx.arc(cursor, y(trace[minute].cumulative), key === selected ? 3.4 : 2, 0, Math.PI * 2);
    ctx.fillStyle = colors[key];
    ctx.fill();
  }
}

function visibleCases() {
  return byId('independent').checked ? ['A','B','C','I'] : ['A','B','C'];
}

function renderScores() {
  const container = byId('scores');
  container.innerHTML = visibleCases().map(key =>
    '<button class="score" type="button" data-case="' + key + '" aria-pressed="' + (key === selected) + '">' +
    '<span class="swatch" style="background:' + colors[key] + '"></span><span>' + model.cases[key] +
    '</span><strong>' + run.results[key].flood.toFixed(2) + ' m³</strong></button>').join('');
  const baseline = byId('independent').checked ? 'I' : 'B';
  const delta = run.results[baseline].flood - run.results.C.flood;
  byId('difference').textContent = Math.abs(delta) < .05 ? 'Ghost Pond tied with ' + model.cases[baseline].toLowerCase() :
    Math.abs(delta).toFixed(2) + ' m³ ' + (delta > 0 ? 'less' : 'more') + ' vs. ' + model.cases[baseline].toLowerCase();
}

function renderWater() {
  const result = run.results[selected];
  byId('retained').innerHTML = litres.format(result.rainEndStorage) + ' <small>L</small>';
  byId('retained-note').textContent = selected === 'A' ? 'Roof runoff flows directly to the drain.' :
    litres.format(result.retained) + ' L kept after recovery · ' + litres.format(result.headroom) + ' L ready for the next storm';
  const reserved = result.reserve;
  byId('reserve-note').textContent = selected === 'A' ? '' :
    litres.format(reserved) + ' L owner reserve · Recharge Kathmandu';
}

function tankState(decision) {
  if (!decision) return ['bypass','BYPASS'];
  if (decision.spill > .05) return ['spill', decision.actual > 0 ? 'RELEASE + SPILL' : 'SPILL'];
  if (decision.actual < .05) return ['hold','HOLD'];
  return ['release', decision.granted < decision.requested ? 'PARTIAL RELEASE' : 'RELEASE'];
}

function renderMoment(value) {
  minute = Math.min(model.duration - 1, Math.max(0, value));
  time.value = minute;
  time.setAttribute('aria-valuetext', 'Minute ' + minute);
  const frame = run.results[selected].trace[minute];
  byId('map-time').textContent = clock(minute);
  const change = frame.stage - run.weather.inputs[Math.max(0, minute - 2)].stage;
  byId('river-stage').textContent = frame.stage.toFixed(2) + ' m · ' +
    (change > .003 ? 'rising' : change < -.003 ? 'falling' : 'steady');
  byId('case-name').textContent = model.cases[selected].toUpperCase() + ' · MINUTE ' + minute;
  byId('decision-title').textContent = {
    C: 'One drain, three tanks.', A: 'Runoff goes straight to the drain.',
    B: 'Each tank drains by gravity.', I: 'Each tank decides on its own.',
  }[selected];
  const shared = selected === 'C';
  byId('budget').innerHTML = shared ? rate(frame.budget) + ' <small>L/s</small>' :
    frame.depth.toFixed(2) + ' <small>m</small>';
  byId('budget-label').innerHTML = shared ? 'Shared release allowance<br><small>junction level and rise</small>' :
    'Junction water depth<br><small>1.20 m to surface level</small>';
  const tankRows = model.tanks.map((tank,i) => {
    const decision = frame.decisions[i];
    const [state, label] = tankState(decision);
    const fill = decision ? Math.round(decision.volume / tank.capacity * 100) : 0;
    let reason = decision?.reason ?? 'Roof runoff bypasses this tank.';
    if (decision?.spill > .05) reason += ' · ' + litres.format(decision.spill) + ' L spilled';
    return {
      map: '<div class="map-tank" data-flow="' + state + '"><span class="site-number">' + (i+1) + '</span><span class="vessel"><i style="height:' + Math.min(100,fill) +
        '%"></i></span><span><b>' + tank.name + '</b><small>' +
        (decision ? fill + '% · ' + label : 'ROOF BYPASS') + '</small><small>' + litres.format(tank.area) + ' m² mapped roofs</small></span></div>',
      row: '<div class="tank-row"><div class="tank-title"><strong>' + tank.name + '</strong><span class="tank-state ' + state +
        '">' + label + '</span></div><p>' + reason + '</p>' + (decision ?
        '<div class="tank-flows"><span>Request ' + rate(decision.requested) + '</span><span>Grant ' + rate(decision.granted) +
        '</span><span>Flow ' + rate(decision.actual) + ' L/s</span></div>' : '') + '</div>',
    };
  });
  byId('map-tanks').innerHTML = tankRows.map(item => item.map).join('');
  byId('decisions').innerHTML = tankRows.map(item => item.row).join('');
  byId('decision-note').textContent = frame.depth.toFixed(2) + ' m junction depth · ' + frame.flood.toFixed(2) +
    ' m³ flooded this minute · ' + rate(Math.abs(frame.flow)) + ' L/s ' + (frame.flow < 0 ? 'reverse at pinch' : 'through pinch');
  const errors = Object.entries(run.results).map(([key, result]) => key + ' ' + result.mass[1].toFixed(2) + '%');
  const result = run.results[selected];
  byId('audit').textContent = 'EPA SWMM ' + model.version + ' · ' + model.seconds +
    ' s routing step. Flow continuity errors ' + errors.join(' · ') + '. ' +
    rate(result.otherFlood) + ' m³ flooded at other junctions · ' + rate(result.reversal) +
    ' m³ reversed through the constriction. Tank volume can briefly rise above the spill crest while the weir passes flow.';
  byId('benchmark').textContent = 'Forecast lag · Matched independent → Ghost Pond (junction flooding) · ' +
    run.benchmark.lags.map(([lag, , shared, independent]) =>
      lag + ' min: ' + independent.toFixed(2) + ' → ' + shared.toFixed(2) + ' m³').join(' · ') + '.';
  byId('chapters').querySelectorAll('button').forEach(button =>
    button.setAttribute('aria-pressed', Number(button.dataset.minute) === minute));
  network(frame);
  resultsChart();
}

function selectCase(key) {
  selected = key;
  byId('scores').querySelectorAll('button').forEach(button =>
    button.setAttribute('aria-pressed', button.dataset.case === selected));
  renderWater();
  renderMoment(minute);
}

function stop() {
  clearInterval(timer);
  timer = null;
  byId('play').innerHTML = '<span aria-hidden="true">▶</span>';
  byId('play').setAttribute('aria-label', 'Play timeline');
}

function loadRun(next, replay = false) {
  stop();
  run = next;
  selected = 'C';
  const stages = run.weather.storm === 'two' ?
    [[14,'First peak'],[run.moment,'Release decision'],[54,'Second peak'],[90,'Recovery']] :
    [[10,'Early rain'],[run.moment,'Inspect tanks'],[run.weather.rainEnd,'Rain ends'],[105,'Recovery']];
  const milestones = [...new Map(stages).entries()].sort(([a], [b]) => a - b);
  byId('chapters').innerHTML = milestones.map(([at, label]) =>
    '<button type="button" data-minute="' + at + '">' + label + '</button>').join('');
  byId('run-status').textContent = replay ? 'Reference replay' : '';
  byId('controls').classList.remove('pending');
  weatherChart();
  renderScores();
  renderWater();
  renderMoment(run.moment);
}

byId('controls').addEventListener('input', event => {
  const changed = byId('storm').value !== run.weather.storm || +byId('fill').value !== run.weather.fill ||
    +byId('river').value !== run.weather.river;
  event.currentTarget.classList.toggle('pending', changed);
  byId('run-status').textContent = changed ? 'Load run to apply changes' : '';
});
byId('controls').addEventListener('submit', event => {
  event.preventDefault();
  try {
    loadRun(model.run({storm: byId('storm').value, fill: +byId('fill').value, river: +byId('river').value}));
  } catch (error) {
    byId('run-status').textContent = error.message;
  }
});
byId('scores').addEventListener('click', event => {
  const button = event.target.closest('[data-case]');
  if (button) selectCase(button.dataset.case);
});
byId('independent').addEventListener('change', event => {
  if (!event.target.checked && selected === 'I') selected = 'C';
  renderScores();
  selectCase(selected);
});
time.addEventListener('input', () => { stop(); renderMoment(+time.value); });
byId('chapters').addEventListener('click', event => {
  const button = event.target.closest('[data-minute]');
  if (button) { stop(); renderMoment(+button.dataset.minute); }
});
byId('play').addEventListener('click', () => {
  if (timer) { stop(); return; }
  if (minute === model.duration - 1) renderMoment(0);
  byId('play').innerHTML = '<span aria-hidden="true">Ⅱ</span>';
  byId('play').setAttribute('aria-label', 'Pause timeline');
  timer = setInterval(() => {
    renderMoment(minute + 1);
    if (minute === model.duration - 1) stop();
  }, 220);
});
byId('presentation').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    byId('run-status').textContent = 'Fullscreen unavailable in this browser.';
  }
});
document.addEventListener('fullscreenchange', () => {
  byId('presentation').firstChild.textContent = document.fullscreenElement ? 'Exit fullscreen ' : 'Present ';
});
byId('replay').addEventListener('click', () => {
  byId('controls').reset();
  loadRun(model.run(), true);
});

loadRun(model.run());
new ResizeObserver(() => {
  weatherChart();
  resultsChart();
  network(run.results[selected].trace[minute]);
}).observe(document.querySelector('.workspace'));
