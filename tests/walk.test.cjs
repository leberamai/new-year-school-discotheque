const { before, after, test } = require('node:test')
const { existsSync } = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

let server, browser, page
const errors = []

before(async () => {
  const { preview } = await import('vite')
  server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
  const channel = process.env.BROWSER_CHANNEL ?? (existsSync(chromium.executablePath()) ? undefined : 'chrome')
  browser = await chromium.launch({ channel })
  page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const start = new Date('2026-12-28T18:00:00Z')
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(start.getTime() + 1000))
  page.on('pageerror', error => errors.push(error.message))
  page.on('requestfailed', request => errors.push(request.url()))
  page.on('response', response => {
    if (!response.ok() && response.status() !== 304) errors.push(response.url())
  })
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
})

after(async () => {
  await browser?.close()
  await server?.close()
})

// Sample the displayed frame, including WebGL canvases with a discarded back buffer.
async function frame() {
  const png = await page.screenshot()
  return page.evaluate(async data => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + data
    await image.decode()
    const context = document.createElement('canvas').getContext('2d')
    context.drawImage(image, 0, 0, 80, 45)
    return Array.from(context.getImageData(0, 0, 80, 45).data)
  }, png.toString('base64'))
}

test('the Assembly Hall renders in WebGL 2 at the project URL and after reload', async () => {
  const { port } = server.httpServer.address()
  const response = await page.goto(`http://127.0.0.1:${port}/new-year-school-discotheque/`)
  assert.equal(response.status(), 200)
  for (let visit = 0; visit < 2; visit++) {
    if (visit) await page.reload()
    assert.deepEqual(errors, [])
    assert.ok(await page.evaluate(() => !!document.querySelector('canvas')?.getContext('webgl2')))
    const pixels = await frame()
    assert.ok(new Set(pixels).size > 40, 'expected a detailed, non-blank view')
    assert.deepEqual(errors, [])
  }
})

function difference(a, b) {
  return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length
}

async function enterHall() {
  await page.goto(server.resolvedUrls.local[0])
  await page.mouse.click(100, 360)
  await page.waitForFunction(() => !!document.pointerLockElement)
}

// Advance the browser in small frames, independent of the test machine's GPU speed.
async function walk(key, milliseconds) {
  await page.keyboard.down(key)
  await advance(milliseconds)
  await page.keyboard.up(key)
  return frame()
}

async function advance(milliseconds) {
  for (let ms = milliseconds; ms > 0; ms -= 50) await page.clock.fastForward(Math.min(ms, 50))
}

async function turnTo(x, y = 360) {
  await page.mouse.move(x, y)
  await page.clock.fastForward(50)
}

test('turn from the entrance, walk to the Stage, stop at its steps and return', async () => {
  await enterHall()
  const entrance = await frame()
  const crossing = await walk('w', 2015)
  assert.ok(difference(entrance, crossing) > 10, 'walked into the hall')
  await turnTo(635)
  const facingStage = await frame()
  assert.ok(difference(crossing, facingStage) > 12, 'mouse changes the view')

  // From the turn to the steps in the 25 m hall, walk 4.59 m at 2.4 m/s.
  const returnTime = Math.round(4.59 / 2.4 * 1000)
  const steps = await walk('w', returnTime + 100)
  assert.ok(difference(steps, facingStage) > 6, 'walked forward')
  assert.ok(difference(steps, await walk('w', 400)) < 2, 'cannot walk onto the Stage')
  const back = await walk('s', returnTime)
  assert.ok(difference(back, facingStage) < 4, 'back from the steps')
  const left = await walk('a', 600)
  assert.ok(difference(left, back) > 6, 'strafe left')
  assert.ok(difference(await walk('d', 600), back) < 2, 'strafe right')
  await turnTo(100)
  assert.ok(difference(await walk('s', 2015), entrance) < 4, 'back at the entrance')
  await turnTo(635)
  const wall = await walk('d', 450)
  assert.ok(difference(wall, await walk('d', 400)) < 2, 'stopped inside the hall')
  assert.deepEqual(errors, [])
})

test('the chair row stops a sideways step before the wall but leaves the entrance clear', async () => {
  await enterHall()
  await turnTo(635, 520)
  await walk('s', 1600)
  // From x = 4.83 the chairs stop us at 5.02 m. The wall is another 70 cm away.
  const chairs = await walk('d', 150)
  assert.ok(difference(chairs, await walk('d', 250)) < 1, 'stopped at the chairs')
  const along = await walk('w', 1600)
  assert.ok(difference(chairs, along) > 5, 'walked along the row')
  assert.ok(difference(along, await walk('d', 300)) > 3, 'reached the entrance door')
  assert.deepEqual(errors, [])
})

test('the New Year Tree blocks a direct approach and allows a diagonal step along its edge', async () => {
  await enterHall()
  await turnTo(635, 460)
  await walk('a', 2015)
  const edge = await walk('s', 700)
  assert.ok(difference(edge, await walk('s', 400)) < 1, 'stopped at the tree')
  await page.keyboard.down('s')
  const around = await walk('a', 600)
  await page.keyboard.up('s')
  assert.ok(difference(edge, around) > 4, 'slid around the branches')
  assert.deepEqual(errors, [])
})

test('the rear door is reachable along the side aisle but the handrail blocks a sideways climb', async () => {
  await enterHall()
  await turnTo(635, 480)
  const entrance = await frame()
  const aisle = await walk('s', 6000)
  assert.ok(difference(entrance, aisle) > 8, 'walked past the chairs')
  const rail = await walk('a', 300)
  assert.ok(difference(aisle, rail) > 2, 'approached the rail')
  assert.ok(difference(rail, await walk('a', 400)) < 1, 'stopped beside the Rear Riser')
  assert.ok(difference(rail, await walk('s', 400)) > 2, 'continued along the rail')
  assert.deepEqual(errors, [])
})

test('walk around both sides of the New Year Tree and ease onto the Rear Riser', async () => {
  await enterHall()
  await turnTo(635, 490)
  const entrance = await frame()
  // Pass the tree on the window side, then turn into the central aisle.
  await walk('a', 3250)
  await walk('s', 4250)
  await walk('d', 1250)
  // Stop just after crossing the first edge at z = 8.5 m.
  const firstStep = await walk('s', 550)
  await advance(500)
  const settled = await frame()
  assert.ok(difference(firstStep, settled) > 0.5, 'the camera finishes rising after release')
  await advance(300)
  assert.ok(difference(settled, await frame()) < 0.1, 'the camera comes to rest')
  await walk('s', 1200)
  await advance(500)
  assert.ok(difference(settled, await frame()) > 4, 'reached the top tier')
  await walk('w', 1750)
  await walk('d', 1250)
  await walk('w', 4250)
  const back = await walk('d', 750)
  assert.ok(difference(entrance, back) < 2, 'returned on the door side')
  assert.deepEqual(errors, [])
})
