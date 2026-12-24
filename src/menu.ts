// Check the actual file in the browser. Its extension and MIME type can both be wrong.
function canPlay(file: File): Promise<boolean> {
  if (file.type.startsWith('video/')) return Promise.resolve(false)
  return new Promise(resolve => {
    const probe = new Audio()
    const url = URL.createObjectURL(file)
    function finish(ready: boolean) {
      URL.revokeObjectURL(url)
      resolve(ready)
    }
    probe.oncanplay = () => finish(true)
    probe.onerror = () => finish(false)
    probe.src = url
  })
}

export function showMenu(onEnter: () => void) {
  const menu = document.querySelector('main')!
  const input = menu.querySelector('input')!
  const choose = menu.querySelector<HTMLButtonElement>('#choose')!
  const enter = menu.querySelector<HTMLButtonElement>('#enter')!
  const list = menu.querySelector('ol')!
  const message = menu.querySelector<HTMLElement>('[role=alert]')!
  const audio = document.querySelector('audio')!
  const tracks: { file: File, status: HTMLElement, ready: boolean }[] = []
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
      track.ready = await canPlay(track.file)
      track.status.className = track.ready ? 'ready' : 'error'
      track.status.textContent = track.ready ? 'Готов' : 'Не поддерживается'
      if (track.ready && !starting) enter.disabled = false
    }
  }

  async function play(index: number) {
    const track = tracks[index]
    if (audio.src) URL.revokeObjectURL(audio.src)
    audio.src = URL.createObjectURL(track.file)
    await audio.play()
    audio.onended = () => {
      const next = tracks.findIndex((item, i) => i > index && item.ready)
      void play(next < 0 ? tracks.findIndex(item => item.ready) : next)
    }
  }

  enter.onclick = async () => {
    starting = true
    enter.disabled = choose.disabled = true
    message.textContent = ''
    const first = tracks.findIndex(track => track.ready)
    try {
      await play(first)
    } catch {
      if (audio.error) {
        const track = tracks[first]
        track.ready = false
        track.status.className = 'error'
        track.status.textContent = 'Ошибка воспроизведения'
      }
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
