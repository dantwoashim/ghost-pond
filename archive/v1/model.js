function createStormLab(map, archive) {
  const tanks = map.sites;
  const cases = { A: 'Ordinary drainage', B: 'Passive tanks', C: 'Ghost Pond', I: 'Independent control' };
  const reasons = [
    'Making room for forecast rain', 'Restoring storm storage', 'Junction water level near the rim',
    'Owner reserve protected', 'Room for forecast rain', 'Sharing the remaining drain allowance',
    'Shared drain allowance exhausted', 'Fixed gravity outlet', 'No forward head at the outlet',
  ];
  const duration = 120;
  const version = String(archive.version).replace(/^(\d)(\d)(\d\d\d)$/, (_, major, minor, patch) =>
    major + '.' + minor + '.' + Number(patch));
  const capacity = tanks.reduce((total, tank) => total + tank.capacity, 0);

  function rainAt(points, minute) {
    const i = points.findIndex(([time]) => time >= minute);
    if (i <= 0) return i === 0 ? points[0][1] : points.at(-1)[1];
    const [start, low] = points[i - 1];
    const [end, high] = points[i];
    return low + (high - low) * (minute - start) / (end - start);
  }

  function run({storm = 'two', fill = 48, river = 0} = {}) {
    const key = [storm,fill,river].join('/');
    const cache = archive.grid[key];
    if (!cache) throw new RangeError('Choose a storm, fill and river timing from the SWMM library.');
    const rain = archive.storms[storm];
    const results = Object.fromEntries(Object.entries(cache).map(([key, item]) => [key, {
      ...item, headroom: key === 'A' ? 0 : Math.max(0, capacity - item.retained),
      trace: item.trace.map(([stage,depth,flood,cumulative,inflow,flow,budget,background,rows,roof], minute) => ({
        minute, stage, depth, flood, cumulative, inflow, flow, budget, background, roof,
        rain: rainAt(rain, minute),
        decisions: rows.map(([volume,requested,granted,actual,spill,reason]) => ({
          volume, requested, granted, actual, spill, reason: reasons[reason],
        })),
      })),
    }]));
    const moment = results.C.trace.find(frame => frame.minute > 22 &&
      frame.decisions.some(tank => tank.granted > .5 && tank.granted < tank.requested - .5))?.minute
      ?? (storm === 'two' ? 43 : storm === 'long' ? 44 : 17);
    const inputs = results.C.trace;
    return {results, benchmark: archive.comparisons[key],
      weather: {storm, fill, river, inputs, rainEnd: rain.at(-1)[0]}, moment};
  }

  return {run, tanks, cases, duration, version, seconds: archive.seconds};
}

if (typeof module !== 'undefined') module.exports = createStormLab;

