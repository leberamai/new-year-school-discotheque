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

type Track = { file: File, status: HTMLElement, ready: boolean }

function setStatus(track: Track, status: 'Готов' | 'Не поддерживается' | 'Ошибка воспроизведения') {
  track.ready = status === 'Готов'
  track.status.className = track.ready ? 'ready' : 'error'
  track.status.textContent = status
}

export function showMenu(onEnter: () => void) {
  const menu = document.querySelector('main')!
  const input = menu.querySelector('input')!
  const choose = menu.querySelector<HTMLButtonElement>('#choose')!
  const enter = menu.querySelector<HTMLButtonElement>('#enter')!
  const list = menu.querySelector('ol')!
  const message = menu.querySelector<HTMLElement>('[role=alert]')!
  const audio = document.querySelector('audio')!
  const tracks: Track[] = []
  let starting = false

  menu.hidden = false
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
      list.append(row)
      return { file, status, ready: false }
    })
    tracks.push(...added)
    for (const track of added) {
      setStatus(track, await canPlay(track.file) ? 'Готов' : 'Не поддерживается')
      if (track.ready && !starting) enter.disabled = false
    }
  }

  async function playNext(after = -1): Promise<boolean> {
    audio.onerror = null
    for (let step = 1; step <= tracks.length; step++) {
      const index = (after + step) % tracks.length
      const track = tracks[index]
      if (!track.ready) continue
      if (audio.src) URL.revokeObjectURL(audio.src)
      audio.src = URL.createObjectURL(track.file)
      try {
        await audio.play()
      } catch {
        if (!audio.error) return false
        setStatus(track, 'Ошибка воспроизведения')
        continue
      }
      audio.onended = () => playNext(index)
      audio.onerror = () => {
        setStatus(track, 'Ошибка воспроизведения')
        void playNext(index)
      }
      return true
    }
    return false
  }

  enter.onclick = async () => {
    starting = true
    enter.disabled = choose.disabled = true
    message.textContent = ''
    if (!await playNext()) {
      message.textContent = 'Не удалось включить музыку. Попробуйте ещё раз.'
      starting = false
      choose.disabled = false
      enter.disabled = !tracks.some(track => track.ready)
      return
    }
    menu.hidden = true
    onEnter()
  }
}
