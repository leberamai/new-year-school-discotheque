const { test } = require('node:test')
const assert = require('node:assert/strict')
const { lstatSync, readdirSync } = require('node:fs')

test('the Pages build contains only the prototype, its script and the Three.js license', () => {
  assert.deepEqual(readdirSync('dist').sort(), ['assets', 'index.html', 'three-LICENSE.txt'])
  assert.ok(lstatSync('dist/assets').isDirectory(), 'expected an assets directory')
  const scripts = readdirSync('dist/assets')
  assert.equal(scripts.length, 1, 'expected only the game script in assets')
  assert.match(scripts[0], /^index-[\w-]+\.js$/)
  for (const path of ['dist/index.html', 'dist/three-LICENSE.txt', `dist/assets/${scripts[0]}`]) {
    assert.ok(lstatSync(path).isFile(), `expected a regular file at ${path}`)
  }
})
