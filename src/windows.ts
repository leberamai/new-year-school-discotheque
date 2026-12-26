import {
  BufferGeometry, Color, Float32BufferAttribute, type Group, Mesh, MeshBasicMaterial, MeshPhongMaterial, PlaneGeometry,
  Points, PointsMaterial,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { addBlinds } from './blinds'
import type { AddLight, Box } from './hall'
import { model } from './layout'
import { paint } from './surfaces'

const { halfWidth, halfLength, ceiling } = model
export const glassX = -halfWidth - 0.132

export function addWindowWall(room: Group, box: Box, light: AddLight, plaster: number) {
  const x = -halfWidth
  const sill = 0.82
  const top = 3.32
  const profiles: RoundedBoxGeometry[] = []
  const panes: PlaneGeometry[] = []
  const sillShadows: PlaneGeometry[] = []
  function trim(offset: number, y: number, z: number, depth: number, height: number, width: number,
    tint = 0xeeeae1, radius = 0.003) {
    const part = new RoundedBoxGeometry(depth, height, width, 1, radius)
    const { position, uv } = part.attributes
    const color = new Color(tint)
    const colors = []
    for (let i = 0; i < position.count; i++) {
      const along = position.getZ(i)
      uv.setXY(i, (along + z) * 2, (position.getX(i) + position.getY(i) + y) * 2)
      colors.push(color.r, color.g, color.b)
    }
    part.setAttribute('color', new Float32BufferAttribute(colors, 3))
    profiles.push(part.translate(x + offset, y, z))
  }
  const drift = new MeshBasicMaterial({ alphaTest: 0.5, map: paint(512, 32, ctx => {
    const snow = ctx.createLinearGradient(0, 0, 0, 32)
    snow.addColorStop(0, '#7489ac')
    snow.addColorStop(1, '#354b78')
    ctx.fillStyle = snow
    for (let i = 0; i < 512; i++) {
      const height = 8 + 3 * Math.sin(i / 37) + 2 * Math.cos(i / 15)
      ctx.fillRect(i, height + Math.random() * 4, 1, 32)
    }
  }) })
  // Leave real openings so the snow has depth from every seat.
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
    if (z > model.stage.front) light(x + 0.84, 1.85, z, 0x709eff, 0.38, 4.2)
    // The front lip wraps below the sill, leaving a fine shadow line.
    trim(-0.035, sill + 0.009, z, 0.33, 0.041, span + 0.16, 0xf7f2e8, 0.004)
    trim(0.148, sill - 0.004, z, 0.044, 0.067, span + 0.16, 0xeee8dd, 0.01)
    trim(0.169, sill - 0.021, z, 0.003, 0.004, span + 0.15, 0xb1aaa2, 0.001)
    sillShadows.push(new PlaneGeometry(0.19, span).rotateX(-Math.PI / 2).translate(x + 0.034, sill + 0.0305, z))
    box(x + 0.105, sill - 0.02, z, 0.044, 0.013, span + 0.15, 0x777783)
    for (const side of [-1, 1]) {
      trim(-0.015, sill - 0.005, z + side * (span / 2 + 0.079), 0.37, 0.065, 0.009, 0xc7c6c4)
    }
    const ledge = new Mesh(new PlaneGeometry(span, 0.11), drift)
    ledge.position.set(x - 0.17, sill + 0.1, z)
    ledge.rotation.y = Math.PI / 2
    room.add(ledge)

    const pitch = span / 4
    const bottom = sill + 0.066
    const transom = 2.72
    // Recess the glass behind the seals and put a raised bead on the room side.
    for (const y of [bottom, transom, top]) {
      box(x - 0.123, y, z, 0.037, 0.085, span, 0x393a42)
      trim(-0.099, y, z, 0.078, 0.071, span)
      trim(-0.054, y, z, 0.018, 0.046, span, 0xdcdde2)
    }
    for (let j = 0; j <= 4; j++) {
      const centre = z + (j - 2) * pitch
      const mid = (top + bottom) / 2
      box(x - 0.124, mid, centre, 0.038, top - bottom, 0.088, 0x353742)
      trim(-0.097, mid, centre, 0.08, top - bottom + 0.065, 0.073)
      trim(-0.051, mid, centre, 0.02, top - bottom + 0.059, 0.047, 0xdddcd7)
      if (j === 4) break
      for (const [low, high] of [[bottom, transom], [transom, top]]) {
        const pane = new PlaneGeometry(pitch - 0.08, high - low - 0.08)
        panes.push(pane.rotateY(Math.PI / 2).translate(glassX, (high + low) / 2, centre + pitch / 2))
      }
    }
    // Two opening leaves with hinges, escutcheons and downturned handles.
    for (const side of [-1, 1]) {
      const latch = z + side * pitch
      trim(-0.031, 1.73, latch, 0.022, 0.082, 0.033, 0xb9b9b9)
      trim(-0.004, 1.745, latch, 0.048, 0.026, 0.023, 0xebe7df)
      trim(0.019, 1.69, latch, 0.026, 0.138, 0.025, 0xfffcf6, 0.012)
      for (const y of [1.03, 2.56]) trim(-0.037, y, z + side * (span / 2 - 0.025), 0.031, 0.087, 0.023, 0xc2c1ca)
    }
    trim(0.052, top + 0.044, z, 0.087, 0.054, span + 0.11, 0xdddce0, 0.006)
    box(x + 0.058, top + 0.016, z, 0.033, 0.006, span, 0x39363d)
  }
  pier(halfLength)
  const enamel = paint(256, 256, ctx => {
    ctx.fillStyle = '#eeeef2'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 10000; i++) {
      ctx.fillStyle = i % 2 ? '#fff9' : '#7776802b'
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 1, 1)
    }
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = '#b9b6ab26'
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 45, 1)
    }
  })
  room.add(new Mesh(mergeGeometries(profiles), new MeshPhongMaterial({
    map: enamel, bumpMap: enamel, bumpScale: 0.007, vertexColors: true, specular: 0x767c94, shininess: 35,
  })))
  const recess = paint(128, 16, ctx => {
    const shadow = ctx.createLinearGradient(0, 0, 128, 0)
    shadow.addColorStop(0, '#090c18df')
    shadow.addColorStop(0.25, '#090c1855')
    shadow.addColorStop(1, '#090c1800')
    ctx.fillStyle = shadow
    ctx.fillRect(0, 0, 128, 16)
  })
  room.add(new Mesh(mergeGeometries(sillShadows), new MeshBasicMaterial({
    map: recess, transparent: true, depthWrite: false,
  })))
  room.add(new Mesh(mergeGeometries(panes), new MeshBasicMaterial({
    map: coldGlass(), transparent: true, depthWrite: false,
  })))
  addBlinds(room, bays, top)
  return addSnowfall(room)
}

// Leave the middle clear so snowfall keeps its parallax through the glass.
function coldGlass() {
  return paint(256, 640, ctx => {
    const pixels = ctx.createImageData(256, 640)
    for (let y = 0; y < 640; y++) {
      for (let x = 0; x < 256; x++) {
        const edge = Math.min(x, 255 - x, y, (639 - y) * 0.45)
        const fog = Math.exp(-edge / (9 + 2 * Math.sin(x * 0.21 + y * 0.1)))
        const streak = Math.max(0, Math.cos(x * 0.04 + y * 0.016)) ** 9
        const i = (y * 256 + x) * 4
        pixels.data[i] = 143
        pixels.data[i + 1] = 177
        pixels.data[i + 2] = 212
        pixels.data[i + 3] = 4 + streak * 5 + fog * (24 + Math.random() * 40)
      }
    }
    ctx.putImageData(pixels, 0, 0)
    for (let i = 0; i < 620; i++) {
      const x = Math.random() * 256
      const y = 640 - Math.random() ** 2 * 68
      ctx.fillStyle = '#bcdffc36'
      ctx.fillRect(x, y, 1, Math.random() * 1.8)
    }
  })
}

function addSnowfall(room: Group) {
  const haze = paint(16, 512, ctx => {
    const sky = ctx.createLinearGradient(0, 0, 0, 512)
    sky.addColorStop(0.25, '#080f24')
    sky.addColorStop(0.5, '#11264b')
    sky.addColorStop(0.6, '#284271')
    sky.addColorStop(0.8, '#475e87')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 16, 512)
  })
  const sky = new Mesh(new PlaneGeometry(64, 32), new MeshBasicMaterial({ map: haze }))
  sky.rotation.y = Math.PI / 2
  sky.position.set(-12, 1, 0)
  room.add(sky)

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
  const snowTop = 6
  const fallHeight = 10
  const flakes = new Float32BufferAttribute(new Float32Array(28000 * 3), 3)
  for (let i = 0; i < flakes.count; i++) {
    const y = snowTop - Math.random() * fallHeight
    flakes.setXYZ(i, -halfWidth - 0.32 - Math.random() * 6, y, Math.random() * 36 - 18)
  }
  const field = new BufferGeometry()
  field.setAttribute('position', flakes)
  const snow = new Points(field, new PointsMaterial({
    map: flake, size: 0.085, color: 0xe3f4ff, transparent: true, opacity: 0.49, depthWrite: false,
  }))
  snow.renderOrder = -1
  room.add(snow)
  const start = flakes.array.slice()
  return (seconds: number) => {
    for (let i = 0; i < flakes.count; i++) {
      const fall = seconds * (0.7 + (i % 17) * 0.045)
      flakes.setY(i, snowTop - (snowTop - start[i * 3 + 1] + fall) % fallHeight)
      flakes.setZ(i, start[i * 3 + 2] + Math.sin(fall + i) * 0.32)
    }
    flakes.needsUpdate = true
  }
}
