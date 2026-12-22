const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const createStormLab = require('./model.js');

function readBundle(name) {
  const source = readFileSync(join(__dirname, name), 'utf8');
  return JSON.parse(source.slice(source.indexOf(' = ') + 3).trimEnd().slice(0, -1));
}
const map = readBundle('maitighar.js');
const archive = readBundle('hydraulics.js');
const model = createStormLab(map, archive);

test('each named site uses projected OpenStreetMap footprint geometry', () => {
  assert.equal(map.crs, 'EPSG:32645');
  const outlines = new Set(map.buildings.map(([id]) => id));
  assert.deepEqual(map.sites.map(site => site.roofs.length), [16,11,1]);
  assert.deepEqual(map.sites.map(site => site.area), [7324.14,1999.35,1305.4]);
  for (const site of map.sites) assert.ok(site.roofs.every(id => outlines.has(id)));
  assert.ok(map.roads.length && map.river.length);
});

test('the offline grid contains all 108 SWMM runs with complete solver traces', () => {
  assert.equal(model.version, '5.2.4');
  assert.equal(Object.keys(archive.grid).length, 27);
  for (const storm of Object.keys(archive.storms)) for (const fill of archive.fills) for (const river of archive.timings) {
    const {results} = model.run({storm,fill,river});
    assert.deepEqual(Object.keys(results), ['A','B','C','I']);
    for (const [policy, result] of Object.entries(results)) {
      assert.equal(result.trace.length, 120);
      assert.ok(result.mass.every(error => Math.abs(error) < 1));
      assert.ok(Math.abs(result.trace.reduce((sum, frame) => sum+frame.flood, 0) - result.flood) < .01);
      for (const frame of result.trace) {
        assert.ok(frame.depth >= 0 && frame.flood >= 0);
        assert.equal(frame.decisions.length, policy === 'A' ? 0 : 3);
        if (policy === 'I') assert.ok(frame.decisions.every(d => d.granted === d.requested));
        if (policy === 'C') {
          assert.ok(frame.decisions.reduce((sum, d) => sum+d.granted, 0) <= frame.budget + .03);
        }
      }
    }
  }
});

test('the shared allocator improves the matched grid at every forecast lag', () => {
  const savings = new Map([[0,0],[2,0],[4,0]]);
  for (const storm of Object.keys(archive.storms)) for (const fill of archive.fills) for (const river of archive.timings) {
    const {results, benchmark} = model.run({storm,fill,river});
    assert.deepEqual(benchmark.lags.map(row => row[0]), [0,2,4]);
    for (const [lag, , shared, independent] of benchmark.lags) {
      const delta = independent - shared;
      assert.ok(delta >= -.05, [storm,fill,river,lag].join('/'));
      savings.set(lag, savings.get(lag) + delta);
      if (lag === 2) {
        assert.equal(results.C.flood, shared);
        assert.equal(results.I.flood, independent);
      }
    }
  }
  assert.ok([...savings.values()].every(total => total > 0));
  const {results, moment} = model.run();
  assert.ok(results.C.trace[moment].decisions.some(d => d.granted < d.requested && d.granted > 0));
  assert.ok(results.C.reversal > 0);
  const later = model.run({river:12}).results;
  assert.ok(later.A.flood < results.A.flood);
  assert.throws(() => model.run({fill:47}), RangeError);
});

