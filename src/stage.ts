import {
  Color, DoubleSide, Float32BufferAttribute, type Group,
  Mesh, MeshPhongMaterial, PlaneGeometry,
} from 'three'
import type { Box } from './hall'
import { model } from './layout'
import { woodenStep } from './surfaces'

const { ceiling, halfLength, halfWidth, stageFront, stageSteps, tread } = model
const deck = 0.6

export function addStage(room: Group, box: Box, varnish: MeshPhongMaterial) {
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
  }
}
