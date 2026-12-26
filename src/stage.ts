import {
  Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, type Group, InstancedMesh,
  Matrix4, Mesh, MeshPhongMaterial, PlaneGeometry, QuadraticBezierCurve3, Vector3,
} from 'three'
import type { Box } from './hall'
import { model } from './layout'
import { paint, woodenStep } from './surfaces'

const { ceiling, halfLength, halfWidth, stage } = model
const { front: stageFront, steps: stageSteps, tread, height: deck, backdrop } = stage

export function addStage(room: Group, box: Box, varnish: MeshPhongMaterial) {
  for (let i = 0; i <= stageSteps; i++) {
    const front = stageFront + i * tread
    const width = 2 * (i ? stage.stairHalfWidth : halfWidth)
    const depth = i ? tread : halfLength + stageFront
    const h = deck * (1 - i / (stageSteps + 1))
    const step = new Mesh(woodenStep(width, h, depth, i), varnish)
    step.position.set(0, h / 2, front - depth / 2)
    room.add(step)
    box(0, h - 0.018, front, width, 0.036, 0.04, 0xffdfa1)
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
      position.setXYZ(i, u, -drop * (height + sag), wave * stage.foldDepth)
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
  curtain(0, backdrop, halfWidth * 2, ceiling - deck, 0xffefd8)
  addPaperDecorations(room, backdrop)
  curtain(0, stageFront - 0.1, halfWidth * 2, 0.54, 0xff9875, true)
  for (const side of [-1, 1]) {
    stage.curtains.forEach(({ x, z, width }, index) => {
      curtain(side * x, z, width, ceiling - deck, index ? 0xff9875 : 0xfc8965)
    })
  }
}

function addPaperDecorations(room: Group, backdrop: number) {
  // Alternate the tilt of neighbouring paper loops so they interlock.
  const loops: Matrix4[] = []
  for (const [left, right, dip, offset] of [
    [-3, -1.58, 0.5, 0.12], [-2.38, -0.43, 0.87, 0.22], [0.96, 3, 0.63, 0.12],
  ]) {
    const z = backdrop + offset
    const chain = new QuadraticBezierCurve3(
      new Vector3(left, 3.18, z), new Vector3((left + right) / 2, 3.18 - 2 * dip, z),
      new Vector3(right, 3.18, z),
    )
    const count = Math.round(chain.getLength() / 0.099)
    for (let i = 0; i <= count; i++) {
      const t = i / count
      const tangent = chain.getTangentAt(t)
      const tilt = (i % 2 ? 0.92 : -0.65) + 0.24 * Math.sin(i * 1.7)
      loops.push(new Matrix4().makeRotationZ(Math.atan2(tangent.y, tangent.x))
        .multiply(new Matrix4().makeRotationX(tilt)).setPosition(chain.getPointAt(t)))
    }
  }
  const strip = new CylinderGeometry(0.067, 0.067, 0.036, 16, 1, true)
    .rotateX(Math.PI / 2).scale(1, 0.65, 1)
  const links = new InstancedMesh(strip, new MeshPhongMaterial({
    side: DoubleSide, shininess: 4, emissive: 0x160f0c,
  }), loops.length)
  const colors = [0xff6255, 0xffd744, 0x4db6ff, 0xff9662, 0x86deb0, 0xff7aaf].map(hex => new Color(hex))
  loops.forEach((matrix, i) => {
    links.setMatrixAt(i, matrix)
    links.setColorAt(i, colors[i % colors.length])
  })
  room.add(links)

  // Unfold the same cuts around the centre of each sheet of paper.
  const sheet = new PlaneGeometry()
  const branch = new Path2D(`
    M-19 0 L-26 -48 -53 -62 -49 -76 -12 -61 -12 -77 -34 -94 -23 -100 -11 -91 0 -124
    L11 -91 23 -100 34 -94 12 -77 12 -61 49 -76 53 -62 26 -48 19 0 Z
    M0 -18 L-11 -39 0 -56 11 -39 Z
  `)
  for (const arms of [6, 8]) {
    const map = paint(256, 256, ctx => {
      ctx.translate(128, 128)
      for (let i = 0; i < arms; i++) {
        ctx.save()
        ctx.scale(6 / arms, 1)
        ctx.fillStyle = i % 2 ? '#fffbf3' : '#dee8ff'
        ctx.fill(branch, 'evenodd')
        ctx.restore()
        ctx.rotate(Math.PI * 2 / arms)
      }
    })
    const paper = new MeshPhongMaterial({ map, alphaTest: 0.4, emissive: 0x403948, shininess: 4 })
    const flakes = arms === 6
      ? [[-2.6, 2.07, 0.43], [-0.76, 1.73, 0.34], [0.23, 2.65, 0.49], [2.48, 2.04, 0.38]]
      : [[-1.52, 2.87, 0.29], [1.12, 2.03, 0.41], [2.02, 2.98, 0.3]]
    for (const [x, y, size] of flakes) {
      const flake = new Mesh(sheet, paper)
      flake.position.set(x, y, backdrop + 0.06)
      flake.scale.setScalar(size)
      flake.rotation.z = x * 0.7
      room.add(flake)
    }
  }
}
