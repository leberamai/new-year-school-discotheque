import {
  Color, DoubleSide, Float32BufferAttribute, type Group, LatheGeometry,
  Mesh, MeshPhongMaterial, PlaneGeometry, type Texture, Vector2,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Box, Shadow } from './hall'
import { model } from './layout'
import { paint } from './surfaces'

function grille() {
  return paint(768, 528, ctx => {
    // The bass driver and twin vents sit behind a perforated steel grille.
    ctx.fillStyle = '#42444d'
    ctx.fillRect(0, 0, 768, 528)
    const cone = ctx.createRadialGradient(384, 264, 0, 384, 264, 232)
    cone.addColorStop(0, '#80838c')
    cone.addColorStop(0.29, '#20232b')
    cone.addColorStop(0.32, '#111219')
    cone.addColorStop(0.8, '#686a74')
    cone.addColorStop(0.84, '#191b20')
    cone.addColorStop(0.91, '#464951')
    cone.addColorStop(1, '#090a0c')
    ctx.fillStyle = cone
    ctx.beginPath()
    ctx.arc(384, 264, 232, 0, 2 * Math.PI)
    ctx.fill()
    for (const x of [84, 684]) {
      ctx.fillStyle = '#0c0d11'
      ctx.fillRect(x - 29, 82, 58, 364)
    }
    ctx.fillStyle = '#969aa455'
    ctx.fillRect(0, 0, 768, 528)
    ctx.fillStyle = '#070910bd'
    ctx.beginPath()
    for (let y = 4; y < 528; y += 7) {
      for (let x = y % 2 ? 4 : 0; x < 768; x += 8) {
        ctx.moveTo(x + 3.4, y)
        ctx.arc(x, y, 3.4, 0, 2 * Math.PI)
      }
    }
    ctx.fill()
    for (const x of [16, 752]) {
      for (const y of [16, 264, 512]) {
        ctx.fillStyle = '#a1a3ab'
        ctx.beginPath()
        ctx.arc(x, y, 7, 0, 2 * Math.PI)
        ctx.fill()
        ctx.fillStyle = '#191a20'
        ctx.fillRect(x - 5, y - 1, 10, 2)
      }
    }
  })
}

function driver() {
  // Radial cross section from the dust cap to the rolled surround and rim.
  const rings = [
    [0, 0.045, 0x999ca8], [0.043, 0.03, 0x666979], [0.062, 0.006, 0x1b1d25],
    [0.166, 0.038, 0x767887], [0.17, 0.046, 0x24242c], [0.18, 0.054, 0x676a75],
    [0.189, 0.045, 0x303037], [0.195, 0.032, 0x0f1317], [0.202, 0.03, 0x82858c],
    [0.216, 0.03, 0x4a4e58], [0.221, 0.026, 0xb4b6bf], [0.222, 0, 0x212328],
  ]
  const geometry = new LatheGeometry(rings.map(([r, h]) => new Vector2(r, h)), 48)
  const colors = []
  for (let i = 0; i < geometry.attributes.position.count; i++) {
    colors.push(...new Color(rings[i % rings.length][2]).toArray())
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry.rotateX(Math.PI / 2)
}

export function addSpeakers(room: Group, box: Box, shadow: Shadow, wood: Texture) {
  const { z, width, depth } = model.speakers
  const grain = paint(256, 256, ctx => {
    ctx.fillStyle = '#41434d'
    ctx.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 25000; i++) {
      ctx.fillStyle = i % 2 ? '#b4b5c337' : '#00000059'
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 1, 1)
    }
  })
  const casework = new MeshPhongMaterial({ map: grain, bumpMap: grain, bumpScale: 0.012 })
  const stand = new Mesh(new RoundedBoxGeometry(0.76, 0.7, 0.7, 1, 0.009),
    new MeshPhongMaterial({ map: wood, color: 0xc97f52, shininess: 23 }))
  const bass = new Mesh(new RoundedBoxGeometry(width, 0.58, depth, 1, 0.018), casework)
  const top = new Mesh(new RoundedBoxGeometry(0.57, 0.68, 0.56, 1, 0.016), casework)
  const screen = new Mesh(new PlaneGeometry(0.77, 0.53),
    new MeshPhongMaterial({ map: grille(), specular: 0x545966, shininess: 12 }))
  const woofer = new Mesh(driver(), new MeshPhongMaterial({ vertexColors: true, side: DoubleSide }))
  for (const side of [-1, 1]) {
    const x = side * model.speakers.x
    shadow(x, 0.6, z, 2, 1.12)
    for (const [part, y, offset] of [
      [stand, 0.95, 0], [bass, 1.59, 0], [screen, 1.59, 0.377],
      [top, 2.22, 0], [woofer, 2.145, 0.281],
    ] as const) {
      const mesh = part.clone()
      mesh.position.set(x, y, z + offset)
      room.add(mesh)
    }
    box(x, 0.625, z, 0.77, 0.05, 0.71, 0x512f24)
    box(x, 2.45, z + 0.284, 0.418, 0.118, 0.012, 0x82848c)
    box(x, 2.45, z + 0.292, 0.407, 0.107, 0.01, 0x09090f)
    box(x, 2.45, z + 0.298, 0.332, 0.03, 0.004, 0x45434a)
    box(x, 1.383, z + 0.38, 0.095, 0.023, 0.006, 0xd5a764)
    for (const dx of [-0.249, 0.249]) {
      for (const y of [1.92, 2.52]) box(x + dx, y, z + 0.282, 0.012, 0.012, 0.006, 0xa1a5b2)
    }
  }
}
