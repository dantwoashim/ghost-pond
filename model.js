function createStormLab(map, archive) {
  const tanks = map.sites;
  const cases = { I: 'Shutoff on', N: 'Shutoff off', B: 'Passive tanks', A: 'Ordinary drainage' };
  const reasons = {
    0: 'Making room for the warned rain', 1: 'Rain has stopped and the warning has expired. Restoring storage',
    2: 'Drain reached the 1.07 m shutoff level', 3: 'Water is at or below the host reserve',
    4: 'Enough empty space for the warned rain', 7: 'Fixed gravity opening',
    8: 'Insufficient forward head across the outlet',
  };
  const version = String(archive.version).replace(/^(\d)(\d)(\d\d\d)$/, (_, a,b,c) => [a,b,+c].join('.'));
  const capacity = tanks.reduce((sum,t) => sum+t.capacity, 0);

  function rainAt(points, minute) {
    const i = points.findIndex(([at]) => at >= minute);
    if (i <= 0) return i === 0 ? points[0][1] : points.at(-1)[1];
    const [start, low] = points[i-1], [end, high] = points[i];
    return Math.max(0, low + (high-low)*(minute-start)/(end-start));
  }

  function run(inputs = {storm:'two', fill:48, river:0}, live = null) {
    const {storm, fill, river, warning = 1, laterals = 0} = inputs;
    if (live && (live.source !== 'live' || live.version !== archive.version || live.tieM3 !== archive.tieM3 ||
        Object.keys(inputs).some(k => live.inputs?.[k] !== inputs[k]))) throw Error('Live run input or version mismatch.');
    // Saved replays all use the exact warning and direct drain links. The stress tests need the live solver.
    if (!live && (warning !== 1 || laterals !== 0)) throw RangeError('Stress tests need the live solver.');
    const data = live ? live.cases : archive.grid[[storm,fill,river].join('/')];
    if (!data) throw RangeError('This combination has no saved replay.');
    const rain = archive.storms[storm];
    const results = {};
    for (const key of Object.keys(cases)) {
      const item = data[key];
      results[key] = {...item, headroom: key === 'A' ? 0 : Math.max(0,capacity-item.retained),
        trace: item.trace.map(([stage,depth,flood,cumulative,inflow,flow,decisionDepth,background,rows,roof], minute) => ({
          minute, stage, depth, flood, cumulative, inflow, flow, decisionDepth, background, roof, rain:rainAt(rain,minute),
          decisions: rows.map(([volume,requested,actual,spill,reason]) => ({
            volume, requested, actual, spill, reason: reasons[reason], closed:reason === 2, recovering:reason === 1,
          })),
        })),
      };
    }
    const frames = results.I.trace;
    const stop = frames.find(f => f.decisions[0].closed && results.N.trace[f.minute].decisions.some(d => d.actual > .05));
    const peak = rain.reduce((a,b) => b[1] > a[1] ? b : a)[0];
    return {results, weather:{...inputs, warning, laterals, inputs:frames, rainEnd:rain.at(-1)[0]}, moment:stop?.minute ?? peak,
      closure:stop?.minute, source:live ? 'live' : 'replay', computeMs:live?.computeMs};
  }
  function nearest({storm, fill, river}) {
    const closest = (target, values) => values.reduce((a,b) => Math.abs(b-target) < Math.abs(a-target) ? b : a);
    return {storm, fill:closest(fill,archive.fills), river:closest(river,archive.timings), warning:1, laterals:0};
  }
  return {run, nearest, tanks, cases, duration:120, version, seconds:archive.seconds, tieM3:archive.tieM3,
    warningMinutes:archive.warningMinutes, warningMm:archive.warningMm};
}
if (typeof module !== 'undefined') module.exports = createStormLab;

