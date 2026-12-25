import {
  BufferGeometry, Float32BufferAttribute, type Group, Mesh, MeshBasicMaterial, PlaneGeometry,
  PointLight, Points, PointsMaterial,
} from 'three'
import type { Box } from './hall'
import { hallScale, model } from './layout'
import { paint } from './surfaces'

const { halfWidth, halfLength, ceiling } = model

export function addWindowWall(room: Group, box: Box, plaster: number) {
  const x = -halfWidth
  const sill = 0.82
  const top = 3.32
  const frame = 0xe8e5e1
  const drift = new MeshBasicMaterial({ alphaTest: 0.5, map: paint(512, 32, ctx => {
    const snow = ctx.createLinearGradient(0, 0, 0, 32)
    snow.addColorStop(0, '#daecff')
    snow.addColorStop(1, '#7295ca')
    ctx.fillStyle = snow
    for (let i = 0; i < 512; i++) {
      const height = 8 + 3 * Math.sin(i / 37) + 2 * Math.cos(i / 15)
      ctx.fillRect(i, height + Math.random() * 4, 1, 32)
    }
  }) })
  // Leave real openings so the snow and lamps have depth from every seat.
  box(x - 0.1, sill / 2, 0, 0.2, sill, halfLength * 2, plaster)
  box(x - 0.1, (ceiling + top) / 2, 0, 0.2, ceiling - top, halfLength * 2, plaster)
  let edge = -halfLength
  function pier(end: number) {
    box(x - 0.1, (top + sill) / 2, (end + edge) / 2, 0.2, top - sill, end - edge, plaster)
  }
  const bays = [[-8.85, 2.1], [-4.875, 2.4], [-0.55, 3.2], [4.175, 3.2], [8.9, 3.2]]
  for (const [z, span] of bays) {
    pier(z - span / 2)
    edge = z + span / 2
    if (z > model.stageFront) {
      const light = new PointLight(0x639dff, 6 * hallScale ** 2, 8 * hallScale)
      light.position.set(x + 0.84, 1.85, z)
      room.add(light)
    }
    box(x - 0.02, sill, z, 0.36, 0.065, span + 0.16, frame)
    box(x - 0.11, 2.72, z, 0.08, 0.06, span, frame)
    box(x - 0.11, sill + 0.055, z, 0.08, 0.06, span, frame)
    const ledge = new Mesh(new PlaneGeometry(span, 0.11), drift)
    ledge.position.set(x - 0.17, sill + 0.1, z)
    ledge.rotation.y = Math.PI / 2
    room.add(ledge)
    for (let j = 0; j <= 4; j++) {
      box(x - 0.11, (top + sill) / 2, z + (j / 4 - 0.5) * span, 0.08, top - sill, 0.058, frame)
    }
    box(x + 0.05, top + 0.04, z, 0.09, 0.05, span + 0.1, frame)
    const slats = Math.round(span / 0.085)
    for (let j = 0; j < slats; j++) {
      const t = (j + 0.5) / slats
      const length = 0.56 + 0.21 * Math.cos(t * Math.PI * 4) + 0.95 * Math.abs(2 * t - 1) ** 12
      const center = z + (t - 0.5) * span
      box(x + 0.05, top + 0.02 - length / 2, center, 0.022, length, span / slats - 0.004, 0xffa082)
      box(x + 0.06, top + 0.03 - length, center, 0.012, 0.018, span / slats - 0.004, 0xffc3a9)
    }
  }
  pier(halfLength)
  return addSnowfall(room)
}

function addSnowfall(room: Group) {
  const haze = paint(16, 512, ctx => {
    const sky = ctx.createLinearGradient(0, 0, 0, 512)
    sky.addColorStop(0.25, '#102047')
    sky.addColorStop(0.5, '#244374')
    sky.addColorStop(0.6, '#739cd2')
    sky.addColorStop(0.8, '#91b5e0')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 16, 512)
  })
  const sky = new Mesh(new PlaneGeometry(64, 32), new MeshBasicMaterial({ map: haze }))
  sky.rotation.y = Math.PI / 2
  sky.position.set(-12, 1, 0)
  room.add(sky)

  // Only the heads of the street lamps are near eye level on the second floor.
  const lamp = paint(512, 1024, ctx => {
    const post = ctx.createLinearGradient(0, 260, 0, 980)
    post.addColorStop(0, '#132d4ba0')
    post.addColorStop(1, '#132d4b00')
    ctx.fillStyle = post
    ctx.fillRect(251, 260, 10, 764)
    ctx.fillStyle = '#132d4bc0'
    ctx.fillRect(235, 238, 42, 9)
    const halo = ctx.createRadialGradient(256, 256, 0, 256, 256, 255)
    halo.addColorStop(0, '#ffffee')
    halo.addColorStop(0.035, '#fffac3')
    halo.addColorStop(0.065, '#ffab43')
    halo.addColorStop(0.16, '#ff8324c0')
    halo.addColorStop(0.45, '#ff832542')
    halo.addColorStop(1, '#ff843000')
    ctx.fillStyle = halo
    ctx.fillRect(0, 0, 512, 512)
  })
  const material = new MeshBasicMaterial({ map: lamp, transparent: true, depthWrite: false })
  const geometry = new PlaneGeometry(3.6, 7.2)
  for (const [distance, z] of [[4, -9], [3.5, -5.45], [5.4, -0.7], [3, 3.8], [4.6, 10.8]]) {
    const light = new Mesh(geometry, material)
    light.rotation.y = Math.PI / 2
    light.position.set(-halfWidth - distance, -0.55, z)
    light.renderOrder = -2
    room.add(light)
  }

  // Soft, slightly wind-streaked flakes. Perspective makes nearby flakes larger.
  const flake = paint(32, 32, ctx => {
    ctx.translate(16, 16)
    ctx.rotate(0.17)
    ctx.scale(0.58, 1)
    const blur = ctx.createRadialGradient(0, 0, 0, 0, 0, 16)
    blur.addColorStop(0, '#fff')
    blur.addColorStop(0.32, '#ffffffb0')
    blur.addColorStop(1, '#ffffff00')
    ctx.fillStyle = blur
    ctx.fillRect(-16, -16, 32, 32)
  })
  const flakes = new Float32BufferAttribute(new Float32Array(28000 * 3), 3)
  for (let i = 0; i < flakes.count; i++) {
    flakes.setXYZ(i, -halfWidth - 0.32 - Math.random() * 6, 6 - Math.random() * 10, Math.random() * 36 - 18)
  }
  const field = new BufferGeometry()
  field.setAttribute('position', flakes)
  const snow = new Points(field, new PointsMaterial({
    map: flake, size: 0.085, color: 0xe3f4ff, transparent: true, opacity: 0.75, depthWrite: false,
  }))
  snow.renderOrder = -1
  room.add(snow)
  const start = flakes.array.slice()
  return (seconds: number) => {
    for (let i = 0; i < flakes.count; i++) {
      const fall = seconds * (0.7 + (i % 17) * 0.045)
      flakes.setY(i, 6 - (6 - start[i * 3 + 1] + fall) % 10)
      flakes.setZ(i, start[i * 3 + 2] + Math.sin(fall + i) * 0.32)
    }
    flakes.needsUpdate = true
  }
}
