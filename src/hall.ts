import {
  BoxGeometry, CircleGeometry, DoubleSide, Group, HemisphereLight, InstancedMesh, Matrix4, Color,
  Mesh, MeshBasicMaterial, MeshPhongMaterial, PlaneGeometry, PointLight, SphereGeometry, type Scene,
} from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { hallScale, model } from './layout'
import { boards, ceilingTiles, winterSky } from './surfaces'
import { addNewYearTree } from './tree'

const wood = 0xa85e38
const trim = 0x6b3525
const plaster = 0xe4bfb4

export function buildHall(scene: Scene) {
  const { ceiling, entranceZ, halfLength, halfWidth, rearRiser, stageFront, stageSteps, tread } = model
  const room = new Group()
  room.scale.setScalar(hallScale)
  scene.add(room)
  // Repeated solid blocks share one geometry, material and draw call.
  const blocks: { transform: Matrix4, color: Color }[] = []
  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: number) {
    blocks.push({ transform: new Matrix4().makeScale(w, h, d).setPosition(x, y, z), color: new Color(color) })
  }

  function light(x: number, y: number, z: number, color: number, power: number, range: number) {
    // Point light intensity falls with the square of the distance.
    const lamp = new PointLight(color, power * hallScale ** 2, range * hallScale)
    lamp.position.set(x, y, z)
    room.add(lamp)
  }
  scene.add(new HemisphereLight(0xb2c4ff, 0xdfa6a6, 0.44))
  light(0, 1.6, -1.75, 0xff9740, 5, 6)
  light(0, 1.5, 1.9, 0xffb248, 5, 6)
  light(0, 2.3, stageFront - 0.7, 0xffb379, 3, 7)
  light(4, 2.3, -2, 0xffac78, 1.8, 6)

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
  room.add(roof, floor, parquet)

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
  const rearDoorX = (halfWidth + rearRiser.halfWidth) / 2
  for (const side of [-1, 1]) door(side * rearDoorX, halfLength, 1.4, 'rear')

  const sky = winterSky()
  const frame = 0xe8e5e1
  const bays = [[-6.6, 2.1], [-3.75, 2.4], [-0.55, 3.2], [3.05, 3.2], [6.65, 3.2]]
  // Spread the extra wall length evenly across the four gaps between windows.
  const originalLength = 18
  const gapCount = bays.length - 1
  const extraGap = (length - originalLength) / gapCount
  for (const [i, [originalZ, span]] of bays.entries()) {
    const z = originalZ + (i - gapCount / 2) * extraGap
    if (i > 0) light(-4.8, 2, z, 0x5a93ff, 5, 7)
    const map = sky.clone()
    map.offset.x = i * 0.37
    const window = new Mesh(new PlaneGeometry(span, 2.5), new MeshBasicMaterial({ map }))
    window.rotation.y = Math.PI / 2
    window.position.set(-halfWidth + 0.01, 2.07, z)
    room.add(window)
    box(-halfWidth + 0.09, 0.81, z, 0.22, 0.08, span + 0.14, frame)
    box(-halfWidth + 0.05, 2.7, z, 0.08, 0.055, span, frame)
    for (let j = 0; j <= 4; j++) {
      box(-halfWidth + 0.05, 2.07, z + (j / 4 - 0.5) * span, 0.08, 2.5, 0.065, frame)
    }
    const slats = Math.round(span / 0.12)
    for (let j = 0; j < slats; j++) {
      const t = (j + 0.5) / slats
      const h = 0.58 + 0.21 * Math.cos(t * Math.PI * 4)
      box(-halfWidth + 0.14, 3.35 - h / 2, z + (t - 0.5) * span, 0.035, h, span / slats - 0.006, 0xde887b)
    }
  }

  const depth = halfLength + stageFront
  box(0, 0.3, stageFront - depth / 2, width, 0.6, depth, wood)
  box(0, 0.578, stageFront, width, 0.044, 0.04, 0xe09a58)
  for (let i = 0; i < stageSteps; i++) {
    const front = stageFront + (i + 1) * tread
    const h = 0.6 * (stageSteps - i) / (stageSteps + 1)
    box(0, h / 2, front - tread / 2, 9.6, h, tread, wood)
    box(0, h - 0.022, front, 9.64, 0.044, 0.04, 0xe09a58)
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
    room.add(mesh)
  }
  curtain(0, 2.1, -halfLength + 0.45, width, 3, 0xfde3ba)
  curtain(0, 3.31, stageFront - 0.1, width, 0.58, 0xe28264)
  const speakerZ = stageFront - 0.56
  for (const side of [-1, 1]) {
    curtain(side * 4.6, 2.1, stageFront - 1.1, 1.6, 3, 0xe28264)
    box(side * 4.4, 0.95, speakerZ, 0.82, 0.7, 0.75, trim)
    box(side * 4.4, 1.63, speakerZ, 0.82, 0.66, 0.75, 0x1b1d26)
    box(side * 4.4, 2.26, speakerZ, 0.58, 0.58, 0.58, 0x141822)
    const woofer = new Mesh(new CircleGeometry(0.21, 24), new MeshPhongMaterial({ color: 0x424251 }))
    woofer.position.set(side * 4.4, 2.21, speakerZ + 0.3)
    room.add(woofer)
  }
  // The piano runs front to back with its keys facing the centre of the stage (-X).
  const pianoX = 3.38
  const pianoZ = stageFront - 1.46
  box(pianoX + 0.13, 1.19, pianoZ, 0.39, 1.18, 1.44, 0x542821)
  box(pianoX - 0.18, 1.36, pianoZ, 0.32, 0.13, 1.44, trim)
  box(pianoX - 0.26, 1.44, pianoZ, 0.15, 0.025, 1.32, 0xffffe4)

  const { chairs } = model
  const seatCount = chairs.rows.reduce((total, row) => total + row.count, 0)
  const metal = 0x171721
  const fabric = 0x373544
  // Two nested ovals per chair give the padded backs a narrow dark rim.
  const backs = new InstancedMesh(new SphereGeometry(1, 20, 16),
    new MeshPhongMaterial({ shininess: 36 }), seatCount * 2)
  let index = 0
  for (const { x, firstZ, count } of chairs.rows) {
    // Leave room for the window sill behind the backrest.
    const backX = x + Math.sign(x) * (chairs.depth / 2 - 0.12)
    for (let i = 0; i < count; i++) {
      const z = firstZ + i * chairs.spacing
      box(x, chairs.seatHeight - 0.035, z, chairs.depth, 0.07, chairs.width, fabric)
      for (const side of [-1, 1]) {
        const legZ = z + side * (chairs.width / 2 - 0.045)
        box(x - Math.sign(x) * 0.19, 0.2, legZ, 0.026, 0.4, 0.026, metal)
        box(backX, 0.33, legZ, 0.026, 0.66, 0.026, metal)
      }
      for (const inset of [0, 0.02]) {
        backs.setMatrixAt(index, new Matrix4().makeScale(0.023 + inset, 0.215 - inset, chairs.width / 2 - inset)
          .setPosition(backX, chairs.backHeight - 0.215, z))
        backs.setColorAt(index++, new Color(inset ? fabric : metal))
      }
    }
  }
  room.add(backs)

  const { tiers, rise, tierDepth, startZ, railHeight, railWidth } = rearRiser
  for (let i = 0; i < tiers; i++) {
    const h = (i + 1) * rise
    const front = startZ + i * tierDepth
    box(0, h / 2, front + tierDepth / 2, rearRiser.halfWidth * 2, h, tierDepth, wood)
    box(0, h - 0.016, front, rearRiser.halfWidth * 2, 0.032, 0.04, 0xe09a58)
  }
  const slope = -Math.atan2(rise, tierDepth)
  const railLength = tiers * Math.hypot(rise, tierDepth)
  for (const x of [-rearRiser.halfWidth, rearRiser.halfWidth]) {
    for (let i = 0; i <= tiers; i++) {
      const z = startZ + i * tierDepth
      const top = railHeight + (i + 0.5) * rise
      box(x, top / 2, z, railWidth, top, railWidth, wood)
    }
    const transform = new Matrix4().makeRotationX(slope)
      .multiply(new Matrix4().makeScale(railWidth, 0.07, railLength))
      .setPosition(x, railHeight + (tiers + 1) * rise / 2, (startZ + halfLength) / 2)
    blocks.push({ transform, color: new Color(0xe09a58) })
  }

  const solids = new InstancedMesh(new BoxGeometry(), new MeshPhongMaterial(), blocks.length)
  blocks.forEach(({ transform, color }, i) => {
    solids.setMatrixAt(i, transform)
    solids.setColorAt(i, color)
  })
  room.add(solids)
  addNewYearTree(room)
}
