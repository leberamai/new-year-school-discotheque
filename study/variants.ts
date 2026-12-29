import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { studentMotion } from './humanoit'

const base = '../private/characters/humanoit/student_01_woman'
const labels = { original: 'Оригинал', detail: 'Детальный', balanced: 'Баланс', compact: 'Компактный' }
type Variant = keyof typeof labels

async function loadStudent(loader: GLTFLoader, variant: Variant) {
  const file = base + (variant === 'original' ? '' : '-' + variant) + '.glb'
  const { scene } = await loader.loadAsync(file)
  scene.traverse(part => { part.castShadow = true })
  return { scene, animate: studentMotion(scene) }
}

type Student = Awaited<ReturnType<typeof loadStudent>>

export async function compareStudents(loader: GLTFLoader, show: (student: Student) => void) {
  loader.setMeshoptDecoder(MeshoptDecoder)
  const sizes = await fetch(base + '.variants.json', { cache: 'no-store' })
    .then(response => response.ok ? response.json() : null).catch(() => null)
  if (!sizes) {
    show(await loadStudent(loader, 'original'))
    return
  }
  const group = document.querySelector<HTMLElement>('#variants')!
  const warning = document.querySelector<HTMLElement>('#warning')!
  const buttons = new Map<Variant, HTMLButtonElement>()
  const cache = new Map<Variant, Promise<Student>>()
  const megabytes = (variant: Variant) => (sizes[variant] / 1e6).toFixed(2).replace('.', ',') + ' МБ'
  let requested: Variant
  async function select(variant: Variant) {
    requested = variant
    warning.textContent = ''
    const button = buttons.get(variant)!
    const size = button.querySelector('small')!
    button.setAttribute('aria-busy', 'true')
    size.textContent = 'Загрузка…'
    if (!cache.has(variant)) cache.set(variant, loadStudent(loader, variant))
    try {
      const student = await cache.get(variant)!
      if (requested !== variant) return
      show(student)
      buttons.forEach((item, key) => item.setAttribute('aria-pressed', String(key === variant)))
    } catch (error) {
      cache.delete(variant)
      if (requested === variant) {
        warning.textContent = 'Не удалось загрузить «' + labels[variant] + '». Попробуйте ещё раз.'
        console.error(error)
      }
    } finally {
      button.removeAttribute('aria-busy')
      size.textContent = megabytes(variant)
    }
  }
  for (const variant of Object.keys(labels) as Variant[]) {
    const button = document.createElement('button')
    button.textContent = labels[variant]
    button.setAttribute('aria-pressed', 'false')
    const size = document.createElement('small')
    size.textContent = megabytes(variant)
    button.append(size)
    button.onclick = () => select(variant)
    group.append(button)
    buttons.set(variant, button)
  }
  await select('balanced')
  group.hidden = false
}
