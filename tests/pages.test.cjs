const { test } = require('node:test')
const assert = require('node:assert/strict')
const { lstatSync, readdirSync } = require('node:fs')

test('the Pages build ships only the game, 20 Students, Music Operator, Crowd Ambience and Three.js license', () => {
  assert.deepEqual(readdirSync('dist').sort(), ['assets', 'index.html', 'three-LICENSE.txt'])
  assert.ok(lstatSync('dist/assets').isDirectory(), 'expected an assets directory')
  const assets = readdirSync('dist/assets')
  assert.equal(assets.length, 24)
  assert.ok(assets.some(name => /^crowd-[\w-]+\.mp3$/.test(name)))
  const students = assets.flatMap(name => /^student_(\d{2})_(?:woman|man)-[\w-]+\.glb$/.exec(name)?.[1] ?? [])
  assert.deepEqual(students.sort(), Array.from({ length: 20 }, (_, i) => String(i + 1).padStart(2, '0')))
  assert.ok(assets.some(name => /^operator-[\w-]+\.glb$/.test(name)))
  assert.ok(assets.some(name => /^index-[\w-]+\.js$/.test(name)))
  assert.ok(assets.some(name => /^index-[\w-]+\.css$/.test(name)))
  for (const path of ['dist/index.html', 'dist/three-LICENSE.txt', ...assets.map(name => `dist/assets/${name}`)]) {
    assert.ok(lstatSync(path).isFile(), `expected a regular file at ${path}`)
  }
})
