const { before, after, afterEach, test: register } = require('node:test')
const { existsSync, readFileSync } = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')

// Node's --test-shard divides files. These scenarios share browser setup in one file.
const [shard, total] = (process.env.WALK_SHARD ?? '1/1').split('/').map(Number)
assert.ok(Number.isInteger(shard) && Number.isInteger(total) && shard >= 1 && shard <= total)
let scenario = 0
function test(name, run) {
  if (scenario++ % total === shard - 1) register(name, run)
}

let server, browser, page
const errors = []

before(async () => {
  const { preview } = await import('vite')
  server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
  const channel = process.env.BROWSER_CHANNEL ?? (existsSync(chromium.executablePath()) ? undefined : 'chrome')
  browser = await chromium.launch({ channel })
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    // Keep mouse coordinates unchanged while software rendering fewer pixels on the runner.
    deviceScaleFactor: process.env.GITHUB_ACTIONS ? 0.25 : 1,
  })
  page = await context.newPage()
  const start = new Date('2026-12-28T18:00:00Z')
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(start.getTime() + 1000))
  page.on('pageerror', error => errors.push(error.message))
  page.on('requestfailed', request => errors.push(request.url()))
  page.on('response', response => {
    if (!response.ok() && response.status() !== 304) errors.push(response.url())
  })
  page.on('console', message => {
    if (message.type() === 'error' || /^(Student|Music Operator) unavailable/.test(message.text())) {
      errors.push(message.text())
    }
  })
})

afterEach(() => {
  assert.deepEqual(errors.splice(0), [], 'browser errors during this walk')
})

after(async () => {
  await browser?.close()
  await server?.close()
})

const sampleSize = { width: 80, height: 45 }

// Sample the displayed frame, including WebGL canvases with a discarded back buffer.
async function frame(smoothing = 'low') {
  // Advancing the game clock doesn't wait for WebGL to finish drawing.
  await page.evaluate(() => document.querySelector('canvas').getContext('webgl2').finish())
  const png = await page.screenshot()
  return page.evaluate(async ({ data, smoothing, width, height }) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + data
    await image.decode()
    const context = document.createElement('canvas').getContext('2d')
    context.imageSmoothingQuality = smoothing
    context.drawImage(image, 0, 0, width, height)
    return Array.from(context.getImageData(0, 0, width, height).data)
  }, { data: png.toString('base64'), smoothing, ...sampleSize })
}

test('the Assembly Hall renders in WebGL 2 at the project URL and after reload', async t => {
  const requests = recordNetworkRequests(t)
  const { port } = server.httpServer.address()
  const response = await page.goto(`http://127.0.0.1:${port}/new-year-school-discotheque/`)
  assert.equal(response.status(), 200)
  for (let visit = 0; visit < 2; visit++) {
    if (visit) {
      requests.length = 0
      await page.reload()
    }
    await waitForHallReady()
    const models = requests.filter(url => url.endsWith('.glb'))
    assert.equal(new Set(models).size, 21, 'loaded 20 distinct Students and the Music Operator')
    assert.ok(await page.evaluate(() => !!document.querySelector('canvas')?.getContext('webgl2')))
    const pixels = await frame()
    assert.ok(new Set(pixels).size > 40, 'expected a detailed, non-blank view')
  }
})

function difference(a, b) {
  return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length
}

// Snow and rotating light spots can change a few pixels by a lot. Require
// two thirds of the samples to match within one RGB level after downsampling.
function sameView(a, b) {
  let unchanged = 0
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) <= 1 && Math.abs(a[i + 1] - b[i + 1]) <= 1 && Math.abs(a[i + 2] - b[i + 2]) <= 1) unchanged++
  }
  return unchanged >= (a.length / 4) * 2 / 3
}

test('the Player enters without music and can use the Music Player only by the DJ', async () => {
  await openHall()
  assert.ok(await page.getByRole('button', { name: 'Начать' }).isEnabled())
  assert.ok(await page.locator('.music-player').isHidden())
  const entrance = await frame()
  await hold('w', 800)
  assert.ok(sameView(entrance, await frame()), 'cannot walk through the menu')
  await startWalk()
  assert.ok(await page.getByText('Для включения музыки обратитесь к диджею').isVisible())
  await page.keyboard.press('e')
  await page.keyboard.press('ArrowRight')
  assert.ok(await page.locator('main').isHidden())
  assert.ok(await page.locator('audio').evaluate(audio => audio.paused))
  await page.keyboard.press('Escape')
  assert.ok(await page.locator('.music-player').isHidden())
  await returnToHall()
  assert.ok(await page.locator('#welcome').isHidden())
  await approachDJ()
  await page.keyboard.press('e')
  assert.ok(await page.locator('.music-player').isVisible())
  await returnToHall()
  assert.ok(await page.locator('audio').evaluate(audio => audio.paused))
  await hold('w', 1100)
  await page.keyboard.press('e')
  assert.ok(await page.locator('.music-player').isHidden())
})

const invalid = { name: 'broken.wav', mimeType: 'audio/wav', buffer: Buffer.from('not audio') }

async function chooseTracks(files) {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Выбрать музыку' }).click()
  await (await chooser).setFiles(files)
}

test('cancelling the picker and choosing an invalid Track leave the menu usable', async () => {
  await openDJ()
  const enter = page.getByRole('button', { name: 'Включить музыку' })
  await chooseTracks([])
  assert.ok(await enter.isDisabled())
  await chooseTracks([invalid])
  await page.getByText('Не поддерживается').waitFor()
  assert.ok(await page.getByRole('button', { name: 'Воспроизвести broken.wav' }).isDisabled())
  assert.ok(await enter.isDisabled())
  await chooseTracks('tests/fixtures/tap.wav')
  await page.getByText('Готов').waitFor()
  assert.ok(await enter.isEnabled())
  await chooseTracks([])
  assert.ok(await enter.isEnabled())
  assert.ok(await page.getByRole('listitem').getByText('tap.wav').isVisible())
})

test('the DJ controls and return button stay in view with a long Playlist on a short desktop', async t => {
  const size = page.viewportSize()
  t.after(() => page.setViewportSize(size))
  await page.setViewportSize({ width: 1024, height: 640 })
  await openDJ()
  await chooseTracks(Array.from({ length: 10 }, (_, i) => ({ ...doubleTap(), name: i + '.wav' })))
  for (const item of [page.locator('#choose'), page.locator('#enter'), page.getByRole('button', { name: 'Включить музыку' })]) {
    const box = await item.boundingBox()
    assert.ok(box.y >= 0 && box.y + box.height <= 640)
  }
})

function recordNetworkRequests(t) {
  const requests = []
  const record = request => {
    if (!request.url().startsWith('blob:')) requests.push(request.url())
  }
  page.on('request', record)
  t.after(() => page.off('request', record))
  return requests
}

test('a mixed Playlist plays local Tracks in order only after starting music, without network traffic', async t => {
  await openDJ()
  const requests = recordNetworkRequests(t)
  const track = (name, mimeType) => ({ name, mimeType, buffer: readFileSync('tests/fixtures/' + name) })
  await chooseTracks([invalid, track('tap.wav', 'audio/wav'), track('rustle.wav', 'video/webm')])
  await page.getByText('Проверка…').first().waitFor({ state: 'hidden' })
  assert.deepEqual(await page.getByRole('listitem').allTextContents(), [
    'broken.wavНе поддерживается', 'tap.wavГотов', 'rustle.wavГотов',
  ])
  assert.ok(await page.getByText('02 / 03').isVisible(), 'the display previews the first playable Track')
  assert.ok(await page.getByText('00:01').isVisible())
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('audio')].every(a => a.paused)))
  await page.getByRole('button', { name: 'Включить музыку' }).click()
  await page.locator('main').waitFor({ state: 'hidden', timeout: 5000 })
  for (const duration of [1.4, 1.6, 1.4]) {
    await page.waitForFunction(seconds => {
      const audio = document.querySelector('audio')
      return audio.duration === seconds && !audio.paused && !audio.muted && audio.volume > 0 && audio.currentTime > 0
    }, duration, { timeout: 5000 })
  }
  assert.deepEqual(requests, [])
})

function wavFile(name, buffer) {
  buffer.writeUInt32LE(buffer.length - 8, 4)
  buffer.writeUInt32LE(buffer.length - 44, 40)
  return { name, mimeType: 'audio/wav', buffer }
}

// Repeat the PCM payload of the tap to give the third recording a distinct sound and duration.
function doubleTap() {
  const tap = readFileSync('tests/fixtures/tap.wav')
  return wavFile('double.wav', Buffer.concat([tap, tap.subarray(44)]))
}

async function playing(seconds) {
  await page.waitForFunction(duration => {
    const a = document.querySelector('audio')
    return !a.paused && a.duration === duration && a.currentTime > 0
  }, seconds, { timeout: 5000 })
}

async function reloadAndWaitForPlaylist() {
  await page.reload()
  await waitForHallReady()
  await visitDJ()
  await page.getByRole('button', { name: 'Выбрать музыку', disabled: false }).waitFor()
}

async function clearSiteData() {
  const session = await page.context().newCDPSession(page)
  await session.send('Storage.clearDataForOrigin', { origin: new URL(page.url()).origin, storageTypes: 'all' })
  await session.detach()
}

test('the Playlist returns with playable local copies only after the Player opts in', async t => {
  t.after(clearSiteData)
  await openDJ()
  const remember = page.getByRole('checkbox', { name: /Хранить копии треков/ })
  const enter = page.getByRole('button', { name: 'Включить музыку' })
  const files = ['tests/fixtures/tap.wav', 'tests/fixtures/rustle.wav']
  await chooseTracks(files)
  await page.getByText('Готов').nth(1).waitFor()
  await reloadAndWaitForPlaylist()
  assert.equal(await page.getByRole('listitem').count(), 0)
  assert.ok(await enter.isDisabled())
  assert.ok(await remember.isVisible())
  assert.ok(!await remember.isChecked())

  const requests = recordNetworkRequests(t)
  await chooseTracks([invalid])
  await chooseTracks(files)
  await page.getByText('Проверка…').first().waitFor({ state: 'hidden' })
  await remember.check()
  await page.getByText('Сохранено 2 из 3').waitFor({ timeout: 5000 })
  assert.deepEqual(requests, [])
  await page.reload()
  await waitForHallReady()
  await visitDJ()
  await page.getByText('Готов').nth(1).waitFor({ timeout: 5000 })
  assert.ok(await remember.isChecked())
  assert.deepEqual(await page.getByRole('listitem').allTextContents(), ['tap.wavГотов', 'rustle.wavГотов'])
  assert.ok(await page.locator('audio').evaluate(a => a.paused))
  await enter.click()
  await playing(1.4)
  await page.keyboard.press('e')
  await page.keyboard.press('ArrowRight')
  await playing(1.6)
})

test('remembering follows Playlist edits until the Player removes the browser copies', async t => {
  t.after(clearSiteData)
  await openDJ()
  const remember = page.getByRole('checkbox', { name: /Хранить копии треков/ })
  const saved = page.getByText('Сохранено', { exact: true })
  await remember.check()
  await chooseTracks(['tests/fixtures/tap.wav', 'tests/fixtures/rustle.wav'])
  await page.getByText('Готов').nth(1).waitFor()
  await page.getByRole('button', { name: 'Включить музыку' }).click()
  await playing(1.4)
  await page.keyboard.press('e')
  await chooseTracks([doubleTap()])
  await page.getByText('Проверка…').first().waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Поднять double.wav' }).click()
  await page.getByRole('button', { name: 'Удалить tap.wav' }).click()
  await saved.waitFor({ timeout: 5000 })
  await reloadAndWaitForPlaylist()
  assert.deepEqual(await page.getByRole('listitem').locator('span').allTextContents(), ['double.wav', 'rustle.wav'])
  await remember.uncheck()
  await page.getByText('Копии удалены').waitFor({ timeout: 5000 })
  await page.getByRole('button', { name: 'Включить музыку' }).click()
  await playing(2.8)
  await reloadAndWaitForPlaylist()
  assert.ok(!await remember.isChecked())
  assert.equal(await page.getByRole('listitem').count(), 0)
})

test('editing in another tab cannot restore copies after consent is withdrawn', async t => {
  t.after(clearSiteData)
  await openDJ()
  const remember = page.getByRole('checkbox', { name: /Хранить копии треков/ })
  await chooseTracks(['tests/fixtures/tap.wav', 'tests/fixtures/rustle.wav'])
  await remember.check()
  await page.getByText('Сохранено', { exact: true }).waitFor({ timeout: 5000 })
  const other = await page.context().newPage()
  t.after(() => other.close())
  await other.goto(page.url())
  await waitForHallReady(other)
  await visitDJ(other)
  await other.getByText('Готов').nth(1).waitFor()
  await remember.uncheck()
  await page.getByText('Копии удалены').waitFor({ timeout: 5000 })
  await other.getByRole('button', { name: 'Поднять rustle.wav' }).click()
  await other.getByRole('checkbox', { checked: false }).waitFor({ timeout: 5000 })
  await reloadAndWaitForPlaylist()
  assert.ok(!await remember.isChecked())
  assert.equal(await page.getByRole('listitem').count(), 0)
})

test('running out of browser space leaves the current Track playing and the last saved Playlist intact', async t => {
  t.after(clearSiteData)
  await openDJ()
  await startMusic([pulses('long.wav', 10000)])
  await page.keyboard.press('e')
  const session = await page.context().newCDPSession(page)
  t.after(() => session.detach())
  // Allow one 1.92 MB recording before Chromium checks the first write.
  await session.send('Storage.overrideQuotaForOrigin', { origin: new URL(page.url()).origin, quotaSize: 5000000 })
  await page.getByRole('checkbox', { name: /Хранить копии треков/ }).check()
  await page.getByText('Сохранено', { exact: true }).waitFor({ timeout: 5000 })
  await chooseTracks([pulses('extra.wav', 20000), pulses('third.wav', 15000)])
  await page.getByText(/Не удалось сохранить/).waitFor({ timeout: 5000 })
  await playing(30)
  assert.ok(await page.getByText('extra.wav').isVisible())
  await page.reload()
  await waitForHallReady()
  await visitDJ()
  await page.getByText('Готов').first().waitFor({ timeout: 5000 })
  assert.deepEqual(await page.getByRole('listitem').allTextContents(), ['long.wavГотов'])
})

test('clearing site data resets consent and requires a playable Track again', async () => {
  await openDJ()
  const remember = page.getByRole('checkbox', { name: /Хранить копии треков/ })
  const enter = page.getByRole('button', { name: 'Включить музыку' })
  await remember.check()
  await chooseTracks('tests/fixtures/tap.wav')
  await page.getByText('Сохранено', { exact: true }).waitFor({ timeout: 5000 })
  await clearSiteData()
  await reloadAndWaitForPlaylist()
  assert.ok(!await remember.isChecked())
  assert.ok(await enter.isDisabled())
  await chooseTracks([invalid])
  await page.getByText('Не поддерживается').waitFor()
  assert.ok(await enter.isDisabled())
  await chooseTracks('tests/fixtures/tap.wav')
  await enter.click()
  await playing(1.4)
})

test('only at the DJ, left and right switch Tracks in both directions across the Playlist boundary', async () => {
  await openDJ()
  await chooseTracks(['tests/fixtures/tap.wav', 'tests/fixtures/rustle.wav'])
  await chooseTracks([doubleTap()])
  await page.getByText('Проверка…').first().waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Включить музыку' }).click()
  await playing(1.4)
  await page.keyboard.press('ArrowLeft')
  await playing(1.4)
  await page.keyboard.press('e')
  await page.keyboard.press('ArrowLeft')
  await playing(2.8)
  await page.keyboard.press('ArrowRight')
  await playing(1.4)
  await page.keyboard.press('ArrowRight')
  await playing(1.6)
  assert.ok(await page.locator('.music-player').isVisible())
})

async function openPlayingPlaylist(remaining) {
  await openDJ()
  // Audio uses wall time even while the animation clock is paused. Keep the short
  // clips playing through menu edits on machines with software WebGL.
  await page.locator('audio').evaluate(a => { a.defaultPlaybackRate = 0.25 })
  await chooseTracks([doubleTap()])
  await chooseTracks(remaining)
  await page.getByText('Проверка…').first().waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Включить музыку' }).click()
  await playing(2.8)
  await page.keyboard.press('e')
}

test('a Playlist row plays its Track directly and continues in the edited order', async () => {
  await openDJ()
  await page.locator('audio').evaluate(a => { a.defaultPlaybackRate = 0.25 })
  await chooseTracks(['tests/fixtures/tap.wav', 'tests/fixtures/rustle.wav'])
  await chooseTracks([doubleTap()])
  await page.getByText('Проверка…').first().waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Поднять double.wav' }).click()
  assert.ok(await page.locator('audio').evaluate(a => a.paused))
  await page.getByRole('button', { name: 'Воспроизвести double.wav' }).click()
  await playing(2.8)
  assert.ok(await page.getByText('02 / 03').isVisible())
  assert.ok(await page.getByRole('button', { name: 'Следующий трек' }).isEnabled())
  assert.ok(await page.locator('#play').isHidden())
  await endTrack()
  await playing(1.6)
  await page.getByRole('button', { name: 'Воспроизвести tap.wav' }).press('Enter')
  await playing(1.4)
  assert.equal(await page.locator('li[aria-current] span').textContent(), 'tap.wav')
  await page.getByRole('button', { name: 'Удалить double.wav' }).click()
  await playing(1.4)
})

test('the Music Player switches Tracks in the edited Playlist without leaving the menu', async () => {
  await openPlayingPlaylist(['tests/fixtures/tap.wav', 'tests/fixtures/rustle.wav'])
  await page.getByRole('button', { name: 'Поднять rustle.wav' }).click()
  await page.getByRole('button', { name: 'Следующий трек' }).click()
  await playing(1.6)
  assert.ok(await page.getByText('02 / 03').isVisible())
  await page.getByRole('button', { name: 'Предыдущий трек' }).click()
  await playing(2.8)
  assert.ok(await page.getByText('01 / 03').isVisible())
  assert.ok(await page.getByRole('button', { name: 'Вернуться в зал' }).isVisible())
})

test('the Music Player shows elapsed time and clears its display with the Playlist', async () => {
  await openDJ()
  await startMusic([pulses('school.wav', 12000)])
  await page.keyboard.press('e')
  const timer = page.getByRole('timer')
  await timer.getByText('00:01').waitFor({ timeout: 2400 })
  assert.ok(await page.getByText('00:30').isVisible())
  await page.getByRole('button', { name: 'Удалить school.wav' }).click()
  assert.equal(await timer.innerText(), '00:00')
  assert.ok(await page.getByRole('button', { name: 'Следующий трек' }).isDisabled())
  assert.ok(await page.getByText('00 / 00').isVisible())
})

test('the Music Player meters follow the two channels of the current Track', async () => {
  await openDJ()
  await startMusic([pulses('stereo.wav', 20000, 5), pulses('silence.wav', 0)])
  await page.keyboard.press('e')
  async function levels() {
    await page.waitForFunction(() => document.querySelector('audio').currentTime > 0.25)
    await advance(250)
    return page.getByRole('meter').evaluateAll(meters => meters.map(m => m.value))
  }
  const [left, right] = await levels()
  assert.ok(left > right && right > 0, `expected a louder left channel, got ${left}, ${right}`)
  await page.getByRole('button', { name: 'Следующий трек' }).click()
  assert.deepEqual(await levels(), [0, 0])
})

test('removing Tracks follows the remaining order, repeats one and allows a fresh Playlist', async () => {
  await openPlayingPlaylist(['tests/fixtures/tap.wav', 'tests/fixtures/rustle.wav'])
  const resume = page.getByRole('button', { name: 'Вернуться в зал' })
  const remove = name => page.getByRole('button', { name: 'Удалить ' + name }).click()
  await remove('tap.wav')
  await page.keyboard.press('ArrowRight')
  await playing(1.6)
  await remove('rustle.wav')
  await playing(2.8)
  await page.locator('audio').evaluate(a => { a.currentTime = 2.7 })
  await page.waitForFunction(() => {
    const a = document.querySelector('audio')
    return !a.paused && a.currentTime > 0 && a.currentTime < 1
  }, null, { timeout: 2000 })
  await remove('double.wav')
  assert.ok(await resume.isEnabled())
  assert.ok(await page.locator('#play').isDisabled())
  assert.ok(await page.locator('audio').evaluate(a => a.paused))
  await chooseTracks('tests/fixtures/tap.wav')
  await page.locator('#play').click()
  await playing(1.4)
})

test('volume survives reloads with or without a saved Playlist until site data is cleared', async t => {
  t.after(clearSiteData)
  await openDJ()
  const slider = page.getByRole('slider', { name: 'Громкость' })
  async function checkVolume(percent) {
    assert.equal(await slider.inputValue(), String(percent))
    assert.equal(await page.locator('output').innerText(), percent + '%')
    assert.equal(await page.locator('audio').evaluate(a => a.volume), percent / 100)
  }
  await slider.press('Home')
  await reloadAndWaitForPlaylist()
  await checkVolume(0)
  assert.ok(!await page.getByRole('checkbox').isChecked())

  await slider.press('PageUp')
  await page.getByRole('checkbox').check()
  await chooseTracks('tests/fixtures/tap.wav')
  await page.getByText('Сохранено', { exact: true }).waitFor({ timeout: 5000 })
  await reloadAndWaitForPlaylist()
  await checkVolume(10)
  await page.getByText('Готов', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Включить музыку' }).click()
  await playing(1.4)
  assert.equal(await page.locator('audio').evaluate(a => a.volume), 0.1)

  await clearSiteData()
  await reloadAndWaitForPlaylist()
  await checkVolume(100)
})

async function waitForHallReady(tab = page) {
  // Shader compilation and the first draw run before the title screen.
  const start = tab.getByRole('button', { name: 'Начать' })
  const deadline = Date.now() + 60000
  while (!await start.isVisible()) {
    assert.ok(Date.now() < deadline, 'loading the Assembly Hall timed out')
    await tab.clock.fastForward(100)
    await tab.waitForTimeout(50)
  }
}

async function openHall() {
  await page.goto(server.resolvedUrls.local[0])
  await waitForHallReady()
}

async function startWalk(tab = page) {
  await tab.mouse.move(100, 360)
  await tab.getByRole('button', { name: 'Начать' }).press('Enter')
  await tab.waitForFunction(() => !!document.pointerLockElement)
}

async function enterHall() {
  await openHall()
  await startWalk()
  // Compare the hall without the temporary message covering the windows.
  await page.locator('#welcome').evaluate(el => el.getAnimations().forEach(a => a.finish()))
  await advance(100)
}

async function returnToHall() {
  await page.getByRole('button', { name: 'Вернуться в зал' }).press('Enter')
  await page.waitForFunction(() => !!document.pointerLockElement)
}

async function approachDJ(tab = page) {
  // Face the Stage, clear the chairs, then back up the middle of the Rear Riser.
  await tab.mouse.move(635, 360)
  for (const [key, steps] of [['a', 8], ['s', 42], ['a', 12], ['s', 18]]) {
    await tab.keyboard.down(key)
    for (let i = 0; i < steps; i++) await tab.clock.fastForward(100)
    await tab.keyboard.up(key)
    await tab.clock.fastForward(100)
    await tab.clock.fastForward(100)
  }
  assert.ok(await tab.locator('#dj-hint').isVisible(), 'within reach of the DJ')
}

async function visitDJ(tab = page) {
  await startWalk(tab)
  await approachDJ(tab)
  await tab.keyboard.press('e')
  await tab.locator('.music-player').waitFor()
}

async function openDJ() {
  await openHall()
  await visitDJ()
}

async function startMusic(files) {
  await chooseTracks(files)
  await page.getByText('Проверка…').first().waitFor({ state: 'hidden' })
  await page.mouse.move(635, 360)
  await page.getByRole('button', { name: 'Включить музыку' }).press('Enter')
  await page.locator('main').waitFor({ state: 'hidden' })
}

// Retrace the same route before the Students move so the sign and speaker
// measurements still use the Hall Entrance as their common reference point.
async function musicAtEntrance(files) {
  await openDJ()
  await startMusic(files)
  await page.locator('audio').evaluate(audio => audio.pause())
  for (const [key, milliseconds] of [['w', 1700], ['d', 1200], ['w', 4235], ['d', 800]]) {
    await hold(key, milliseconds)
    await advance(300)
  }
  await turnTo(100)
  await page.locator('audio').evaluate(audio => audio.play())
}

async function endTrack() {
  const previous = await page.locator('audio').evaluate(audio => {
    audio.currentTime = audio.duration
    return audio.src
  })
  await page.waitForFunction(url => document.querySelector('audio').src !== url, previous)
}

async function hold(key, milliseconds) {
  await page.keyboard.down(key)
  await advance(milliseconds)
  await page.keyboard.up(key)
}

async function walk(key, milliseconds, smoothing) {
  await hold(key, milliseconds)
  await advance(500) // Compare positions only after braking.
  return frame(smoothing)
}

// Advance the browser in small frames, independent of the test machine's GPU speed.
async function advance(milliseconds) {
  // Spread the remainder so the final key-down interval also gets an animation frame.
  const frames = Math.ceil(milliseconds / 50)
  let elapsed = 0
  for (let i = 1; i <= frames; i++) {
    const next = Math.round(milliseconds * i / frames)
    await page.clock.fastForward(next - elapsed)
    elapsed = next
  }
}

async function turnTo(x, y = 360) {
  await page.mouse.move(x, y)
  await page.clock.fastForward(50)
}

// Stereo test pulses with a quieter, inverted right channel and gaps for reflections.
function pulses(name, amplitude, pulseSeconds = 0.1, frequency = 100) {
  const rate = 16000
  const buffer = Buffer.alloc(44 + rate * 4 * 30)
  readFileSync('tests/fixtures/tap.wav').copy(buffer, 0, 0, 44)
  buffer.writeUInt16LE(2, 22)
  buffer.writeUInt32LE(rate * 4, 28)
  buffer.writeUInt16LE(4, 32)
  for (let i = 0; i < rate * 30; i++) {
    if (i % (2 * rate * pulseSeconds) >= rate * pulseSeconds) continue
    const sample = amplitude * Math.sin(2 * Math.PI * frequency * i / rate)
    buffer.writeInt16LE(sample, 44 + i * 4)
    buffer.writeInt16LE(-sample / 2, 46 + i * 4)
  }
  return wavFile(name, buffer)
}

async function meterSpeakers() {
  // Meter the signal sent to the browser speakers, independent of the game's analyser.
  await page.evaluate(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (target, ...ports) {
      if (target === this.context.destination) {
        const stereo = this.context.createChannelSplitter(2)
        connect.call(this, stereo)
        const meters = [0, 1].map(channel => {
          const meter = this.context.createAnalyser()
          meter.fftSize = 32768
          stereo.connect(meter, channel)
          return meter
        })
        window.sampleSpeakers = () => meters.map(meter => {
          const samples = new Float32Array(meter.fftSize)
          meter.getFloatTimeDomainData(samples)
          return { samples, rate: meter.context.sampleRate }
        })
      }
      return connect.call(this, target, ...ports)
    }
  })
  return async analyse => {
    // Audio runs in real time even when the animation clock is paused.
    await page.waitForTimeout(1100)
    return page.evaluate(analyse)
  }
}

test('Crowd Ambience stays behind the Track and falls silent at zero volume', async t => {
  await openDJ()
  const read = await meterSpeakers()
  await startMusic([pulses('steady.wav', 12000, 30)])
  function measure() {
    return read(() => {
      const [{ samples: left }, { samples: right }] = window.sampleSpeakers()
      // The inverted half-level right channel cancels the test tone and its reflections.
      let total = 0, crowd = 0
      for (let i = 0; i < left.length; i++) {
        total += left[i] ** 2
        crowd += ((left[i] + 2 * right[i]) / 3) ** 2
      }
      return { rms: Math.sqrt(total / left.length), ratio: Math.sqrt(crowd / total) }
    })
  }
  await advance(450)
  const { rms, ratio } = await measure()
  t.diagnostic(`Crowd vs Track: ${(20 * Math.log10(ratio)).toFixed(1)} dB`)
  assert.ok(rms > 0.1 && ratio > 0.01 && ratio < 0.12, `expected quiet voices, got ${ratio}`)
  // A volume change must also work between frames, including in a background tab.
  await page.locator('audio').evaluate(audio => { audio.volume = 0 })
  assert.ok((await measure()).rms < 0.00001)
})

test('the Assembly Hall preserves stereo and softens the music from the speakers to the rear door', async t => {
  await openDJ()
  const read = await meterSpeakers()
  await startMusic([pulses('stereo.wav', 20000)])
  async function measure() {
    return read(() => window.sampleSpeakers().map(({ samples, rate }) => {
      // Measure the 100 Hz test tone over each 10 ms period so a laugh
      // between pulses cannot count as a reflection or set the stereo peaks.
      const period = Math.round(rate / 100)
      const amplitudes = []
      for (let i = 0; i + period <= samples.length; i += period) {
        let sine = 0, cosine = 0
        for (let j = 0; j < period; j++) {
          const phase = 2 * Math.PI * j / period
          sine += samples[i + j] * Math.sin(phase)
          cosine += samples[i + j] * Math.cos(phase)
        }
        amplitudes.push(2 * Math.hypot(sine, cosine) / period)
      }
      const peak = Math.max(...amplitudes)
      const reflections = amplitudes.filter(a => a > 0.015 * peak && a < 0.15 * peak).length
      return { peak, reflections }
    }))
  }
  await advance(300)
  const far = await measure()
  // Leave the riser and follow the door side to the speakers.
  await hold('w', 1750)
  await advance(300)
  await hold('d', 1860)
  await advance(300)
  await hold('w', 6500)
  await advance(300)
  const near = await measure()
  for (const [left, right] of [near, far]) {
    assert.ok(left.peak > 0.35 && Math.abs(right.peak / left.peak - 0.5) < 0.03,
      `stereo peaks ${left.peak}, ${right.peak}`)
    assert.ok(left.reflections >= 5 && right.reflections >= 5, 'light room reflections between hits')
  }
  const ratio = far[0].peak / near[0].peak
  t.diagnostic(`Rear door vs Stage: ${(20 * Math.log10(ratio)).toFixed(2)} dB`)
  assert.ok(ratio > 0.7 && ratio < 0.92, `gentle falloff, got ${ratio}`)
})

test('Esc releases the mouse and the Player can return to the hall', async () => {
  await enterHall()
  await page.keyboard.press('Escape')
  const resume = page.getByRole('button', { name: 'Вернуться в зал' })
  await resume.waitFor()
  await page.waitForFunction(() => !document.pointerLockElement)
  await resume.click()
  await page.locator('main').waitFor({ state: 'hidden' })
})

test('walking builds speed, coasts briefly on release and comes to rest', async () => {
  await enterHall()
  // Average fine curtain folds and floorboards when comparing short distances.
  await turnTo(635)
  const entrance = await frame('high')
  await page.keyboard.down('a')
  await advance(100)
  const starting = await frame('high')
  await advance(300)
  const moving = await frame('high')
  await advance(100)
  const released = await frame('high')
  await page.keyboard.up('a')
  await advance(100)
  const slowing = await frame('high')
  await advance(400)
  const stopped = await frame('high')

  const fullSpeedDifference = difference(moving, released)
  assert.ok(difference(entrance, starting) < fullSpeedDifference * 0.75, 'first 100 ms slower than full speed')
  assert.ok(difference(released, slowing) > difference(slowing, stopped), 'slows after release')
  await advance(300)
  assert.ok(sameView(stopped, await frame('high')), 'no drift')
})

test('holding Shift quickens the pace and releasing it restores walking speed', async () => {
  await enterHall()
  // Compare the stationary entrance doors instead of moving dancers and lights.
  await turnTo(1147)
  const entrance = await frame()
  await page.keyboard.down('s')
  await advance(1000)
  await hold('Shift', 1000)
  await advance(1000)
  await page.keyboard.up('s')
  await advance(500)
  // Two seconds of walking and one of quick steps cover 3.5 seconds of walking.
  const back = await walk('w', 3500)
  assert.ok(sameView(entrance, back), 'back at the entrance')
})

test('B toggles head bob without changing walking distance or mouse look', async () => {
  await enterHall()
  await turnTo(635)
  async function sampleStep() {
    await hold('a', 500)
    const moving = await frame()
    await advance(500)
    const stopped = await frame()
    await walk('d', 500)
    return { moving, stopped }
  }

  const bobbing = await sampleStep()
  await page.keyboard.press('KeyB')
  const steady = await sampleStep()
  assert.ok(sameView(bobbing.stopped, steady.stopped), 'same distance with bob disabled')
  // At 500 ms the player has covered the same ground as a 400 ms walk plus braking.
  const reference = await walk('a', 400)
  assert.ok(difference(bobbing.moving, reference) > 0.3, 'camera bobs during a step')
  assert.ok(sameView(steady.moving, reference), 'camera stays level with bob disabled')
  await turnTo(100)
  assert.ok(difference(reference, await frame()) > 10, 'mouse still turns the camera')
})

test('Q toggles dancing in place without losing mouse look or changing the next walk', async () => {
  await enterHall()
  await turnTo(635)
  const stage = await frame()
  await page.keyboard.press('q')
  await hold('w', 400)
  await turnTo(100, 410)
  assert.ok(difference(stage, await frame()) > 10, 'free look while dancing')
  await page.keyboard.press('q')
  await advance(500)
  const stopped = await frame()
  await advance(350)
  assert.ok(sameView(stopped, await frame()), 'the new gaze stays steady')
  await turnTo(635)
  for (const duration of [250, 600]) {
    await page.keyboard.press('q')
    await advance(duration)
    await page.keyboard.press('q')
    await advance(500)
    assert.ok(sameView(stage, await frame()), 'back at the same position and angle')
  }
  assert.ok(difference(stage, await walk('a', 500)) > 3, 'walking resumes')
  assert.ok(sameView(stage, await walk('d', 500)), 'the walk back reaches the starting point')
})

// Track the green exit sign above the Hall Entrance. Its lettering stays lit
// independently of the moving spots and the brightness of the New Year Tree.
async function signPosition() {
  const pixels = await frame('high')
  let total = 0, column = 0, row = 0
  for (let y = 16; y <= 28; y++) {
    for (let x = 33; x <= 46; x++) {
      const i = (y * sampleSize.width + x) * 4
      const green = Math.max(0, pixels[i + 1] - 50)
      total += green
      column += green * x
      row += green * y
    }
  }
  assert.ok(total > 0, 'exit sign in view')
  return { x: column / total, y: row / total }
}

async function signRow() {
  return (await signPosition()).y
}

test('the Player shifts weight to both sides while dancing and settles back in the centre', async t => {
  await enterHall()
  await turnTo(1159, 90)
  const centre = (await signPosition()).x
  await page.keyboard.press('q')
  await advance(500)
  const first = (await signPosition()).x
  await advance(1000)
  const second = (await signPosition()).x
  await page.keyboard.press('q')
  await advance(500)
  const stopped = (await signPosition()).x
  t.diagnostic(`Exit sign column: ${[centre, first, second, stopped].map(n => n.toFixed(2)).join(' → ')}`)
  assert.ok(Math.min(first, second) < centre - 0.45 && Math.max(first, second) > centre + 0.45)
  assert.ok(Math.abs(stopped - centre) < 0.15)
})

test('a bass attack adds a distinct dip that releases during the held note', async t => {
  await musicAtEntrance([pulses('mid.wav', 20000, 30, 1000), pulses('bass.wav', 20000, 30)])
  await turnTo(1159, 90)
  await page.keyboard.press('q')
  await page.waitForFunction(() => document.querySelector('audio').currentTime > 0.25)
  await advance(1500)
  // Compare equal-volume tones at the same point in the regular bounce.
  const steady = await signRow()
  await advance(406)
  await endTrack()
  await page.waitForFunction(() => document.querySelector('audio').currentTime > 0.25)
  await advance(150)
  const hit = await signRow()
  await advance(556)
  const held = await signRow()
  t.diagnostic(`Exit sign height: ${[steady, hit, held].map(n => n.toFixed(2)).join(' → ')}`)
  assert.ok(steady - hit > 0.35, 'the bass brings the camera lower')
  assert.ok(Math.abs(steady - held) < 0.2, 'the dip releases without waiting for silence')
})

test('the dance follows a quiet Track, rhythmic hits and a return to quiet', async t => {
  await musicAtEntrance([pulses('quiet.wav', 100, 30), pulses('hits.wav', 20000)])
  await turnTo(1159, 90)
  await page.keyboard.down('q')
  await page.keyboard.down('q') // auto-repeat must not stop the dance
  await page.keyboard.up('q')
  async function measureSignTravel() {
    await page.waitForFunction(() => document.querySelector('audio').currentTime > 0.25)
    let previous = await signRow()
    for (let i = 0; i < 3; i++) {
      await advance(50)
      const next = await signRow()
      assert.ok(Math.abs(next - previous) < 0.8, 'no jump as the Track starts')
      previous = next
    }
    await advance(750)
    const rows = []
    for (let i = 0; i < 7; i++) {
      await advance(150)
      rows.push(await signRow())
    }
    return Math.max(...rows) - Math.min(...rows)
  }
  const quiet = await measureSignTravel()
  await endTrack()
  const hits = await measureSignTravel()
  await endTrack()
  const quietAgain = await measureSignTravel()
  t.diagnostic(`Exit sign travel: ${[quiet, hits, quietAgain].map(n => n.toFixed(2)).join(' → ')}`)
  assert.ok(Math.min(quiet, quietAgain) > 0.3, 'even a quiet Track has a visible sway')
  assert.ok(hits > 1.5 * Math.max(quiet, quietAgain), 'stronger movement only during the rhythmic Track')
})

test('walk from the entrance up the Stage steps, look back across the hall and descend', async () => {
  await enterHall()
  const entrance = await frame()
  const crossing = await walk('w', 2015)
  assert.ok(difference(entrance, crossing) > 10, 'walked into the hall')
  await turnTo(635)
  const facingStage = await frame()
  assert.ok(!sameView(crossing, facingStage), 'mouse changes the view')

  // Stop just in front of the first step. Watch the star on the tree as
  // the viewpoint rises on each of the two treads and finally the deck.
  await walk('w', 1945)
  await turnTo(1682, 351)
  function starRow(pixels) {
    let brightest = 0, row = 0
    for (let y = 10; y <= 19; y++) {
      const i = (y * sampleSize.width + 39) * 4
      const red = pixels[i] + pixels[i + 4]
      if (red > brightest) {
        brightest = red
        row = y
      }
    }
    return row
  }
  const rows = [starRow(await frame('high'))]
  for (let step = 0; step < 3; step++) rows.push(starRow(await walk('s', 167, 'high')))
  assert.ok(rows.every((row, i) => !i || row > rows[i - 1]) && rows[3] >= 16,
    `three rises visible from the Stage, star rows: ${rows}`)
  await turnTo(635)
  const deck = await frame('high')
  const backdrop = await walk('w', 1500, 'high')
  assert.ok(difference(deck, backdrop) > 3, 'can cross the Stage')
  assert.ok(sameView(backdrop, await walk('w', 400, 'high')), 'stopped at the backdrop')
  // Walk back the 8.84 m from the curtain to the original turn.
  const back = await walk('s', 3683)
  assert.ok(difference(back, facingStage) < 4, 'back on the Dance Floor')
  const left = await walk('a', 600)
  assert.ok(!sameView(left, back), 'strafe left')
  assert.ok(sameView(await walk('d', 600), back), 'strafe right')
  await turnTo(100)
  assert.ok(difference(await walk('s', 2015), entrance) < 4, 'back at the entrance')
  await turnTo(635)
  const wall = await walk('d', 450)
  assert.ok(sameView(wall, await walk('d', 400)), 'stopped inside the hall')
})

test('quick steps stop at the Stage equipment and curtains but leave a way back', async () => {
  await enterHall()
  await page.keyboard.press('b')
  await turnTo(635)
  await page.keyboard.down('Shift')
  await walk('d', 450)
  const edge = await walk('w', 1600, 'high')
  assert.ok(sameView(edge, await walk('w', 400, 'high')), 'cannot climb beside the stairs')
  await walk('a', 275)
  // Approach the right speaker on the treads. Look into the hall to
  // compare positions instead of filling the frame with a dark cabinet.
  await walk('w', 400)
  await turnTo(1682, 425)
  const speaker = await frame('high')
  assert.ok(sameView(speaker, await walk('s', 400, 'high')), 'stopped at the speaker')
  await walk('d', 560)
  await walk('s', 400)
  const keys = await walk('a', 200, 'high')
  assert.ok(sameView(keys, await walk('a', 350, 'high')), 'stopped at the piano keys')
  const across = await walk('d', 1920, 'high')
  assert.ok(difference(across, keys) > 5, 'can walk across the deck')
  const curtain = await walk('s', 350, 'high')
  assert.ok(sameView(curtain, await walk('s', 300, 'high')), 'stopped at the left curtain')
  const floor = await walk('w', 1300, 'high')
  assert.ok(difference(floor, curtain) > 5, 'can descend past the left speaker')
  await page.keyboard.up('Shift')
})

test('the Dance Floor by the doors stays clear until the music starts', async () => {
  await enterHall()
  await turnTo(635, 490)
  await walk('a', 380)
  await page.keyboard.down('Shift')
  const floor = await walk('s', 650, 'high')
  assert.ok(!sameView(floor, await walk('s', 350, 'high')), 'can walk through the old dancing group')
  await page.keyboard.up('Shift')
})

test('a seated Student blocks E but leaves the next chair by the doors available', async () => {
  await enterHall()
  await turnTo(635)
  await walk('s', 2200) // Sixth interval from the first seat, z = 2.28 m.
  await turnTo(1159, 650)
  const hint = page.getByRole('status').filter({ hasText: 'Сесть' })
  assert.ok(await hint.isHidden(), 'occupied chair has no prompt')
  await page.keyboard.press('e')
  await advance(700)
  await walk('d', 255) // One chair spacing, facing the wall.
  assert.ok(await hint.isVisible(), 'still standing and looking at the free cushion')
  await page.keyboard.press('e')
  await advance(700)
  assert.ok(await hint.isHidden())
  const seated = await frame()
  await page.keyboard.press('e')
  await advance(700)
  assert.ok(difference(seated, await frame()) > 2, 'stood up beside the Student')
})

test('the chair hint appears only when E can seat the Player', async () => {
  await enterHall()
  const hint = page.getByRole('status').filter({ hasText: 'Сесть' })
  assert.ok(await hint.isHidden())
  await walk('w', 4000)
  assert.ok(await hint.isHidden(), 'no prompt just for being near a chair')
  await turnTo(100, 650)
  assert.ok(await hint.isVisible())
  assert.equal(await hint.locator('kbd').innerText(), 'E')
  assert.equal((await hint.innerText()).replace(/\s+/g, ' '), 'E Сесть')
  // Open the menu mid-step, while the camera is still bobbing.
  await page.keyboard.down('w')
  await advance(100)
  assert.ok(await hint.isVisible())
  await page.keyboard.press('Escape')
  await page.keyboard.up('w')
  assert.ok(await hint.isHidden())
  await page.getByRole('button', { name: 'Вернуться в зал' }).click()
  await advance(300)
  assert.ok(await hint.isHidden(), 'the view is clear on return, even beside a free chair')
  await hold('w', 50)
  assert.ok(await hint.isVisible())
  await page.keyboard.press('e')
  assert.ok(await hint.isHidden())
  await advance(700)
  assert.ok(await hint.isHidden())
  await page.keyboard.press('e')
  await advance(700)
  assert.ok(await hint.isHidden(), 'facing away from the chairs')
})

test('the reminder to press Q again disappears during the dance, on stopping and in the menu', async () => {
  await enterHall()
  const reminder = page.getByRole('status').filter({ hasText: 'прекратить танец' })
  assert.ok(await reminder.isHidden())
  await page.keyboard.press('q')
  await advance(400)
  assert.ok(await reminder.isVisible())
  assert.equal(await reminder.locator('kbd').innerText(), 'Q')
  await page.clock.fastForward(3500)
  assert.ok(await reminder.isHidden(), 'the view clears while the Player keeps dancing')
  await page.keyboard.press('q')
  await page.keyboard.press('q')
  await advance(400)
  assert.ok(await reminder.isVisible())
  await page.keyboard.press('q')
  assert.ok(await reminder.isHidden())
  await page.keyboard.press('q')
  await advance(400)
  await page.keyboard.press('Escape')
  assert.ok(await reminder.isHidden())
})

test('dancing hides the chair hint and leaves E available afterwards', async () => {
  await enterHall()
  const hint = page.getByRole('status').filter({ hasText: 'Сесть' })
  await approachChair('windows')
  assert.ok(await hint.isVisible())
  await page.keyboard.press('q')
  await advance(350)
  assert.ok(await hint.isHidden())
  await turnTo(100, 522) // Just below the top of the backrest at standing height.
  assert.ok(await hint.isHidden(), 'looking at the seat during the dance')
  await advance(600)
  await page.keyboard.press('q')
  await advance(500)
  assert.ok(await hint.isVisible(), 'the settled view can see the backrest again')
  await turnTo(100, 650)
  await page.keyboard.press('q')
  await advance(400)
  await page.keyboard.press('q')
  await advance(50)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Вернуться в зал' }).press('Enter')
  await advance(500)
  assert.ok(await hint.isHidden(), 'finishing a dance after the menu is not a new step or turn')
  await page.keyboard.press('e')
  await advance(700)
  const seated = await frame()
  await page.keyboard.press('q')
  await advance(400)
  assert.ok(sameView(seated, await frame()), 'Q leaves the seated Player at rest')
})

test('looking just above a nearby backrest does not select the chair', async () => {
  await enterHall()
  await walk('w', 3710)
  await turnTo(100, 380)
  const windows = await frame()
  await page.keyboard.press('e')
  await advance(700)
  assert.ok(sameView(windows, await frame()), 'the sightline clears the backrest')
})

test('a chair at the end of a row blocks sitting through it on the next seat', async () => {
  await enterHall()
  await turnTo(635)
  await walk('d', 287)
  await walk('s', 417)
  await turnTo(1682, 590)
  const alongRow = await frame()
  await page.keyboard.press('e')
  await advance(700)
  assert.ok(sameView(alongRow, await frame()), 'no shortcut through the end chair')
})

async function approachChair(wall) {
  if (wall === 'windows') {
    await walk('w', 4000)
    await turnTo(100, 650)
  } else {
    await turnTo(635)
    await walk('s', 1160)
    await turnTo(1159, 650)
  }
}

async function sitBy(wall) {
  await approachChair(wall)
  await page.keyboard.press('e')
  await advance(700)
}

test('arrow keys and Escape leave the Player seated without opening the Music Player', async () => {
  await enterHall()
  await sitBy('doors')
  await turnTo(930, 600)
  const seated = await frame()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Escape')
  assert.ok(await page.locator('.music-player').isHidden())
  assert.ok(await page.locator('audio').evaluate(a => a.paused))
  await page.keyboard.press('e')
  await page.getByRole('button', { name: 'Вернуться в зал' }).click()
  await advance(700)
  assert.ok(sameView(seated, await frame()), 'same seated view after switching and returning')
  await page.keyboard.press('e')
  await advance(700)
  assert.ok(difference(seated, await frame()) > 2, 'still able to stand up')
})

for (const wall of ['windows', 'doors']) {
  test(`seated by the ${wall}, horizontal look stops at 90 degrees on each side until standing`, async () => {
    await enterHall()
    await sitBy(wall)
    const origin = wall === 'windows' ? 100 : 1159
    const sign = wall === 'windows' ? 1 : -1
    // Average fine details in the dancers and tree when comparing the two centre views.
    const straight = await frame('high')

    // A quarter turn takes just under 524 pixels at the game's mouse sensitivity.
    await turnTo(origin + sign * 500, 650)
    const almost = await frame()
    await turnTo(origin + sign * 524, 650)
    const edge = await frame()
    assert.ok(difference(almost, edge) > 0.5, 'can turn all the way to the side')
    await turnTo(origin + sign * 700, 650)
    assert.ok(sameView(edge, await frame()), 'cannot look behind the chair')
    await turnTo(origin + sign * 176, 650)
    // The mouse travels in whole pixels, so 524 px overshoots the centre by about 0.07°.
    assert.ok(difference(straight, await frame('high')) < 2.5, 'a quarter turn returns to centre')
    await turnTo(origin - sign * 348, 650)
    const opposite = await frame()
    assert.ok(difference(edge, opposite) > 5, 'can face the other side')
    await turnTo(origin - sign * 500, 650)
    assert.ok(sameView(opposite, await frame()), 'the other limit holds')
    await page.keyboard.press('e')
    await advance(700)
    const standing = await frame()
    await turnTo(origin - sign * 700, 650)
    assert.ok(difference(standing, await frame()) > 3, 'can turn past the limit while standing')
  })

}

test('the chair row stops a sideways step before the wall but leaves the entrance clear', async () => {
  await enterHall()
  await turnTo(635, 520)
  await walk('s', 1600)
  // From x = 4.83 the chairs stop us at 5.02 m. The wall is another 70 cm away.
  const chairs = await walk('d', 150)
  assert.ok(sameView(chairs, await walk('d', 250)), 'stopped at the chairs')
  const along = await walk('w', 1600)
  assert.ok(!sameView(chairs, along), 'walked along the row')
  assert.ok(difference(along, await walk('d', 300)) > 3, 'reached the entrance door')
})

test('the New Year Tree twinkles and casts changing warm light onto the Dance Floor after entry', async () => {
  await enterHall()
  const first = await frame('high')
  await advance(650)
  const middle = await frame('high')
  await advance(650)
  const later = await frame('high')
  // From the Hall Entrance, the tree is left of the windows, above its reflection.
  let bulbs = 0, floor = 0
  for (let y = 10; y < 42; y++) {
    for (let x = 11; x < 24; x++) {
      const i = (y * sampleSize.width + x) * 4
      const bright = [first, middle, later].reduce((a, b) => a[i] > b[i] ? a : b)
      const change = bright[i] - Math.min(first[i], middle[i], later[i])
      if (bright[i] < bright[i + 2] + 40) continue
      if (y < 32 && change > 15) bulbs++
      if (y >= 35 && change > 5) floor++
    }
  }
  assert.ok(bulbs >= 6, `expected twinkling lights, saw ${bulbs} changing samples`)
  assert.ok(floor >= 10, `expected warm spill below the tree, saw ${floor} changing samples`)
})

test('the New Year Tree blocks a direct approach and allows a diagonal step along its edge', async () => {
  await enterHall()
  await turnTo(635, 460)
  await walk('a', 2015)
  const edge = await walk('s', 700)
  assert.ok(sameView(edge, await walk('s', 400)), 'stopped at the tree')
  await page.keyboard.down('s')
  const around = await walk('a', 600)
  await page.keyboard.up('s')
  assert.ok(difference(edge, around) > 4, 'slid around the branches')
})

test('each Rear Riser tier has usable seats beside the centre aisle facing the Stage', async () => {
  await enterHall()
  await page.keyboard.press('b')
  await turnTo(635)
  await walk('a', 3100)
  await walk('s', 4250)
  await walk('d', 1088)
  const hint = page.getByRole('status').filter({ hasText: 'Сесть' })
  let mouseX = 635, mouseY = 360
  const steps = [{ side: 1, duration: 652 }, { side: -1, duration: 556 }, { side: 1, duration: 650, atDesk: true }]
  for (const { side, duration, atDesk } of steps) {
    // Climb in the middle, then turn to the first cushion on this tier.
    await walk('s', duration)
    if (atDesk) {
      mouseX += 1047
      mouseY += 245
      await turnTo(mouseX, mouseY)
      assert.ok(await hint.isHidden(), 'operator chair is reserved')
      assert.ok(await page.locator('#dj-hint').isVisible())
      const desk = await frame()
      await page.keyboard.press('e')
      assert.ok(await page.locator('.music-player').isVisible())
      await page.mouse.move(mouseX, mouseY)
      await returnToHall()
      await advance(700)
      assert.ok(difference(desk, await frame()) < 3, 'E leaves the player standing')
      assert.ok(difference(desk, await walk('w', 350)) < 3, 'cannot walk through the desk')
      await walk('a', 454)
    } else {
      mouseX += side * 667
      mouseY += 230
    }
    await turnTo(mouseX, mouseY)
    assert.ok(await hint.isVisible(), 'seat reachable from the stairs')
    await page.keyboard.press('e')
    await advance(700)
    assert.ok(await hint.isHidden())
    const seated = await frame()
    await page.keyboard.press('e')
    await advance(700)
    const upright = await frame()
    assert.ok(difference(seated, upright) > 2, 'stands facing the hall')
    assert.ok(sameView(upright, await walk('s', 300)), 'the row stops a backward step')
    await walk(side === 1 ? 'a' : 'd', 454)
  }
})

test('the rear door is reachable along the side aisle but the handrail blocks a sideways climb', async () => {
  await enterHall()
  // Keep the hall in view instead of sampling mostly dark floor on the CI renderer.
  await turnTo(635, 400)
  const entrance = await frame()
  await walk('s', 4930)
  await turnTo(-28, 552)
  const acrossRail = await frame()
  await page.keyboard.press('e')
  await advance(700)
  assert.ok(sameView(acrossRail, await frame()), 'cannot sit through the handrail')
  await turnTo(635, 400)
  const aisle = await walk('s', 1070)
  assert.ok(!sameView(entrance, aisle), 'walked past the chairs')
  const rail = await walk('a', 300)
  assert.ok(difference(aisle, rail) > 2, 'approached the rail')
  assert.ok(sameView(rail, await walk('a', 400)), 'stopped beside the Rear Riser')
  assert.ok(difference(rail, await walk('s', 400)) > 2, 'continued along the rail')
})

test('a short step away from a wall responds immediately after pushing against it', async () => {
  await enterHall()
  await turnTo(635, 480)
  await page.keyboard.press('KeyB')
  await page.keyboard.down('Shift')
  await hold('d', 1000)
  const wall = await frame()
  const away = await walk('a', 200)
  await page.keyboard.up('Shift')
  assert.ok(difference(wall, away) > 3, 'the first tap moves the player away')
})

test('quick steps cannot cross a handrail even at ten frames per second', async () => {
  await enterHall()
  await turnTo(635, 480)
  await page.keyboard.press('KeyB')
  await page.keyboard.down('ShiftRight')
  await walk('s', 3800)
  await page.keyboard.down('a')
  // Reach x ≈ 4.33 m just before contact. The next long frame would cross x = 4.
  await advance(290)
  const besideRail = await frame()
  await page.clock.fastForward(100)
  await page.keyboard.up('a')
  await page.keyboard.up('ShiftRight')
  await advance(500)
  assert.ok(sameView(besideRail, await frame()), 'still in the side aisle')
})

for (const { pace, quick, speed, brakingMs } of [
  { pace: 'walking', quick: false, speed: 2.4, brakingMs: 200 },
  { pace: 'quick steps without bob', quick: true, speed: 3.6, brakingMs: 300 },
]) {
  test(`${pace} around the New Year Tree and up and down the Rear Riser`, async () => {
    await enterHall()
    await turnTo(635, 490)
    // Average the fine floorboards before comparing the two ends of the route.
    const entrance = await frame('high')
    if (quick) {
      await page.keyboard.press('KeyB')
      await page.keyboard.down('Shift')
    }
    const duration = metres => Math.round(metres * 1000 / speed)
    async function crossEdge(key, metres) {
      await hold(key, duration(metres))
      await advance(brakingMs)
      const start = await frame()
      await advance(150)
      const middle = await frame()
      await advance(400)
      const settled = await frame()
      assert.ok(difference(start, middle) > 0.3, 'height changes after stopping')
      assert.ok(difference(middle, settled) > 1, 'height continues easing after 150 ms')
      await advance(300)
      assert.ok(sameView(settled, await frame()), 'the camera comes to rest')
      return settled
    }

    // Approach from the windows, stopping just beyond the first edge in each direction.
    await walk('a', duration(7.8))
    await walk('s', duration(10.2))
    await walk('d', duration(3))
    const firstStep = await crossEdge('s', 1.32)
    // Stop on the last tier just in front of the operator's desk.
    const top = await walk('s', duration(2.68))
    assert.ok(difference(firstStep, top) > 4, 'reached the top tier')
    await crossEdge('w', 2.72)
    await walk('w', duration(1.28))
    await walk('d', duration(3))
    await walk('w', duration(10.2))
    const back = await walk('d', duration(1.8), 'high')
    if (quick) await page.keyboard.up('Shift')
    assert.ok(sameView(entrance, back), 'returned on the door side')
  })
}
