import {
  BoxGeometry, CircleGeometry, DoubleSide, HemisphereLight, InstancedMesh, Matrix4, Color,
  Mesh, MeshBasicMaterial, MeshPhongMaterial, PlaneGeometry, PointLight, type Scene,
} from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { ceiling, entranceZ, halfLength, halfWidth, rearRiser, stageFront, stageSteps, tread } from './layout'
import { boards, ceilingTiles, winterSky } from './surfaces'
import { addNewYearTree } from './tree'

const wood = 0xa85e38
const trim = 0x6b3525
const plaster = 0xe4bfb4

export function buildHall(scene: Scene) {
  // Repeated solid blocks share one geometry, material and draw call.
  const blocks: { transform: Matrix4, color: Color }[] = []
  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    blocks.push({ transform: new Matrix4().makeScale(w, h, d).setPosition(x, y, z), color: new Color(color) })
  }

  function light(x: number, y: number, z: number, color: number, power: number, range: number) {
    const lamp = new PointLight(color, power, range)
    lamp.position.set(x, y, z)
    scene.add(lamp)
  }
  scene.add(new HemisphereLight(0xb2c4ff, 0xdfa6a6, 0.44))
  light(0, 1.6, -2.3, 0xff9740, 6, 6)
  light(0, 1.5, 2.3, 0xffb248, 6, 6)
  light(0, 4.4, -1.25, 0xffad52, 4, 5)
  light(0, 3.1, stageFront - 0.7, 0xffb379, 5, 8)
  light(halfWidth - 1.4, 2.3, entranceZ + 0.7, 0xffac78, 1.8, 6)

  const width = halfWidth * 2
  const length = halfLength * 2
  const tiles = ceilingTiles()
  tiles.repeat.set(width / 2.4, length / 2.4)
  const roof = new Mesh(new PlaneGeometry(width, length), new MeshPhongMaterial({ map: tiles }))
  roof.rotation.x = Math.PI / 2
  roof.position.y = ceiling
  const floor = new Reflector(new PlaneGeometry(width, length), {
    textureWidth: 512, textureHeight: 256, multisample: 0, clipBias: 0.001,
  })
  floor.rotation.x = -Math.PI / 2
  const grain = boards()
  grain.repeat.set(width / 1.8, length / 3.6)
  const parquet = new Mesh(new PlaneGeometry(width, length), new MeshPhongMaterial({
    map: grain, transparent: true, opacity: 0.82, shininess: 18, specular: 0x47332b,
  }))
  parquet.rotation.x = -Math.PI / 2
  parquet.position.y = 0.002
  parquet.renderOrder = 1
  scene.add(roof, floor, parquet)

  for (const sign of [-1, 1]) {
    box(sign * (halfWidth + 0.09), ceiling / 2, 0, 0.18, ceiling, length, plaster)
    box(0, ceiling / 2, sign * (halfLength + 0.09), width, ceiling, 0.18, plaster)
    box(sign * (halfWidth - 0.015), 0.065, 0, 0.03, 0.13, length, trim)
    box(0, 0.065, sign * (halfLength - 0.015), width, 0.13, 0.03, trim)
  }

  function door(x: number, z: number, span: number, wall: 'side' | 'rear') {
    function panel(offset: number, y: number, depth: number, w: number, h: number, color: number) {
      if (wall === 'rear') box(x + offset, y, z - depth, w, h, 0.04, color)
      else box(x - depth, y, z + offset, 0.04, h, w, color)
    }
    panel(0, 1.08, 0.025, span + 0.14, 2.16, trim)
    for (const side of [-1, 1]) {
      const center = side * span / 4
      panel(center, 1.05, 0.05, span / 2 - 0.015, 2.10, wood)
      for (const y of [0.55, 1.57]) {
        panel(center, y, 0.065, span / 2 - 0.18, 0.8, trim)
        panel(center, y, 0.075, span / 2 - 0.23, 0.74, 0x995436)
      }
      panel(side * 0.09, 1, 0.12, 0.04, 0.24, 0xe4b063)
    }
  }
  door(halfWidth, entranceZ, 1.5, 'side')
  door((halfWidth + rearRiser.halfWidth) / 2, halfLength, 1.4, 'rear')

  const sky = winterSky()
  const frame = 0xe8e5e1
  const bayCount = 6
  const bayDepth = length / bayCount
  const span = bayDepth - 0.6
  const sill = 0.82
  const head = ceiling - 0.65
  const midY = (sill + head) / 2
  for (let i = 0; i < bayCount; i++) {
    const z = -halfLength + (i + 0.5) * bayDepth
    light(-halfWidth + 0.6, midY, z, 0x5a93ff, 7, 8)
    const map = sky.clone()
    map.repeat.x = (span / (head - sill)) * (sky.image.height / sky.image.width)
    map.offset.x = i * 0.53
    const window = new Mesh(new PlaneGeometry(span, head - sill), new MeshBasicMaterial({ map }))
    window.rotation.y = Math.PI / 2
    window.position.set(-halfWidth + 0.01, midY, z)
    scene.add(window)
    box(-halfWidth + 0.09, sill - 0.01, z, 0.22, 0.08, span + 0.14, frame)
    box(-halfWidth + 0.05, midY, z, 0.08, 0.065, span, frame)
    for (let j = 0; j <= 4; j++) {
      box(-halfWidth + 0.05, midY, z + (j / 4 - 0.5) * span, 0.08, head - sill, 0.065, frame)
    }
    const slats = Math.round(span / 0.12)
    for (let j = 0; j < slats; j++) {
      const t = (j + 0.5) / slats
      const h = 0.85 + 0.3 * Math.cos(t * Math.PI * 4)
      box(-halfWidth + 0.14, head + 0.03 - h / 2, z + (t - 0.5) * span, 0.035, h, span / slats - 0.006, 0xde887b)
    }
  }

  const depth = halfLength + stageFront
  box(0, 0.3, stageFront - depth / 2, width, 0.6, depth, wood)
  box(0, 0.578, stageFront, width, 0.044, 0.04, 0xe09a58)
  for (let i = 0; i < stageSteps; i++) {
    const front = stageFront + (i + 1) * tread
    const h = 0.6 * (stageSteps - i) / (stageSteps + 1)
    box(0, h / 2, front - tread / 2, width - 1.2, h, tread, wood)
    box(0, h - 0.022, front, width - 1.16, 0.044, 0.04, 0xe09a58)
  }

  function curtain(x: number, y: number, z: number, w: number, h: number, color: number) {
    const cloth = new PlaneGeometry(w, h, Math.ceil(w * 28), 1)
    const vertices = cloth.attributes.position
    for (let i = 0; i < vertices.count; i++) {
      vertices.setZ(i, 0.048 * Math.sin(vertices.getX(i) * 33))
    }
    cloth.computeVertexNormals()
    const mesh = new Mesh(cloth, new MeshPhongMaterial({ color, side: DoubleSide }))
    mesh.position.set(x, y, z)
    scene.add(mesh)
  }
  const curtainHeight = ceiling - 0.6
  const curtainY = ceiling - curtainHeight / 2
  curtain(0, curtainY, -halfLength + 0.45, width, curtainHeight, 0xfde3ba)
  curtain(0, ceiling - 0.45, stageFront - 0.1, width, 0.9, 0xe28264)
  for (const side of [-1, 1]) {
    curtain(side * (halfWidth - 0.85), curtainY, stageFront - 1.1, 1.7, curtainHeight, 0xe28264)
    const speakerX = side * (halfWidth - 1)
    const speakerZ = stageFront - 0.56
    box(speakerX, 0.95, speakerZ, 0.82, 0.7, 0.75, trim)
    box(speakerX, 1.63, speakerZ, 0.82, 0.66, 0.75, 0x1b1d26)
    box(speakerX, 2.26, speakerZ, 0.58, 0.58, 0.58, 0x141822)
    const woofer = new Mesh(new CircleGeometry(0.21, 24), new MeshPhongMaterial({ color: 0x424251 }))
    woofer.position.set(speakerX, 2.21, speakerZ + 0.3)
    scene.add(woofer)
  }
  const pianoX = halfWidth - 2.02
  box(pianoX, 1.19, stageFront - 1.59, 1.44, 1.18, 0.39, 0x542821)
  box(pianoX, 1.36, stageFront - 1.28, 1.44, 0.13, 0.32, trim)
  box(pianoX, 1.44, stageFront - 1.2, 1.32, 0.025, 0.15, 0xffffe4)
  for (let i = 0; i < rearRiser.tiers; i++) {
    const h = (i + 1) * rearRiser.rise
    const z = rearRiser.startZ + (i + 0.5) * rearRiser.tierDepth
    box(0, h / 2, z, rearRiser.halfWidth * 2, h, rearRiser.tierDepth, wood)
  }

  const solids = new InstancedMesh(new BoxGeometry(), new MeshPhongMaterial(), blocks.length)
  blocks.forEach(({ transform, color }, i) => {
    solids.setMatrixAt(i, transform)
    solids.setColorAt(i, color)
  })
  scene.add(solids)
  addNewYearTree(scene)
}
