const model = createStormLab(Maitighar, HydraulicRuns);
const byId = id => document.getElementById(id);
const rate = value => value.toFixed(1);
const litres = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
const stageLitres = value => litres.format(Math.round(value / 100) * 100);
const colors = { A: '#7e8b83', B: '#b47a3c', I: '#18774f', N: '#ab5035' };
const clock = minute => [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2, '0')).join(':');
const time = byId('time');
let run, selected = 'I', timer, minute = 0;
// Map interaction: what the pointer is over, what was clicked, and where things were drawn last.
let hovered = null, pinned = null, targets = [], sitePolys = [];
// Map view: zoom 1 fits all three sites and the outfall. x/y is the centre in map metres (null = default centre).
let view = {zoom:1, x:null, y:null}, mapFrame = null;
const sameFocus = (a, b) => a?.kind === b?.kind && a?.i === b?.i;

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

const offsets = [0,0,0,0];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
function network(frame, elapsed = 0) {
  const {ctx, width, height} = context('network');
  // Frame the sites and outfall together, retaining street context around them.
  const anchors = [Maitighar.outfall, Maitighar.junction, ...model.tanks.map(tank => tank.anchor)];
  const xs = anchors.map(p => p[0]), ys = anchors.map(p => p[1]);
  const left = Math.min(...xs) - 80, right = Math.max(...xs) + 80;
  const bottom = Math.min(...ys) - 54, top = Math.max(...ys) + 54;
  // `fit` shows everything at zoom 1. The view can then be zoomed and panned around a centre point in metres.
  const fit = Math.min(width / (right-left), height / (top-bottom));
  const scale = fit * view.zoom;
  const cx = view.x ?? (left+right)/2, cy = view.y ?? (top+bottom)/2;
  mapFrame = {width, height, fit, scale, cx, cy};
  const project = ([x,y]) => [width / 2 + (x - cx) * scale, height / 2 - (y - cy) * scale];
  const weight = Math.min(2, Math.sqrt(view.zoom));   // streets get a little wider as you zoom in
  const draw = (points, color, thickness, dash) => line(ctx, points.map(project), color, thickness * weight, dash);
  for (const [,type, road] of Maitighar.roads) {
    const main = type === 'primary' || type === 'secondary';
    if (main) draw(road, '#203b33', 7);
    draw(road, main ? '#537166' : '#29473e', main ? 3.2 : 1.15);
  }
  for (const [,under, river] of Maitighar.river) {
    draw(river, '#173e3a', 7);
    draw(river, '#59b2a9', 2.1, under ? [3,3] : []);
  }
  const siteColors = ['#a0eab0','#79d4b6','#e2c494'];
  const focus = hovered ?? pinned;
  sitePolys = model.tanks.map(() => []);
  for (const [id, roof] of Maitighar.buildings) {
    const points = roof.map(project);
    ctx.beginPath();
    points.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.closePath();
    const site = roofSite.get(id);
    ctx.fillStyle = site === undefined ? '#38574d' : siteColors[site];
    ctx.fill();
    if (site !== undefined) {
      sitePolys[site].push(points);
      if (focus?.kind === 'site' && focus.i === site) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
  }
  const junction = Maitighar.junction;
  const outfall = Maitighar.outfall;
  const drain = frame.flow < 0 ? '#ff9f68' : '#b4f0bb';
  for (const [i, tank] of model.tanks.entries()) {
    const decision = frame.decisions[i];
    const flow = decision ? decision.actual + decision.spill / 60 : frame.roof[i];
    const active = flow > .05;
    offsets[i] = (offsets[i] - flow * elapsed * .45) % 8;
    ctx.lineDashOffset = offsets[i];
    draw([tank.anchor, junction], '#142b25', 4);
    draw([tank.anchor, junction], active ? siteColors[i] : '#79978a', active ? 1.7 : 1.05, [4,4]);
  }
  offsets[3] = (offsets[3] - frame.flow * elapsed * .2) % 9;
  ctx.lineDashOffset = offsets[3];
  draw([junction,outfall], '#122a24', 7);
  draw([junction,outfall], drain, 2.1, [5,4]);

  ctx.lineDashOffset = 0;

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
    const [x,y] = marker(tank.anchor, siteColors[i], 8);
    ctx.font = '700 10px "Instrument Sans", sans-serif';
    ctx.fillStyle = siteColors[i];
    ctx.textAlign = 'center';
    ctx.fillText(i+1, x, y+3);
  }
  if (frame.flood > 0) {
    const [x,y] = project(junction);
    ctx.beginPath();
    const pulse = timer && !reduceMotion.matches ? Math.sin(performance.now()/190) : 0;
    ctx.arc(x,y,9 + Math.min(18, Math.sqrt(frame.flood)*5) + pulse,0,Math.PI*2);
    ctx.fillStyle = '#ffa06255';
    ctx.fill();
  }
  const [jx,jy] = marker(junction, drain, 5);
  const [ox,oy] = marker(outfall, '#77d5ca', 5);
  targets = [
    ...model.tanks.map((tank, i) => ({focus:{kind:'site', i}, at:project(tank.anchor), r:15})),
    {focus:{kind:'junction'}, at:[jx,jy], r:14},
    {focus:{kind:'outfall'}, at:[ox,oy], r:14},
  ];
  const ring = targets.find(t => sameFocus(t.focus, focus));
  if (ring) {
    ctx.beginPath();
    ctx.arc(...ring.at, ring.r - 2, 0, Math.PI*2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.textAlign = 'left';
  ctx.font = '650 12px "Instrument Sans", sans-serif';
  label('Maitighar', jx+8,jy+4);
  label('Tukucha', ox+7,oy+4,'#84dacf');
  ctx.font = '600 11px "Instrument Sans", sans-serif';
  label('N ↑',10,16);
  if (frame.flow < 0) label('BACKFLOW ↗', Math.min(width-72,Math.max(4,(jx+ox)/2-28)),(jy+oy)/2-8,'#ffae80');
  // Pick a round distance that gives a scale bar of a sensible length at this zoom.
  const metres = [10, 20, 50, 100, 200, 500].find(m => m * scale >= 55) ?? 500;
  const bar = metres * scale;
  ctx.textAlign = 'right';
  label(metres + ' m', width-10, height-21);
  line(ctx, [[width-10-bar,height-15],[width-10,height-15]], '#bcdecc', 1.4);
}

function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i], [xj, yj] = points[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function hitTest(x, y) {
  const near = targets.find(t => Math.hypot(x - t.at[0], y - t.at[1]) <= t.r);
  if (near) return near.focus;
  const site = sitePolys.findIndex(polys => polys.some(points => insidePolygon(x, y, points)));
  return site < 0 ? null : {kind:'site', i:site};
}

function renderReadout() {
  const box = byId('map-readout');
  const focus = hovered ?? pinned;
  const target = targets.find(t => sameFocus(t.focus, focus));
  if (!target) { box.hidden = true; return; }
  const frame = run.results[selected].trace[minute];
  const flowLabel = frame.flow < 0 ? 'Backflow at 600 mm pinch' : 'Through 600 mm pinch';
  let title, rows, note = '';
  if (focus.kind === 'site') {
    const tank = model.tanks[focus.i], d = frame.decisions[focus.i];
    title = tank.name;
    rows = [['Roof (OpenStreetMap)', litres.format(tank.area) + ' m²'], ['Roof runoff', rate(frame.roof[focus.i]) + ' L/s']];
    if (d) {
      rows.push(['Water in tank', litres.format(d.volume) + ' L · ' + Math.round(100 * d.volume / tank.capacity) + '%'],
        ['Valve flow', rate(d.actual) + ' L/s']);
      note = tankState(d) + ': ' + d.reason;
    } else note = 'Ordinary drainage: no tank, the roof drains straight to the junction.';
  } else if (focus.kind === 'junction') {
    title = 'Maitighar junction';
    rows = [['Water depth', frame.decisionDepth.toFixed(2) + ' m (road at 1.20 m)'], ['Flow coming in', rate(frame.inflow) + ' L/s'],
      [flowLabel, rate(Math.abs(frame.flow)) + ' L/s'], ['Runoff from the streets', rate(frame.background) + ' L/s'],
      ['Overflow this minute', frame.flood.toFixed(2) + ' m³']];
  } else {
    title = 'Tukucha outfall';
    rows = [['River level', frame.stage.toFixed(2) + ' m'], [flowLabel, rate(Math.abs(frame.flow)) + ' L/s']];
    note = frame.flow < 0 ? 'The river is pushing water back up the drain.' : 'The drain is emptying into the river.';
  }
  box.innerHTML = '<b>' + title + '</b><dl>' + rows.map(([k, v]) => '<dt>' + k + '</dt><dd>' + v + '</dd>').join('') +
    '</dl>' + (note ? '<p>' + note + '</p>' : '');
  box.hidden = false;
  const area = box.parentElement.getBoundingClientRect();
  const [x, y] = target.at;
  let left = x + target.r + 6;
  if (left + box.offsetWidth > area.width - 6) left = Math.max(6, x - target.r - 6 - box.offsetWidth);
  box.style.left = left + 'px';
  box.style.top = Math.min(Math.max(6, y - box.offsetHeight / 2), area.height - box.offsetHeight - 6) + 'px';
}

function redrawMap() {
  network(run.results[selected].trace[minute]);
  renderReadout();
  byId('tanks').querySelectorAll('[data-site]').forEach(row =>
    row.setAttribute('aria-pressed', pinned?.kind === 'site' && pinned.i === +row.dataset.site));
}

// Side view of the drain at this minute: the Maitighar manhole, the 600 mm pinch and the Tukucha.
// Heights are real elevations from the model (junction floor 0.55 m, road 1.20 m above it, outfall floor 0.05 m).
function profile(frame) {
  const {ctx, width, height} = context('profile');
  const invert = .55, road = invert + 1.2, shutoff = invert + 1.07, outfall = .05, pipe = .6;
  const y = e => 5 + (2.05 - e) / 2.1 * (height - 10);
  const manLeft = 62, manRight = 90, pipeEnd = width - 78, riverRight = width - 8;
  const level = invert + Math.min(1.2, frame.decisionDepth);
  const back = frame.flow < 0, flowColor = back ? '#d9622b' : '#18774f';
  ctx.font = '600 10px "Instrument Sans", sans-serif';
  ctx.textBaseline = 'middle';

  // Road surface over the drain, and overflow spreading onto it.
  line(ctx, [[manLeft - 10, y(road)], [pipeEnd + 6, y(road)]], '#9aa79e', 1.4);
  if (frame.flood > 0) {
    ctx.fillStyle = '#f0a066';
    ctx.fillRect(manLeft - 12, y(road) - 4, manRight - manLeft + 24, 4);
  }
  // Manhole with its water.
  ctx.fillStyle = '#e6ece3';
  ctx.fillRect(manLeft, y(road), manRight - manLeft, y(invert) - y(road));
  ctx.fillStyle = level >= shutoff ? '#3f8f78' : '#6fb59c';
  ctx.fillRect(manLeft, y(level), manRight - manLeft, y(invert) - y(level));
  ctx.strokeStyle = '#7d8c83';
  ctx.lineWidth = 1;
  ctx.strokeRect(manLeft, y(road), manRight - manLeft, y(invert) - y(road));
  line(ctx, [[manLeft - 6, y(shutoff)], [manRight + 6, y(shutoff)]], '#d9a320', 1.6, [3, 2]);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9a7412';
  ctx.fillText('shutoff', manLeft - 9, y(shutoff));
  ctx.fillStyle = '#56655c';
  ctx.fillText('Maitighar', manLeft - 9, y(invert + .3));

  // The 600 mm pinch, sloping down to the river, with the flow direction through it.
  const pipePoints = [[manRight, y(invert + pipe)], [pipeEnd, y(outfall + pipe)], [pipeEnd, y(outfall)], [manRight, y(invert)]];
  ctx.beginPath();
  pipePoints.forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
  ctx.closePath();
  ctx.fillStyle = Math.abs(frame.flow) > 1 ? (back ? '#f6d8c6' : '#d5ebdf') : '#eef2ec';
  ctx.fill();
  ctx.strokeStyle = '#7d8c83';
  ctx.stroke();
  const from = manRight + 14, to = pipeEnd - 14, arrowY = (y(invert + pipe / 2) + y(outfall + pipe / 2)) / 2;
  if (Math.abs(frame.flow) > 1) {
    const [tail, head] = back ? [to, from] : [from, to];
    line(ctx, [[tail, arrowY], [head, arrowY]], flowColor, 2);
    const dir = back ? 1 : -1;
    line(ctx, [[head + dir * 6, arrowY - 4], [head, arrowY], [head + dir * 6, arrowY + 4]], flowColor, 2);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = flowColor;
  // Sits in the gap between the road and the top of the pipe, clear of the river label.
  const pipeTopMid = invert / 2 + outfall / 2 + pipe;
  ctx.fillText((back ? 'backflow ' : '600 mm pinch ') + rate(Math.abs(frame.flow)) + ' L/s',
    (manRight + pipeEnd) / 2, (y(road) + y(pipeTopMid)) / 2);

  // The Tukucha at the outfall.
  ctx.fillStyle = '#e6ece3';
  ctx.fillRect(pipeEnd, y(road), riverRight - pipeEnd, y(outfall) - y(road));
  ctx.fillStyle = '#59b2a9';
  ctx.fillRect(pipeEnd, y(frame.stage), riverRight - pipeEnd, y(outfall) - y(frame.stage));
  ctx.fillStyle = '#245f59';
  ctx.fillText('Tukucha ' + frame.stage.toFixed(2) + ' m', (pipeEnd + riverRight) / 2, y(road) - 7);
  ctx.textBaseline = 'alphabetic';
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
  const stageMax = Math.max(1.8, ...inputs.map(f => f.stage * 1.15));
  line(ctx, inputs.map((frame, i) => [i * width / (inputs.length - 1), height - frame.stage / stageMax * height]), '#d4e9d4', 1.15);
}

function resultsChart() {
  const {ctx, width, height} = context('results-chart');
  const visible = ['A','B','N','I'];
  const peak = Math.max(1, ...Object.values(run.results).map(result => result.flood));
  // Smallest round step that covers the peak in at most four gridlines.
  const step = [1,2,5,10,20,25,50,100,200,250,500].find(s => s * 4 >= peak) ?? Math.ceil(peak / 4);
  const ticks = Math.ceil(peak / step);
  const top = step * ticks;
  const x = elapsed => 34 + elapsed / model.duration * (width - 44);
  const y = value => height - 15 - value / top * (height - 24);
  ctx.font = '500 12px "Instrument Sans", sans-serif';
  ctx.fillStyle = '#59685e';
  ctx.textAlign = 'left';
  for (let i = 0; i <= ticks; i++) {
    const volume = step * i;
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
      colors[key], key === selected ? 2.5 : 1.6, key === 'N' ? [4,3] : []);
    ctx.beginPath();
    ctx.arc(cursor, y(trace[minute].cumulative), key === selected ? 3.4 : 2, 0, Math.PI * 2);
    ctx.fillStyle = colors[key];
    ctx.fill();
  }
}

function renderScores() {
  byId('scores').innerHTML = Object.keys(model.cases).map(key =>
    '<button class="score" type="button" data-case="' + key + '" aria-pressed="' + (key === selected) + '">' +
    '<span class="swatch" style="background:' + colors[key] + '"></span><span>' + model.cases[key] +
    '</span><strong>' + run.results[key].flood.toFixed(1) + ' m³</strong></button>').join('');
  const delta = run.results.N.flood - run.results.I.flood;
  byId('difference').textContent = Math.abs(delta) <= model.tieM3 + 1e-9 ? 'Within the 100 L tie band' :
    stageLitres(Math.abs(delta)*1000) + ' L ' + (delta > 0 ? 'avoided by shutoff' : 'added by shutoff');
  byId('exact-scores').textContent = Object.entries(model.cases).map(([key,name]) =>
    name + ' ' + run.results[key].flood.toFixed(2) + ' m³').join(' · ') +
    '. Off minus on: ' + delta.toFixed(2) + ' m³.';
}

function renderWater() {
  const result = run.results[selected];
  const spill = result.trace.reduce((sum,f) => sum + f.decisions.reduce((n,d) => n+d.spill,0),0);
  const L = value => litres.format(value) + ' L';
  byId('audit').textContent = model.cases[selected] + ': ' + result.flood.toFixed(2) + ' m³ junction overflow (' +
    (result.flood/10).toFixed(1) + ' tanker loads of 10,000 L), ' + result.otherFlood.toFixed(2) +
    ' m³ at other junctions, ' + L(spill) + ' of tank spill routed into the drain. ' +
    (selected === 'A' ? '' : L(result.rainEndStorage) + ' stored when rain ends, ' + L(result.retained) + ' held at minute ' +
    model.duration + ', ' + L(result.headroom) + ' of space ready for the next storm and ' + L(result.reserve) + ' of host reserve kept. ') +
    result.reversal.toFixed(2) + ' m³ of reverse flow at the pinch. ' +
    'Runoff / routing continuity errors ' + result.mass.map(e => e.toFixed(2) + '%').join(' / ') + '.' +
    (selected === 'A' ? '' : ' Host reserve drawdown: ' + L(result.reserveDrawdownL) + '.');
}

function tankState(decision) {
  if (!decision) return 'BYPASS';
  if (decision.spill >= .5) return 'SPILL';
  return decision.actual < .05 ? 'HOLD' : 'RELEASE';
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
  byId('budget').textContent = frame.decisionDepth.toFixed(2) + ' m';
  const space = frame.decisions.reduce((sum,d,i) => sum + Math.max(0,model.tanks[i].capacity-d.volume),0);
  const protectedWater = frame.decisions.reduce((sum,d,i) => sum + Math.min(model.tanks[i].reserve,d.volume),0);
  byId('storage-summary').textContent = selected === 'A' ? 'Roofs drain directly to the junction.' :
    stageLitres(space) + ' L available · ' + stageLitres(protectedWater) + ' L below the gold reserve line';
  byId('storage-evidence').textContent = selected === 'A' ? 'This case bypasses the tanks.' :
    litres.format(space) + ' L of space and ' + litres.format(protectedWater) + ' L below the valve sills at decision time.';
  byId('tanks').innerHTML = model.tanks.map((tank,i) => {
    const d = frame.decisions[i];
    const state = tankState(d);
    const fill = d ? Math.min(100,Math.round(100 * d.volume / tank.capacity)) : 0;
    return '<div class="tank" role="button" tabindex="0" data-site="' + i + '" aria-pressed="' +
      (pinned?.kind === 'site' && pinned.i === i) + '" data-state="' + state + '"><span class="vessel" aria-hidden="true" style="--sill:' +
      (100*tank.reserve/tank.capacity) + '%"><i style="height:' + fill + '%"></i></span><b>' + tank.name +
      '</b><strong>' + (d ? fill + '%' : '—') + '</strong><span class="tank-state">' + state + '</span></div>';
  }).join('');
  byId('outlets').innerHTML = model.tanks.map((tank,i) => {
    const d = frame.decisions[i];
    const reason = d ? d.reason + (d.spill > 0 ? ' · ' + d.spill.toFixed(2) + ' L spilled' : '') : 'Roof bypass';
    return '<tr><th scope="row">' + tank.name + '<small>' + reason + '</small></th><td>' + tank.area.toFixed(2) +
      ' m²</td><td>' + (d ? d.requested.toFixed(2) + ' L/s' : '—') + '</td><td>' +
      (d ? d.actual.toFixed(2) + ' L/s' : '—') + '</td></tr>';
  }).join('');
  byId('decision-note').textContent = model.cases[selected] + ' · minute ' + minute + '. Junction depth ' +
    frame.decisionDepth.toFixed(2) + ' m at decision, ' + frame.depth.toFixed(2) + ' m at minute end. ' +
    frame.flood.toFixed(2) + ' m³ flooded this minute · ' + rate(Math.abs(frame.flow)) +
    ' L/s ' + (frame.flow < 0 ? 'reverse at pinch' : 'through pinch');
  byId('chapters').querySelectorAll('button').forEach(button =>
    button.setAttribute('aria-pressed', Number(button.dataset.minute) === minute));
  network(frame);
  renderReadout();
  profile(frame);
  resultsChart();
}

function syncPolicySwitch() {
  for (const button of document.querySelectorAll('[data-policy]')) {
    button.setAttribute('aria-pressed', button.dataset.policy === selected);
  }
}
document.querySelector('.policy-switch').addEventListener('click', event => {
  const button = event.target.closest('[data-policy]');
  if (button) selectCase(button.dataset.policy);
});

function selectCase(key) {
  selected = key;
  syncPolicySwitch();
  byId('scores').querySelectorAll('button').forEach(button =>
    button.setAttribute('aria-pressed', button.dataset.case === selected));
  renderWater();
  renderMoment(minute);
}

let animation;
function stop() {
  cancelAnimationFrame(animation);
  clearInterval(timer);
  timer = null;
  byId('play').innerHTML = '<span aria-hidden="true">▶</span>';
  byId('play').setAttribute('aria-label', 'Play timeline');
}

function describe({storm, fill, river, warning = 1, laterals = 0}) {
  const names = {two:'Two-peak monsoon',long:'Sustained monsoon',light:'Passing shower'};
  const warned = (model.warningMm[storm] * warning).toFixed(1);
  return names[storm] + ' · ' + fill + '% fill · river ' + (river > 0 ? '+' : '') + river + ' min · warning ' +
    warned + ' mm in ' + model.warningMinutes + ' min' +
    (warning < 1 ? ' (30% too low)' : warning > 1 ? ' (30% too high)' : '') +
    (laterals ? ' · ' + laterals.toFixed(2) + ' m pipes to the junction' : '');
}

function loadRun(next, opening = false) {
  stop();
  run = next;
  selected = 'I';
  if (document.body.classList.contains('editing-storm')) {
    document.body.classList.remove('editing-storm');
    byId('stage-settings').setAttribute('aria-expanded','false');
    byId('stage-settings').focus();
  }
  syncPolicySwitch();
  const frames = run.weather.inputs;
  const stages = run.weather.storm === 'two' ? [[14,'First peak'],[54,'Second peak']] : [[0,'Start']];
  const reverse = frames.find(f => f.flow < 0);
  if (reverse) stages.push([reverse.minute,'Backflow']);
  if (run.closure != null) stages.push([run.closure,'Shutoff']);
  stages.push([run.weather.rainEnd,'Rain ends']);
  const recovery = frames.find(f => f.minute >= run.weather.rainEnd && f.decisions.some(d => d.recovering));
  if (recovery) stages.push([recovery.minute,'Recovery']);
  const milestones = new Map();
  for (const [at,label] of stages) milestones.set(at,[...(milestones.get(at) || []),label]);
  byId('chapters').innerHTML = [...milestones].sort(([a],[b]) => a-b).map(([at,labels]) =>
    '<button type="button" data-minute="' + at + '">' + labels.join(' / ') + '</button>').join('');
  byId('source').textContent = run.source === 'live' ? 'LIVE SWMM ' + model.version + ' · ' + run.computeMs + ' ms' : 'SAVED OFFLINE REPLAY';
  byId('source').dataset.mode = run.source;
  byId('input-echo').textContent = describe(run.weather);
  byId('nearest').hidden = true;
  byId('run-status').textContent = '';
  weatherChart();
  renderScores();
  renderWater();
  renderMoment(opening ? 0 : run.moment);
}

function controlInputs() {
  return {storm:byId('storm').value, fill:byId('fill').valueAsNumber, river:byId('river').valueAsNumber,
    warning:Number(byId('warning').value), laterals:Number(byId('laterals').value)};
}

let pendingReplay;
byId('controls').addEventListener('input', () => {
  byId('nearest').hidden = true;
  byId('run-status').textContent = 'Run to apply these inputs';
});
byId('controls').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  if (form.dataset.busy) return;
  const inputs = controlInputs();
  const controls = [...form.elements,byId('replay')];
  form.dataset.busy = 'true';
  controls.forEach(el => el.disabled = true);
  byId('nearest').hidden = true;
  byId('run-status').textContent = 'Solving…';
  let fallback = '';
  try {
    if (/^https?:$/.test(location.protocol)) {
      try {
        const response = await fetch('/api/run', {method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify(inputs),signal:AbortSignal.timeout(8000)});
        if (!response.ok) {
          const problem = await response.json().catch(() => ({}));
          throw Error(problem.error || 'Live solve unavailable.');
        }
        loadRun(model.run(inputs, await response.json()));
        return;
      } catch (error) { fallback = (error.name === 'Error' ? error.message : 'Live solve unavailable.') + ' '; }
    }
    try {
      loadRun(model.run(inputs));
      byId('run-status').textContent = fallback;
    } catch {
      pendingReplay = model.nearest(inputs);
      const stressTest = inputs.warning !== 1 || inputs.laterals !== 0;
      byId('run-status').textContent = fallback + (stressTest ? 'Stress tests need the live solver. ' : 'No exact replay. ') +
        'Previous run displayed.';
      byId('nearest').textContent = 'Replay ' + describe(pendingReplay);
      byId('nearest').hidden = false;
    }
  } finally {
    controls.forEach(el => el.disabled = false);
    delete form.dataset.busy;
  }
});
byId('nearest').addEventListener('click', () => {
  for (const [key,value] of Object.entries(pendingReplay)) byId(key).value = value;
  loadRun(model.run(pendingReplay));
});
byId('scores').addEventListener('click', event => {
  const button = event.target.closest('[data-case]');
  if (button) selectCase(button.dataset.case);
});
time.addEventListener('input', () => { stop(); renderMoment(+time.value); });

// Hover a site, the junction or the outfall for live numbers. Click to keep the readout open.
const mapCanvas = byId('network');
const mapPoint = event => {
  const box = mapCanvas.getBoundingClientRect();
  return hitTest(event.clientX - box.left, event.clientY - box.top);
};
const localPoint = event => {
  const box = mapCanvas.getBoundingClientRect();
  return [event.clientX - box.left, event.clientY - box.top];
};

// Zoom by `factor`, keeping the spot under (px, py) fixed on screen.
function zoomAt(px, py, factor) {
  const {width, height, fit, scale, cx, cy} = mapFrame;
  const zoom = Math.min(12, Math.max(.8, view.zoom * factor));
  const wx = cx + (px - width/2) / scale, wy = cy - (py - height/2) / scale;
  view = {zoom, x: wx - (px - width/2) / (fit * zoom), y: wy + (py - height/2) / (fit * zoom)};
  keepInBounds();
  redrawMap();
}
function panBy(dx, dy) {
  view.x = mapFrame.cx - dx / mapFrame.scale;
  view.y = mapFrame.cy + dy / mapFrame.scale;
  keepInBounds();
  redrawMap();
}
// Don't let the centre wander off the mapped area.
function keepInBounds() {
  const [x0, y0, x1, y1] = Maitighar.bounds;
  view.x = Math.min(x1, Math.max(x0, view.x));
  view.y = Math.min(y1, Math.max(y0, view.y));
}

const pointers = new Map();
let pinchDistance = null, dragged = false;
mapCanvas.addEventListener('wheel', event => {
  event.preventDefault();
  zoomAt(...localPoint(event), Math.exp(-event.deltaY * .0015));
}, {passive:false});
mapCanvas.addEventListener('pointerdown', event => {
  pointers.set(event.pointerId, localPoint(event));
  mapCanvas.setPointerCapture(event.pointerId);
  if (pointers.size === 1) dragged = false;
  if (pointers.size === 2) {
    const [[ax, ay], [bx, by]] = pointers.values();
    pinchDistance = Math.hypot(ax - bx, ay - by);
  }
});
mapCanvas.addEventListener('pointermove', event => {
  if (pointers.has(event.pointerId)) {
    const [x, y] = localPoint(event), [lastX, lastY] = pointers.get(event.pointerId);
    pointers.set(event.pointerId, [x, y]);
    if (pointers.size === 2) {
      // Two fingers: zoom around the point between them.
      const [[ax, ay], [bx, by]] = pointers.values();
      const distance = Math.hypot(ax - bx, ay - by);
      zoomAt((ax + bx) / 2, (ay + by) / 2, distance / pinchDistance);
      pinchDistance = distance;
      dragged = true;
    } else if (dragged || Math.hypot(x - lastX, y - lastY) > 3) {
      dragged = true;
      mapCanvas.classList.add('dragging');
      panBy(x - lastX, y - lastY);
    } else {
      pointers.set(event.pointerId, [lastX, lastY]);   // ignore tiny wobbles so a click stays a click
    }
    return;
  }
  const hit = mapPoint(event);
  mapCanvas.style.cursor = hit ? 'pointer' : '';
  if (!sameFocus(hit, hovered)) { hovered = hit; redrawMap(); }
});
function releasePointer(event) {
  pointers.delete(event.pointerId);
  if (pointers.size < 2) pinchDistance = null;
  if (!pointers.size) mapCanvas.classList.remove('dragging');
}
mapCanvas.addEventListener('pointerup', releasePointer);
mapCanvas.addEventListener('pointercancel', releasePointer);
mapCanvas.addEventListener('pointerleave', () => { if (!pointers.size) { hovered = null; redrawMap(); } });
mapCanvas.addEventListener('click', event => {
  if (dragged) { dragged = false; return; }   // the end of a drag isn't a click
  const hit = mapPoint(event);
  pinned = hit && !sameFocus(hit, pinned) ? hit : null;
  redrawMap();
});
byId('zoom-in').addEventListener('click', () => zoomAt(mapFrame.width / 2, mapFrame.height / 2, 1.6));
byId('zoom-out').addEventListener('click', () => zoomAt(mapFrame.width / 2, mapFrame.height / 2, 1 / 1.6));
byId('zoom-reset').addEventListener('click', () => { view = {zoom:1, x:null, y:null}; redrawMap(); });
function pinTankRow(event) {
  const row = event.target.closest('[data-site]');
  if (!row || (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  const focus = {kind:'site', i:+row.dataset.site};
  pinned = sameFocus(focus, pinned) ? null : focus;
  redrawMap();
}
byId('tanks').addEventListener('click', pinTankRow);
byId('tanks').addEventListener('keydown', pinTankRow);

// Click or drag along the overflow chart to jump to that minute.
const resultsCanvas = byId('results-chart');
function scrubTo(event) {
  const box = resultsCanvas.getBoundingClientRect();
  stop();
  renderMoment(Math.round((event.clientX - box.left - 34) / (box.width - 44) * model.duration) - 1);
}
resultsCanvas.addEventListener('pointerdown', event => { resultsCanvas.setPointerCapture(event.pointerId); scrubTo(event); });
resultsCanvas.addEventListener('pointermove', event => { if (event.buttons & 1) scrubTo(event); });
byId('chapters').addEventListener('click', event => {
  const button = event.target.closest('[data-minute]');
  if (button) { stop(); renderMoment(+button.dataset.minute); }
});
byId('play').addEventListener('click', () => {
  if (timer) { stop(); return; }
  if (minute === model.duration - 1) renderMoment(0);
  byId('play').innerHTML = '<span aria-hidden="true">Ⅱ</span>';
  byId('play').setAttribute('aria-label', 'Pause timeline');
  if (!reduceMotion.matches) {
    let last = performance.now();
    function animate(now) {
      if (!timer) return;
      network(run.results[selected].trace[minute], Math.min(.1,(now-last)/1000));
      last = now;
      animation = requestAnimationFrame(animate);
    }
    animation = requestAnimationFrame(animate);
  }
  timer = setInterval(() => {
    renderMoment(minute + 1);
    if (minute === model.duration - 1) stop();
  }, 220);
});
function setStage(active) {
  document.body.classList.toggle('presenting',active);
  document.body.classList.remove('editing-storm');
  byId('stage-settings').setAttribute('aria-expanded','false');
  (active ? byId('exit-stage') : byId('presentation')).focus({preventScroll:true});
  window.scrollTo(0,0);
}
byId('presentation').addEventListener('click', () => {
  setStage(true);
  document.documentElement.requestFullscreen?.().catch(() => {}); // Stage layout also works in a window.
});
function exitStage() {
  setStage(false);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
byId('exit-stage').addEventListener('click',exitStage);
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && document.body.classList.contains('presenting')) setStage(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && document.body.classList.contains('presenting')) exitStage();
});
byId('stage-settings').addEventListener('click', () => {
  const open = document.body.classList.toggle('editing-storm');
  byId('stage-settings').setAttribute('aria-expanded',String(open));
  if (open) byId('storm').focus();
});
byId('replay').addEventListener('click', () => {
  byId('controls').reset();
  loadRun(model.run(), true);
});

loadRun(model.run(), true);
function redrawCharts() {
  weatherChart();
  resultsChart();
  network(run.results[selected].trace[minute]);
  renderReadout();
  profile(run.results[selected].trace[minute]);
}
new ResizeObserver(redrawCharts).observe(document.querySelector('.workspace'));
document.fonts.ready.then(redrawCharts);
