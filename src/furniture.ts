import {
  Color, Float32BufferAttribute, type Group, Mesh, MeshBasicMaterial, MeshPhongMaterial, PlaneGeometry, type Texture,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Box, Shadow } from './hall'
import { model } from './layout'
import { paint } from './surfaces'

export function veneer() {
  return paint(1024, 512, ctx => {
    const image = ctx.createImageData(1024, 512)
    for (let y = 0; y < image.height; y++) {
      const bend = 5 * Math.sin(y * 0.012) + 1.8 * Math.sin(y * 0.037)
      for (let x = 0; x < image.width; x++) {
        const u = x + bend * Math.cos(x * 0.016) + 5 * Math.sin(x * 0.045 + y * 0.006)
        const ribbon = Math.sin(u * 0.31) + 0.6 * Math.sin(u * 0.88)
        const pore = Math.pow(Math.abs(Math.sin(u * 1.32)), 10)
        const shade = 214 + 19 * ribbon + 13 * Math.sin(u * 0.115) - 32 * pore + Math.random() * 16
        const i = (y * image.width + x) * 4
        image.data[i] = image.data[i + 1] = image.data[i + 2] = shade
        image.data[i + 3] = 255
      }
    }
    ctx.putImageData(image, 0, 0)
  })
}

export function addFurniture(room: Group, box: Box, shadow: Shadow, wood: Texture) {
  const panels: RoundedBoxGeometry[] = []
  const panel: Panel = (x, y, z, w, h, d, tint, grain, tilt = 0, bevel = 0.006) => {
    const board = new RoundedBoxGeometry(w, h, d, bevel > 0.01 ? 3 : 1, bevel)
    const { position, uv } = board.attributes
    const colors = []
    const color = new Color(tint)
    // Project along the fibres in model units, carrying grain over the rounded edges.
    for (let i = 0; i < position.count; i++) {
      const a = position.getX(i), b = position.getY(i), c = position.getZ(i)
      const along = grain === 'x' ? a : grain === 'y' ? b : c
      uv.setXY(i, 0.5 + (a + b + c - along) / 1.85 + z * 0.13, 0.5 + along / 1.65)
      colors.push(color.r, color.g, color.b)
    }
    board.setAttribute('color', new Float32BufferAttribute(colors, 3))
    if (grain === 'z') board.rotateX(tilt)
    else board.rotateZ(tilt)
    panels.push(board.translate(x, y, z))
  }
  addPiano(box, shadow, panel)
  addDesk(room, box, shadow, panel)
  addRails(panel)
  const finish = new MeshPhongMaterial({
    map: wood, vertexColors: true, specular: 0x765948, shininess: 52,
  })
  room.add(new Mesh(mergeGeometries(panels), finish))
}

type Panel = (x: number, y: number, z: number, w: number, h: number, d: number,
  tint: number, grain: 'x' | 'y' | 'z', tilt?: number, bevel?: number) => void

function addRails(panel: Panel) {
  const { railXs, railWidth, rise, startZ, tiers, tierDepth, railHeight } = model.rearRiser
  const slope = -Math.atan2(rise, tierDepth)
  const length = tiers * Math.hypot(rise, tierDepth)
  for (const x of railXs) {
    for (let i = 0; i <= tiers; i++) {
      const z = startZ + i * tierDepth
      const top = railHeight + (i + 0.5) * rise
      panel(x, top / 2, z, railWidth, top, railWidth, 0xc57c49, 'y')
      const base = i * rise
      panel(x, base + 0.045, z, 0.106, 0.09, 0.106, 0x925333, 'y')
      panel(x, base + 0.093, z, 0.111, 0.016, 0.111, 0xe2a065, 'y')
    }
    const y = railHeight + (tiers + 1) * rise / 2
    const z = startZ + tiers * tierDepth / 2
    panel(x, y - 0.026, z, 0.103, 0.029, length + 0.115, 0x955431, 'z', slope)
    panel(x, y + 0.011, z, 0.122, 0.059, length + 0.15, 0xffbb72, 'z', slope, 0.021)
  }
}

function addPiano(box: Box, shadow: Shadow, panel: Panel) {
  const { x, z, top, depth } = model.piano
  const walnut = 0xc17a53
  const trim = 0x814330
  const brass = 0xe8b765
  shadow(x, 0.6, z, 1.82, 2.75)
  panel(x + 0.13, 1.18, z, 0.36, 1.12, 1.4, walnut, 'y')
  panel(x + 0.12, top - 0.02, z, 0.42, 0.04, depth, trim, 'z')
  panel(x + 0.12, 0.645, z, 0.4, 0.09, 1.44, trim, 'z')
  panel(x - 0.053, 0.947, z, 0.026, 0.49, 1.35, walnut, 'y')
  panel(x - 0.18, 1.256, z, 0.31, 0.095, 1.42, trim, 'z')
  // Tilted fallboard, music ledge and brass hinge above the keys.
  panel(x - 0.09, 1.435, z, 0.035, 0.15, 1.36, walnut, 'y', -0.43)
  panel(x - 0.14, 1.437, z, 0.08, 0.017, 0.61, trim, 'z')
  panel(x - 0.068, 1.505, z, 0.05, 0.032, 1.36, trim, 'z')
  box(x - 0.142, 1.366, z, 0.008, 0.012, 1.35, brass)
  for (const side of [-1, 1]) {
    panel(x + 0.125, 1.175, z + side * 0.707, 0.41, 1.13, 0.036, trim, 'y')
    panel(x - 0.2, 1.312, z + side * 0.69, 0.28, 0.12, 0.074, walnut, 'x')
    box(x - 0.14, 0.665, z + side * 0.06, 0.16, 0.017, 0.036, brass)
    box(x - 0.215, 0.667, z + side * 0.06, 0.05, 0.021, 0.045, brass)
  }
  // An upright keyboard faces the centre of the stage (-X), starting on A.
  for (let i = 0; i < 52; i++) {
    const keyZ = z + (i - 25.5) * 0.025
    box(x - 0.22, 1.32, keyZ, 0.19, 0.03, 0.024, 0xfff6db)
    if (i < 51 && i % 7 !== 1 && i % 7 !== 4) {
      box(x - 0.18, 1.35, keyZ + 0.0125, 0.11, 0.03, 0.015, 0x19141b)
    }
  }
}

function addDesk(room: Group, box: Box, shadow: Shadow, panel: Panel) {
  const { x, y, z, width, depth, height } = model.desk
  const top = y + height
  const front = z - depth / 2
  shadow(x, y, z, width * 1.55, depth * 1.9)
  panel(x, top - 0.018, z, width, 0.036, depth, 0xffc180, 'x')
  panel(x, top - 0.043, z, width - 0.02, 0.015, depth - 0.02, 0xa56337, 'x')
  panel(x, top - 0.237, front + 0.061, width - 0.17, 0.37, 0.024, 0xe29b5a, 'x')
  for (const side of [-1, 1]) {
    const legX = x + side * (width / 2 - 0.065)
    for (const offset of [front + 0.061, z + depth / 2 - 0.061]) {
      box(legX, y + height / 2 - 0.02, offset, 0.041, height - 0.04, 0.041, 0x505059)
      box(legX, y + 0.015, offset, 0.046, 0.03, 0.046, 0x201e23)
    }
    box(legX, top - 0.075, z, 0.04, 0.05, depth - 0.12, 0x505059)
  }
  // The operator faces the Stage. The audience sees the back of the laptop lid.
  shadow(x, top, z, 0.62, 0.45)
  box(x, top + 0.012, z, 0.37, 0.024, 0.26, 0xa1a0a5)
  box(x, top + 0.025, z - 0.035, 0.33, 0.004, 0.13, 0x26242c)
  for (let row = 0; row < 6; row++) {
    for (let key = -7; key <= 7; key++) {
      const space = row === 5 && Math.abs(key) <= 2
      if (space && key !== 0) continue
      box(x + key * 0.0215, top + 0.028, z - 0.088 + row * 0.021,
        space ? 0.105 : 0.019, 0.003, 0.018, 0x54535f)
    }
  }
  box(x, top + 0.025, z + 0.07, 0.115, 0.002, 0.071, 0x73757d)
  box(x, top + 0.134, z - 0.12, 0.37, 0.23, 0.019, 0x545667)
  box(x, top + 0.134, z - 0.108, 0.338, 0.19, 0.004, 0x7397ce)
  const indicator = new Mesh(new PlaneGeometry(0.045, 0.009), new MeshBasicMaterial({ color: 0x9acff5 }))
  indicator.rotation.y = Math.PI
  indicator.position.set(x, top + 0.134, z - 0.13)
  room.add(indicator)
}
