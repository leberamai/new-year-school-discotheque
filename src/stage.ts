import {
  Color, DoubleSide, Float32BufferAttribute, type Group, LatheGeometry,
  Mesh, MeshBasicMaterial, MeshPhongMaterial, PlaneGeometry, Vector2,
} from 'three'
import type { Box, Shadow } from './hall'
import { model } from './layout'
import { woodenStep } from './surfaces'

const { ceiling, halfLength, halfWidth, stageFront, stageSteps, tread } = model
const deck = 0.6

export function addStage(room: Group, box: Box, varnish: MeshPhongMaterial, shadow: Shadow) {
  for (let i = 0; i <= stageSteps; i++) {
    const front = stageFront + i * tread
    const width = i ? 9.6 : halfWidth * 2
    const depth = i ? tread : halfLength + stageFront
    const h = deck * (1 - i / (stageSteps + 1))
    const step = new Mesh(woodenStep(width, h, depth, i), varnish)
    step.position.set(0, h / 2, front - depth / 2)
    room.add(step)
    box(0, h - 0.018, front, width, 0.036, 0.04, 0xe8aa60)
    box(0, h - 0.045, front, width, 0.018, 0.01, 0x754025)
  }

  const fabric = new MeshPhongMaterial({ side: DoubleSide, vertexColors: true })
  function curtain(x: number, z: number, width: number, height: number, color: number, valance = false) {
    const cloth = new PlaneGeometry(width, height, Math.ceil(width * 48), valance ? 24 : 8)
    const { position, uv } = cloth.attributes
    const colors = []
    for (let i = 0; i < position.count; i++) {
      const u = position.getX(i)
      const drop = 1 - uv.getY(i)
      const wave = Math.sin(34 * u + 1.8 * drop * Math.sin(u * 5) + 0.65 * Math.sin(u * 9))
      const sag = valance ? 0.045 * Math.cos(u * 1.6) : 0
      position.setXYZ(i, u, -drop * (height + sag), wave * 0.047)
      // Give the folds depth even when the stage receives only ambient light.
      const tint = new Color(valance && drop > 0.9 ? 0xffe8c9 : color)
      colors.push(...tint.multiplyScalar((0.68 + 0.32 * wave) * (0.58 + 0.42 * Math.sin(drop * Math.PI))).toArray())
    }
    cloth.setAttribute('color', new Float32BufferAttribute(colors, 3))
    cloth.computeVertexNormals()
    const mesh = new Mesh(cloth, fabric)
    mesh.position.set(x, ceiling, z)
    room.add(mesh)
  }
  curtain(0, -halfLength + 0.45, halfWidth * 2, ceiling - deck, 0xffefd8)
  curtain(0, stageFront - 0.1, halfWidth * 2, 0.54, 0xff9875, true)
  for (const side of [-1, 1]) {
    curtain(side * 3.6, stageFront - 2.45, 0.95, ceiling - deck, 0xfc8965)
    curtain(side * 4.9, stageFront - 1.15, 1, ceiling - deck, 0xff9875)

    const x = side * 4.4
    const z = stageFront - 0.56
    shadow(x, deck, z, 2, 1.12)
    box(x, 0.95, z, 0.76, 0.7, 0.7, 0x784332)
    box(x, 1.59, z, 0.82, 0.58, 0.75, 0x181922)
    box(x, 1.59, z + 0.38, 0.77, 0.53, 0.012, 0x373741)
    box(x, 2.22, z, 0.57, 0.68, 0.56, 0x20212a)
    box(x, 2.45, z + 0.285, 0.39, 0.1, 0.015, 0x080914)
    const cone = new LatheGeometry([
      new Vector2(0, 0.04), new Vector2(0.055, 0.01), new Vector2(0.18, 0.05),
      new Vector2(0.2, 0.035), new Vector2(0.217, 0.05), new Vector2(0.22, 0),
    ], 32)
    const woofer = new Mesh(cone, new MeshPhongMaterial({ color: 0x484956, side: DoubleSide }))
    woofer.rotation.x = Math.PI / 2
    woofer.position.set(x, 2.15, z + 0.28)
    room.add(woofer)
  }
  addPiano(box, shadow)
  addDesk(room, box, shadow)
}

function addPiano(box: Box, shadow: Shadow) {
  const x = 3.38
  const z = stageFront - 1.46
  const walnut = 0x783f2a
  const trim = 0x532a20
  shadow(x, deck, z, 2, 2.9)
  box(x + 0.13, 1.18, z, 0.37, 1.16, 1.44, walnut)
  box(x + 0.12, 1.76, z, 0.41, 0.04, 1.45, trim)
  box(x - 0.08, 1.42, z, 0.07, 0.12, 1.4, trim)
  box(x - 0.18, 1.24, z, 0.3, 0.13, 1.44, walnut)
  for (const side of [-1, 1]) {
    box(x - 0.28, 0.89, z + side * 0.68, 0.05, 0.58, 0.055, trim)
    box(x - 0.18, 0.64, z + side * 0.06, 0.26, 0.025, 0.04, 0xe2b16b)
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

function addDesk(room: Group, box: Box, shadow: Shadow) {
  const x = -1.8
  const z = stageFront - 1.15
  const metal = 0x282431
  shadow(x, deck, z, 3.2, 1.95)
  box(x, 1.33, z, 1.2, 0.04, 0.6, 0xe6aa66)
  box(x, 1.16, z + 0.22, 1.08, 0.28, 0.035, 0xc4884d)
  for (const side of [-1, 1]) {
    for (const offset of [-0.22, 0.22]) box(x + side * 0.53, 0.96, z + offset, 0.04, 0.72, 0.04, metal)
  }
  // The operator sees the display. From the hall only the lid and a small indicator are visible.
  box(x, 1.365, z, 0.37, 0.03, 0.26, 0x7a7a82)
  box(x, 1.49, z + 0.12, 0.37, 0.23, 0.022, 0x414453)
  box(x, 1.49, z + 0.108, 0.338, 0.19, 0.004, 0x7397ce)
  const indicator = new Mesh(new PlaneGeometry(0.045, 0.012), new MeshBasicMaterial({ color: 0x9acff5 }))
  indicator.position.set(x, 1.49, z + 0.132)
  room.add(indicator)
}
