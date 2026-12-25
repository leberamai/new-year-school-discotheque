import {
  BoxGeometry, Group, HemisphereLight, InstancedMesh, Matrix4, Color,
  Mesh, MeshBasicMaterial, MeshPhongMaterial, PlaneGeometry, PointLight, SphereGeometry, type Scene,
} from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { hallScale, model } from './layout'
import { boards, boardTextureSize, ceilingTiles, doorLeaf, edgeShade, glow, paint, woodenStep } from './surfaces'
import { addChairs } from './chair'
import { addWindowWall } from './windows'
import { addStage } from './stage'
import { addNewYearTree } from './tree'

export type Box = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) => void
export type Shadow = (x: number, y: number, z: number, w: number, d: number) => void
export type AddLight = (x: number, y: number, z: number, color: number, power: number, range: number) => void

const wood = 0xa85e38
const trim = 0x6b3525
const plaster = 0xe4bfb4

export function buildHall(scene: Scene) {
  const { ceiling, entranceZ, halfLength, halfWidth, rearRiser } = model
  const room = new Group()
  room.scale.setScalar(hallScale)
  scene.background = new Color(0x30578f)
  scene.add(room)
  // Repeated solid blocks share one geometry, material and draw call.
  const blocks: { transform: Matrix4, color: Color }[] = []
  const box: Box = (x, y, z, w, h, d, color) => {
    blocks.push({ transform: new Matrix4().makeScale(w, h, d).setPosition(x, y, z), color: new Color(color) })
  }
  const contacts: Matrix4[] = []
  const shadow: Shadow = (x, y, z, w, d) => {
    contacts.push(new Matrix4().makeScale(w, 1, d).setPosition(x, y + 0.004, z))
  }

  const light: AddLight = (x, y, z, color, power, range) => {
    // Point light intensity falls with the square of the distance.
    const lamp = new PointLight(color, power * hallScale ** 2, range * hallScale)
    lamp.position.set(x, y, z)
    room.add(lamp)
  }
  scene.add(new HemisphereLight(0xabbfff, 0xedb7a0, 0.255))
  light(0, 1.45, -1.65, 0xff9740, 3.15, 6)
  light(0, 1.4, 1.8, 0xffb248, 3.15, 6)
  light(4, 2.1, -2, 0xffac78, 1.35, 6)
  light(2.5, 1.7, 7, 0x819de7, 1.65, 8)
  light(-1, 1.8, -6, 0xffb384, 1.1, 7)

  const width = halfWidth * 2
  const length = halfLength * 2
  const tiles = ceilingTiles()
  tiles.repeat.set(width / 2.4, length / 2.4)
  const shade = edgeShade()
  const roof = new Mesh(new PlaneGeometry(width, length), new MeshPhongMaterial({
    map: tiles, color: 0xb8b5c1, aoMap: shade,
  }))
  roof.rotation.x = Math.PI / 2
  roof.position.y = ceiling
  const floor = new Reflector(new PlaneGeometry(width, length), {
    textureWidth: 512, textureHeight: 256, multisample: 0, clipBias: 0.001,
  })
  floor.rotation.x = -Math.PI / 2
  const timber = boards()
  const varnish = new MeshPhongMaterial({ map: timber, specular: 0x654633, shininess: 26 })
  const grain = timber.clone()
  grain.repeat.set(width / boardTextureSize.width, length / boardTextureSize.length)
  const parquet = new Mesh(new PlaneGeometry(width, length), new MeshPhongMaterial({
    map: grain, bumpMap: grain, bumpScale: 0.04, aoMap: shade,
    transparent: true, opacity: 0.78, shininess: 22, specular: 0x664c3a,
  }))
  parquet.rotation.x = -Math.PI / 2
  parquet.position.y = 0.002
  parquet.renderOrder = 1
  room.add(roof, floor, parquet)

  const wall = new MeshPhongMaterial({ color: plaster, map: shade })
  const right = new Mesh(new PlaneGeometry(length, ceiling), wall)
  right.position.set(halfWidth, ceiling / 2, 0)
  right.rotation.y = -Math.PI / 2
  room.add(right)
  for (let i = 0; i < 5; i++) {
    const z = 2 + i * 1.35
    box(halfWidth - 0.012, 3.32, z, 0.022, 0.25, 0.25, 0xcbc1b9)
    for (let j = 0; j < 8; j++) box(halfWidth - 0.025, 3.23 + j * 0.025, z, 0.008, 0.013, 0.2, 0x675855)
  }
  for (const sign of [-1, 1]) {
    const end = new Mesh(new PlaneGeometry(width, ceiling), wall)
    end.position.set(0, ceiling / 2, sign * halfLength)
    if (sign > 0) end.rotation.y = Math.PI
    room.add(end)
    box(sign * (halfWidth - 0.015), 0.065, 0, 0.03, 0.13, length, trim)
    box(0, 0.065, sign * (halfLength - 0.015), width, 0.13, 0.03, trim)
  }

  const leaf = new MeshPhongMaterial({ map: doorLeaf(), shininess: 22 })
  const brass = new MeshPhongMaterial({ color: 0xffca64, specular: 0xffdc9c, shininess: 24 })
  const knob = new SphereGeometry(0.034, 12, 8)
  const exit = new MeshBasicMaterial({ transparent: true, depthWrite: false, map: paint(512, 256, ctx => {
    ctx.shadowColor = '#51ffb58c'
    ctx.shadowBlur = 48
    ctx.fillStyle = '#09503f'
    ctx.fillRect(128, 96, 256, 64)
    ctx.shadowBlur = 9
    ctx.fillStyle = '#d0ffed'
    ctx.textAlign = 'center'
    ctx.font = 'bold 48px Arial'
    ctx.fillText('ВЫХОД', 256, 145)
  }) })
  function door(x: number, z: number, span: number, wall: 'side' | 'rear') {
    function panel(offset: number, y: number, depth: number, w: number, h: number, color: number) {
      if (wall === 'rear') box(x + offset, y, z - depth, w, h, 0.04, color)
      else box(x - depth, y, z + offset, 0.04, h, w, color)
    }
    const sign = new Mesh(new PlaneGeometry(0.76, 0.38), exit)
    sign.rotation.y = wall === 'side' ? -Math.PI / 2 : Math.PI
    sign.position.set(x, 2.45, z)
    sign.translateZ(0.023)
    room.add(sign)
    panel(0, 3.05, 0.001, 0.014, 1.1, 0xc4aba2)
    panel(0, 1.08, 0.025, span + 0.14, 2.16, trim)
    panel(0, 2.14, 0.05, span + 0.17, 0.055, 0xd68d54)
    for (const side of [-1, 1]) {
      const face = new Mesh(new PlaneGeometry(span / 2 - 0.012, 2.1), leaf)
      const handle = new Mesh(knob, brass)
      face.rotation.y = handle.rotation.y = sign.rotation.y
      face.position.set(x, 1.05, z)
      face.translateX(side * span / 4).translateZ(0.055)
      handle.position.set(x, 1, z)
      handle.translateX(side * 0.06).translateZ(0.105)
      room.add(face, handle)
      panel(side * 0.06, 0.98, 0.07, 0.038, 0.12, 0xd8a565)
    }
  }
  door(halfWidth, entranceZ, 1.5, 'side')
  const rearDoorX = (halfWidth + rearRiser.halfWidth) / 2
  for (const side of [-1, 1]) door(side * rearDoorX, halfLength, 1.4, 'rear')

  const updateSnow = addWindowWall(room, box, light, plaster)
  addStage(room, box, varnish, shadow)

  const transforms = model.chairs.rows.flat().map(({ x, y, z, yaw }) => {
    // Keep the shadow on the tread and inside the handrails.
    if (yaw === 0) shadow(x, y, z - 0.065, 1.25, 0.88)
    else shadow(x, y, z, 1.45, 1.65)
    for (const dx of [-0.18, 0.18]) {
      for (const dz of [-0.18, 0.18]) shadow(x + dx, y, z + dz, 0.18, 0.18)
    }
    return new Matrix4().makeRotationY(yaw).setPosition(x, y, z)
  })
  addChairs(room, transforms)

  const { tiers, rise, tierDepth, startZ, railHeight, railWidth } = rearRiser
  for (let i = 0; i < tiers; i++) {
    const h = (i + 1) * rise
    const front = startZ + i * tierDepth
    const tier = new Mesh(woodenStep(rearRiser.halfWidth * 2, h, tierDepth, i), varnish)
    tier.position.set(0, h / 2, front + tierDepth / 2)
    room.add(tier)
    box(0, h - 0.016, front, rearRiser.halfWidth * 2, 0.032, 0.04, 0xe09a58)
  }
  const slope = -Math.atan2(rise, tierDepth)
  const railLength = tiers * Math.hypot(rise, tierDepth)
  for (const x of rearRiser.railXs) {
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
  const shadows = new InstancedMesh(new PlaneGeometry().rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map: glow(), color: 0x080411, transparent: true, opacity: 0.78, depthWrite: false }),
    contacts.length)
  contacts.forEach((matrix, i) => shadows.setMatrixAt(i, matrix))
  shadows.renderOrder = 2
  room.add(shadows)
  return { garland: addNewYearTree(room), updateSnow }
}
