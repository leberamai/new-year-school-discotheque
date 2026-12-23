const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readdirSync } = require('node:fs')
const { join } = require('node:path')

test('the Pages build contains only the prototype, its script and the Three.js license', () => {
  assert.deepEqual(readdirSync('dist').sort(), ['assets', 'index.html', 'three-LICENSE.txt'])
  const scripts = readdirSync(join('dist', 'assets'))
  assert.equal(scripts.length, 1, 'expected only the game script in assets')
  assert.match(scripts[0], /^index-[\w-]+\.js$/)
})
