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

test('all 27 saved experiments conserve water and use the decision-time shutoff level', () => {
  assert.equal(model.version, '5.2.4');
  assert.equal(Object.keys(archive.grid).length, 27);
  assert.equal(model.warningMinutes, 90);
  assert.deepEqual(Object.keys(model.warningMm), Object.keys(archive.storms));
  for (const storm of Object.keys(archive.storms)) for (const fill of archive.fills) for (const river of archive.timings) {
    const {results} = model.run({storm,fill,river});
    for (const [policy,result] of Object.entries(results)) {
      assert.equal(result.trace.length,120);
      assert.ok(result.mass.every(error => Math.abs(error) < 1));
      assert.equal(result.reserveDrawdownL,0);
      assert.ok(Math.abs(result.trace.reduce((sum,f) => sum+f.flood,0)-result.flood) < .01);
      for (const f of result.trace) {
        assert.equal(f.decisions.length,policy === 'A' ? 0 : 3);
        for (const d of f.decisions) {
          assert.equal(d.closed,policy === 'I' && f.decisionDepth >= 1.07);
          if (d.closed) assert.equal(d.requested,0);
        }
      }
    }
  }
});

test('replay requires exact inputs and live results must match the request', () => {
  const inputs = {storm:'two',fill:48,river:6};
  assert.throws(() => model.run(inputs),RangeError);
  assert.throws(() => model.run(inputs,{source:'live',inputs:{...inputs,river:0},version:archive.version,
    tieM3:model.tieM3,cases:archive.grid['two/48/0']}),/mismatch/);
  assert.equal(model.run(model.nearest(inputs)).source,'replay');
});

test('stress tests only run live and fall back to the exact warning with direct links', () => {
  assert.throws(() => model.run({storm:'two',fill:48,river:0,warning:0.7,laterals:0}),RangeError);
  assert.throws(() => model.run({storm:'two',fill:48,river:0,warning:1,laterals:0.45}),RangeError);
  assert.equal(model.run({storm:'two',fill:48,river:0,warning:1,laterals:0}).source,'replay');
  assert.deepEqual(model.nearest({storm:'long',fill:60,river:20,warning:1.3,laterals:0.6}),
    {storm:'long',fill:48,river:12,warning:1,laterals:0});
});
