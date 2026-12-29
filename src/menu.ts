import type { StereoLevels } from './sound'
import { loadPlaylist, savePlaylist, type PlaylistChange } from './playlist'

// Check the actual file in the browser. Its extension and MIME type can both be wrong.
function probeDuration(file: File): Promise<number | undefined> {
  return new Promise(resolve => {
    const probe = document.createElement('video')
    probe.preload = 'auto'
    const url = URL.createObjectURL(file)
    function finish(seconds?: number) {
      probe.oncanplay = probe.onerror = null
      probe.removeAttribute('src')
      probe.load()
      URL.revokeObjectURL(url)
      resolve(seconds)
    }
    probe.oncanplay = () => finish(probe.videoWidth === 0 ? probe.duration : undefined)
    probe.onerror = () => finish()
    probe.src = url
  })
}

type Track = {
  file: File
  row: HTMLLIElement
  start: HTMLButtonElement
  status: HTMLElement
  ready: boolean
  duration?: number
}

function digits(value: number) {
  return String(value).padStart(2, '0')
}

function clock(seconds: number) {
  if (!Number.isFinite(seconds)) return '--:--'
  return digits(Math.floor(seconds / 60)) + ':' + digits(Math.floor(seconds % 60))
}

function setStatus(track: Track, status: 'Готов' | 'Не поддерживается' | 'Ошибка воспроизведения') {
  track.ready = status === 'Готов'
  track.start.disabled = !track.ready
  track.status.classList.toggle('error', !track.ready)
  track.status.textContent = status
}

function setupVolume(menu: HTMLElement, audio: HTMLAudioElement) {
  const volume = menu.querySelector<HTMLInputElement>('#volume')!
  const level = menu.querySelector('output')!
  const key = 'new-year-school-discotheque:volume'

  function applyVolume() {
    audio.volume = volume.valueAsNumber / 100
    level.value = volume.value + '%'
  }

  try {
    const saved = localStorage.getItem(key)
    if (saved !== null && /^(100|[1-9]?\d)$/.test(saved)) volume.value = saved
  } catch {
    // The browser may block access to site data.
  }
  applyVolume()
  volume.oninput = () => {
    applyVolume()
    try {
      localStorage.setItem(key, volume.value)
    } catch {
      // Keep the current volume even when storage is full or disabled.
    }
  }
}

export function showMenu(onEnter: () => void) {
  const menu = document.querySelector('main')!
  const player = menu.querySelector<HTMLElement>('.music-player')!
  const play = menu.querySelector<HTMLButtonElement>('#play')!
  const welcome = document.querySelector<HTMLElement>('#welcome')!
  welcome.onanimationend = () => { welcome.hidden = true }
  const input = menu.querySelector<HTMLInputElement>('input[type=file]')!
  const choose = menu.querySelector<HTMLButtonElement>('#choose')!
  const remember = menu.querySelector<HTMLInputElement>('#remember')!
  const storageStatus = menu.querySelector<HTMLElement>('.storage [role=status]')!
  const previous = menu.querySelector<HTMLButtonElement>('#previous')!
  const next = menu.querySelector<HTMLButtonElement>('#next')!
  const position = menu.querySelector<HTMLElement>('#position')!
  const now = menu.querySelector<HTMLElement>('#now')!
  const timer = menu.querySelector<HTMLElement>('[role=timer] span')!
  const duration = menu.querySelector<HTMLElement>('#duration')!
  const meters = menu.querySelectorAll('meter')
  const enter = menu.querySelector<HTMLButtonElement>('#enter')!
  const settings = menu.querySelector<HTMLButtonElement>('#settings')!
  const panel = menu.querySelector<HTMLElement>('#settings-panel')!
  const students = menu.querySelector<HTMLInputElement>('#students')!
  const controls = menu.querySelector('footer')!
  const list = menu.querySelector('ol')!
  const message = menu.querySelector<HTMLElement>('[role=alert]')!
  const audio = document.querySelector('audio')!
  const tracks: Track[] = []
  let current: Track | undefined
  let pendingTrackBatches = 0
  let saving = false
  let pendingChange: PlaylistChange | undefined

  function playlistChanged() {
    if (remember.checked && pendingChange !== 'enable') requestChange('update')
  }

  function requestChange(change: PlaylistChange) {
    pendingChange = change
    storageStatus.classList.remove('error')
    storageStatus.textContent = change === 'remove' ? 'Удаление…' : 'Сохранение…'
    void flushPlaylist()
  }

  async function flushPlaylist() {
    if (saving) return
    // Serialize edits and wait for the whole selection before replacing the saved order.
    while (pendingChange) {
      const change = pendingChange
      const removing = change === 'remove'
      if (change === 'update' && pendingTrackBatches) return
      saving = true
      pendingChange = !removing && pendingTrackBatches ? 'update' : undefined
      const files = removing || pendingTrackBatches ? [] : tracks.filter(track => track.ready).map(track => track.file)
      try {
        const applied = await savePlaylist(change, files)
        if (pendingChange) continue
        if (!applied) {
          remember.checked = false
          storageStatus.textContent = 'Сохранение отключено'
        } else if (removing) storageStatus.textContent = 'Копии удалены'
        else if (files.length < tracks.length) storageStatus.textContent = `Сохранено ${files.length} из ${tracks.length}`
        else storageStatus.textContent = files.length ? 'Сохранено' : ''
      } catch {
        if (change === 'enable' && remember.checked) {
          remember.checked = false
          pendingChange = undefined
        }
        if (!pendingChange) {
          storageStatus.classList.add('error')
          storageStatus.textContent = removing
            ? 'Не удалось удалить копии. Очистите данные сайта в браузере.'
            : 'Не удалось сохранить изменения. Музыка доступна в этом сеансе.'
        }
      } finally {
        saving = false
      }
    }
  }

  function showSettings(open: boolean) {
    panel.hidden = !open
    controls.hidden = enter.hidden = settings.hidden = open
    if (open) students.focus()
    else settings.focus()
  }
  settings.onclick = () => showSettings(true)
  panel.querySelector('button')!.onclick = () => showSettings(false)

  function ready(setStudents: (enabled: boolean) => void) {
    const key = 'new-year-school-discotheque:students'
    try {
      students.checked = localStorage.getItem(key) !== 'off'
    } catch {
      // Keep the default when storage is unavailable.
    }
    setStudents(students.checked)
    students.onchange = () => {
      setStudents(students.checked)
      try {
        localStorage.setItem(key, students.checked ? 'on' : 'off')
      } catch {
        // The setting still applies to this visit.
      }
    }
    menu.classList.remove('loading')
    menu.querySelector('#loading')!.remove()
    controls.hidden = enter.hidden = settings.hidden = false
  }

  function updateControls() {
    play.hidden = player.hidden || !!current
    play.disabled = list.inert || !tracks.some(track => track.ready)
    previous.disabled = next.disabled = list.inert || !current
  }

  function updateTrackDisplay() {
    const displayed = current ?? tracks.find(track => track.ready)
    const number = displayed ? tracks.indexOf(displayed) + 1 : 0
    position.textContent = digits(number) + ' / ' + digits(tracks.length)
    now.textContent = now.title = displayed?.file.name ?? (tracks.length ? 'Нет доступных треков' : 'Нет треков')
    duration.textContent = clock(displayed?.duration ?? 0)
  }

  function updateOrder() {
    updateTrackDisplay()
    tracks.forEach(({ row }, index) => {
      row.querySelector<HTMLButtonElement>('.up')!.disabled = index === 0
      row.querySelector<HTMLButtonElement>('.down')!.disabled = index === tracks.length - 1
    })
  }

  function move(track: Track, offset: 1 | -1) {
    const index = tracks.indexOf(track)
    const other = tracks[index + offset]
    if (!other) return
    tracks.splice(index, 1)
    tracks.splice(index + offset, 0, track)
    if (offset < 0) other.row.before(track.row)
    else other.row.after(track.row)
    updateOrder()
    playlistChanged()
    track.row.scrollIntoView({ block: 'nearest' })
  }

  function remove(track: Track) {
    const index = tracks.indexOf(track)
    tracks.splice(index, 1)
    track.row.remove()
    if (track === current) void playFrom(index)
    updateOrder()
    updateControls()
    playlistChanged()
  }

  updateTrackDisplay()
  audio.ontimeupdate = () => {
    timer.textContent = clock(audio.currentTime)
  }
  audio.ondurationchange = () => {
    if (current && Number.isFinite(audio.duration)) {
      current.duration = audio.duration
      duration.textContent = clock(audio.duration)
    }
  }
  previous.onclick = () => skip(-1)
  next.onclick = () => skip(1)
  setupVolume(menu, audio)
  choose.onclick = () => input.click()
  input.onchange = () => {
    const files = Array.from(input.files!)
    input.value = ''
    void addTracks(files)
    playlistChanged()
  }

  remember.onchange = () => requestChange(remember.checked ? 'enable' : 'remove')

  async function restore() {
    try {
      const files = await loadPlaylist()
      remember.checked = files !== undefined
      if (files) await addTracks(files)
    } catch {
      storageStatus.classList.add('error')
      storageStatus.textContent = 'Хранилище недоступно. Выберите музыку для этого сеанса.'
    } finally {
      choose.disabled = remember.disabled = false
    }
  }
  const playlistReady = restore()

  async function addTracks(files: File[]) {
    const added = files.map<Track>(file => {
      const row = document.createElement('li')
      const start = document.createElement('button')
      start.className = 'track'
      start.disabled = true
      start.ariaLabel = start.title = 'Воспроизвести ' + file.name
      const name = document.createElement('span')
      name.textContent = file.name
      const status = document.createElement('small')
      status.textContent = 'Проверка…'
      start.append(name, status)
      row.append(start)
      const track = { file, row, start, status, ready: false }
      start.onclick = () => {
        message.textContent = ''
        void playFrom(tracks.indexOf(track))
      }
      function action(className: string, label: string, run: () => void) {
        const button = document.createElement('button')
        button.className = className
        button.ariaLabel = button.title = label + ' ' + file.name
        button.onclick = run
        row.append(button)
      }
      action('up', 'Поднять', () => move(track, -1))
      action('down', 'Опустить', () => move(track, 1))
      action('remove', 'Удалить', () => remove(track))
      list.append(row)
      return track
    })
    tracks.push(...added)
    updateOrder()
    pendingTrackBatches++
    for (const track of added) {
      if (!track.row.isConnected) continue
      track.duration = await probeDuration(track.file)
      setStatus(track, track.duration !== undefined ? 'Готов' : 'Не поддерживается')
      updateTrackDisplay()
      updateControls()
    }
    pendingTrackBatches--
    void flushPlaylist()
  }

  function select(track?: Track) {
    if (current) {
      current.row.removeAttribute('aria-current')
      if (current.ready) current.status.textContent = 'Готов'
    }
    current = track
    timer.textContent = '00:00'
    updateTrackDisplay()
    updateControls()
    if (track) {
      track.row.setAttribute('aria-current', 'true')
      track.status.textContent = 'Играет'
    }
  }

  function skip(direction: 1 | -1): Promise<boolean> {
    return playFrom(current ? tracks.indexOf(current) + direction : 0, direction)
  }

  async function playFrom(start: number, direction: 1 | -1 = 1): Promise<boolean> {
    audio.onerror = null
    audio.onended = null
    for (let step = 0; step < tracks.length; step++) {
      const index = (start + step * direction + tracks.length) % tracks.length
      const track = tracks[index]
      if (!track.ready) continue
      select(track)
      if (audio.src) URL.revokeObjectURL(audio.src)
      const url = URL.createObjectURL(track.file)
      audio.src = url
      try {
        await audio.play()
      } catch {
        if (audio.src !== url) return false
        if (!audio.error) break
        setStatus(track, 'Ошибка воспроизведения')
        // The Playlist may have changed while the browser was opening this Track.
        return skip(direction)
      }
      if (audio.src !== url) return false
      audio.onended = () => skip(1)
      audio.onerror = () => {
        setStatus(track, 'Ошибка воспроизведения')
        void skip(1)
      }
      return true
    }
    select()
    if (audio.src) URL.revokeObjectURL(audio.src)
    audio.removeAttribute('src')
    audio.load()
    return false
  }

  window.addEventListener('keydown', event => {
    if (menu.hidden || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
    if (!panel.hidden && event.code === 'Escape') return showSettings(false)
    if (player.hidden) return
    if (event.code === 'Escape') {
      event.stopImmediatePropagation()
      return resume()
    }
    if (!current || event.target === menu.querySelector('#volume')) return
    if (event.code === 'ArrowLeft') void skip(-1)
    if (event.code === 'ArrowRight') void skip(1)
  })

  function resume() {
    menu.hidden = true
    player.hidden = play.hidden = true
    message.textContent = ''
    onEnter()
  }

  let firstVisit = true
  enter.onclick = () => {
    welcome.hidden = !firstVisit
    if (firstVisit) {
      settings.remove()
      panel.remove()
    }
    firstVisit = false
    resume()
  }

  play.onclick = async () => {
    message.textContent = ''
    list.inert = play.disabled = choose.disabled = true
    const started = await playFrom(0)
    list.inert = choose.disabled = false
    updateControls()
    if (player.hidden) return
    if (started) resume()
    else message.textContent = 'Не удалось включить музыку. Попробуйте ещё раз.'
  }

  function openMenu(dj = false) {
    welcome.hidden = true
    menu.classList.toggle('dj', dj)
    player.hidden = !dj
    updateControls()
    enter.textContent = 'Вернуться в зал'
    menu.hidden = false
    if (dj && !choose.disabled) choose.focus()
    else enter.focus()
  }

  function updateMeters(channels: StereoLevels) {
    if (player.hidden) return
    meters.forEach((meter, i) => {
      // Compress the RMS range so quieter passages are visible too.
      meter.value = current ? Math.sqrt(channels[i]) : 0
    })
  }

  return { ready, playlistReady, openMenu, updateMeters }
}
