// Check the actual file in the browser. Its extension and MIME type can both be wrong.
function canPlay(file: File): Promise<boolean> {
  return new Promise(resolve => {
    const probe = document.createElement('video')
    probe.preload = 'auto'
    const url = URL.createObjectURL(file)
    function finish(ready: boolean) {
      probe.oncanplay = probe.onerror = null
      probe.removeAttribute('src')
      probe.load()
      URL.revokeObjectURL(url)
      resolve(ready)
    }
    probe.oncanplay = () => finish(probe.videoWidth === 0)
    probe.onerror = () => finish(false)
    probe.src = url
  })
}

type Track = { file: File, row: HTMLLIElement, status: HTMLElement, ready: boolean }

function setStatus(track: Track, status: 'Готов' | 'Не поддерживается' | 'Ошибка воспроизведения') {
  track.ready = status === 'Готов'
  track.status.className = track.ready ? 'ready' : 'error'
  track.status.textContent = status
}

export function showMenu(onEnter: () => void) {
  const menu = document.querySelector('main')!
  const input = menu.querySelector<HTMLInputElement>('input[type=file]')!
  const volume = menu.querySelector<HTMLInputElement>('#volume')!
  const level = menu.querySelector('output')!
  const choose = menu.querySelector<HTMLButtonElement>('#choose')!
  const enter = menu.querySelector<HTMLButtonElement>('#enter')!
  const list = menu.querySelector('ol')!
  const message = menu.querySelector<HTMLElement>('[role=alert]')!
  const audio = document.querySelector('audio')!
  const tracks: Track[] = []
  let starting = false
  let current: Track | undefined

  function updateControls() {
    enter.disabled = starting || !tracks.some(track => track.ready)
    tracks.forEach(({ row }, index) => {
      row.querySelector<HTMLButtonElement>('.up')!.disabled = index === 0
      row.querySelector<HTMLButtonElement>('.down')!.disabled = index === tracks.length - 1
    })
  }

  function move(track: Track, offset: number) {
    const index = tracks.indexOf(track)
    const other = tracks[index + offset]
    if (!other) return
    tracks.splice(index, 1)
    tracks.splice(index + offset, 0, track)
    if (offset < 0) other.row.before(track.row)
    else other.row.after(track.row)
    updateControls()
    track.row.scrollIntoView({ block: 'nearest' })
  }

  function remove(track: Track) {
    const index = tracks.indexOf(track)
    tracks.splice(index, 1)
    track.row.remove()
    if (track === current) void playNext(1, index - 1)
    updateControls()
  }

  menu.hidden = false
  volume.oninput = () => {
    audio.volume = volume.valueAsNumber / 100
    level.value = volume.value + '%'
  }
  choose.onclick = () => input.click()
  input.onchange = async () => {
    const files = Array.from(input.files!)
    input.value = ''
    const added = files.map(file => {
      const row = document.createElement('li')
      const name = document.createElement('span')
      name.textContent = name.title = file.name
      const status = document.createElement('small')
      status.textContent = 'Проверка…'
      row.append(name, status)
      const track = { file, row, status, ready: false }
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
    updateControls()
    for (const track of added) {
      if (!track.row.isConnected) continue
      setStatus(track, await canPlay(track.file) ? 'Готов' : 'Не поддерживается')
      updateControls()
    }
  }

  function select(track?: Track) {
    if (current) {
      current.row.removeAttribute('aria-current')
      if (current.ready) current.status.textContent = 'Готов'
    }
    current = track
    if (track) {
      track.row.setAttribute('aria-current', 'true')
      track.status.textContent = 'Играет'
    }
  }

  async function playNext(direction = 1, after = current ? tracks.indexOf(current) : -1): Promise<boolean> {
    audio.onerror = null
    audio.onended = null
    for (let step = 1; step <= tracks.length; step++) {
      const index = (after + step * direction + tracks.length) % tracks.length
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
        continue
      }
      if (audio.src !== url) return false
      audio.onended = () => playNext()
      audio.onerror = () => {
        setStatus(track, 'Ошибка воспроизведения')
        void playNext()
      }
      return true
    }
    select()
    if (audio.src) URL.revokeObjectURL(audio.src)
    audio.removeAttribute('src')
    audio.load()
    updateControls()
    return false
  }

  window.addEventListener('keydown', event => {
    if (!menu.hidden || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.code === 'ArrowLeft') void playNext(-1)
    if (event.code === 'ArrowRight') void playNext()
  })

  enter.onclick = async () => {
    starting = true
    list.inert = enter.disabled = choose.disabled = true
    message.textContent = ''
    if (!current && !await playNext()) {
      message.textContent = 'Не удалось включить музыку. Попробуйте ещё раз.'
      starting = false
      list.inert = choose.disabled = false
      updateControls()
      return
    }
    menu.hidden = true
    onEnter()
  }

  return function openMenu() {
    starting = false
    list.inert = choose.disabled = false
    updateControls()
    menu.classList.add('settings')
    menu.querySelector('h1')!.textContent = 'Плейлист'
    enter.textContent = 'Вернуться в зал'
    menu.hidden = false
    enter.focus()
  }
}
