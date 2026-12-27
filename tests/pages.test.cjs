const { test } = require('node:test')
const assert = require('node:assert/strict')
const { lstatSync, readdirSync } = require('node:fs')

test('the Pages build contains only the game page, script, styles, Music Operator and Three.js license', () => {
  assert.deepEqual(readdirSync('dist').sort(), ['assets', 'index.html', 'three-LICENSE.txt'])
  assert.ok(lstatSync('dist/assets').isDirectory(), 'expected an assets directory')
  const assets = readdirSync('dist/assets')
  assert.equal(assets.length, 3)
  assert.ok(assets.some(name => /^operator-[\w-]+\.glb$/.test(name)))
  assert.ok(assets.some(name => /^index-[\w-]+\.js$/.test(name)))
  assert.ok(assets.some(name => /^index-[\w-]+\.css$/.test(name)))
  for (const path of ['dist/index.html', 'dist/three-LICENSE.txt', ...assets.map(name => `dist/assets/${name}`)]) {
    assert.ok(lstatSync(path).isFile(), `expected a regular file at ${path}`)
  }
})
