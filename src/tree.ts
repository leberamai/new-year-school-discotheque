import {
  AdditiveBlending, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide,
  Float32BufferAttribute, type Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial,
  MeshMatcapMaterial, MeshPhongMaterial, PointLight, Points, PointsMaterial, SphereGeometry,
  Sprite, SpriteMaterial, type Texture, TubeGeometry, Vector3,
} from 'three'
import { hallScale, model } from './layout'
import { addSpruce, branchRadius } from './spruce'
import { glow, paint } from './surfaces'
import { glassX } from './windows'

const turn = 2 * Math.PI

function coloredGeometry(positions: number[], colors: number[]) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry
}

function onTree(angle: number, y: number, offset = 0) {
  const r = Math.min(model.treeRadius - 0.02, branchRadius(y) + offset)
  return new Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r)
}

// A small sphere map gives the glass and foil a shared reflection of windows,
// varnished boards and pinpoints of light without another render of the hall.
function silver() {
  return paint(256, 256, ctx => {
    const room = ctx.createLinearGradient(0, 0, 0, 256)
    for (const [y, color] of [
      [0, '#f2ca91'], [0.16, '#57445c'], [0.4, '#aaa5ca'], [0.52, '#443445'],
      [0.56, '#25162d'], [0.74, '#e99554'], [0.92, '#5a3350'], [1, '#ffdeac'],
    ] as const) room.addColorStop(y, color)
    ctx.fillStyle = room
    ctx.fillRect(0, 0, 256, 256)
    const edge = ctx.createRadialGradient(89, 76, 9, 128, 128, 129)
    edge.addColorStop(0, '#ffffffee')
    edge.addColorStop(0.24, '#fff6e84f')
    edge.addColorStop(0.75, '#19081177')
    edge.addColorStop(0.95, '#130617ac')
    edge.addColorStop(1, '#ffddb3')
    ctx.fillStyle = edge
    ctx.fillRect(0, 0, 256, 256)
    ctx.fillStyle = '#dae8ff'
    for (let i = 0; i < 4; i++) ctx.fillRect(36 + i * 12, 68 + i * 2, 9, 36)
    for (let i = 0; i < 36; i++) {
      ctx.beginPath()
      ctx.fillStyle = i % 3 ? '#fff3b5' : '#ff9729'
      ctx.arc(128 + Math.sin(i * 5) * 106, 118 + Math.cos(i * 3.8) * 66, i % 6 + 1, 0, turn)
      ctx.fill()
    }
  })
}

function addOrnaments(room: Group, matcap: Texture) {
  const palette = [0xff243a, 0xffba36, 0xfff0cf, 0xee3059, 0x54abf0, 0xff942a].map(hex => new Color(hex))
  const ornamentsPerRow = [16, 14, 12, 10, 8, 6, 4]
  const hangers: Vector3[] = []
  const total = ornamentsPerRow.reduce((sum, n) => sum + n)
  const glass = new InstancedMesh(new SphereGeometry(1, 20, 14), new MeshMatcapMaterial({ matcap }), total)
  const brass = new MeshMatcapMaterial({ matcap, color: 0xffc860 })
  const caps = new InstancedMesh(new CylinderGeometry(0.014, 0.018, 0.023, 9), brass, total)
  const threads = new InstancedMesh(new CylinderGeometry(0.002, 0.002, 0.105, 4), brass, total)
  let index = 0
  ornamentsPerRow.forEach((count, row) => {
    for (let i = 0; i < count; i++) {
      const angle = row * 2.39 + turn * (i + 0.1 * Math.sin(index * 12)) / count
      const y = 0.41 + row * 0.37 + 0.07 * Math.sin(i * 5 + row)
      const p = onTree(angle, y, -0.01)
      const r = 0.05 + (index % 3) * 0.009
      const drop = index % 4 === 1
      const width = drop ? r * 0.7 : r
      const height = drop ? r * 1.6 : r
      glass.setMatrixAt(index, new Matrix4().makeScale(width, height, width).setPosition(p))
      glass.setColorAt(index, palette[(index + row) % palette.length])
      caps.setMatrixAt(index, new Matrix4().makeTranslation(p.x, p.y + height, p.z))
      threads.setMatrixAt(index++, new Matrix4().makeTranslation(p.x, p.y + height + 0.06, p.z))
      hangers.push(new Vector3(p.x, y + height + 0.11, p.z))
    }
  })
  room.add(glass, caps, threads)
  return hangers
}

function addTinsel(room: Group, matcap: Texture) {
  const vertices: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  function strip(p: Vector3, width: number, angle: number, tint: Color, start: boolean) {
    const n = vertices.length / 3
    const dx = width * Math.cos(angle) / 2
    const dz = width * Math.sin(angle) / 2
    vertices.push(p.x - dx, p.y, p.z - dz, p.x + dx, p.y, p.z + dz)
    colors.push(...tint.toArray(), ...tint.toArray())
    if (!start) indices.push(n - 2, n - 1, n, n, n - 1, n + 1)
  }

  // Long twisted foil strands, tied in small bunches at different heights.
  const foil = new Color(0xfffaff)
  for (let i = 0; i < 28; i++) {
    const angle = i * 2.4
    const top = 0.97 + (i % 5) * 0.46
    for (let j = 0; j < 5; j++) {
      const length = 0.43 + 0.36 * Math.abs(Math.sin(i + j * 7))
      for (let k = 0; k <= 15; k++) {
        const t = k / 15
        const a = angle + (j - 2) * (0.015 + t * 0.02) + 0.012 * Math.sin(t * 8 + i)
        const p = onTree(a, top - t * length, 0.042 + 0.013 * Math.sin(k + j))
        strip(p, 0.012, a + k * 0.47 + j, foil, k === 0)
      }
    }
  }

  // Short foil fringe along the scallops of each coloured garland.
  const bands = [0xffbc39, 0xffde95, 0xdedfff, 0xff2439, 0xffbd4c, 0xe71f31]
  bands.forEach((color, row) => {
    const y = 0.61 + row * 0.42
    const count = Math.round(turn * branchRadius(y) / 0.003)
    const tint = new Color(color)
    for (let i = 0; i < count; i++) {
      const angle = turn * i / count
      const p = onTree(angle, y + 0.115 * Math.cos(angle * (6 - Math.floor(row / 2)) + row), 0.036)
      const twist = i * 2.4
      const d = new Vector3(Math.cos(angle) * Math.cos(twist), Math.sin(twist), Math.sin(angle) * Math.cos(twist))
      d.multiplyScalar(0.034 + 0.015 * Math.sin(i * 31))
      strip(p.clone().sub(d), 0.009, angle + 1.57, tint, true)
      strip(p.add(d), 0.006, angle + 1.57 + Math.sin(i), tint, false)
    }
  })
  const geometry = coloredGeometry(vertices, colors)
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  room.add(new Mesh(geometry, new MeshMatcapMaterial({ matcap, side: DoubleSide, vertexColors: true })))
}

function addStar(room: Group) {
  const positions: number[] = [], colors: number[] = []
  const rim = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.076 : 0.17
    return [Math.sin(i * Math.PI / 5) * r, Math.cos(i * Math.PI / 5) * r, 0]
  })
  for (const side of [-1, 1]) {
    rim.forEach((point, i) => {
      positions.push(0, 0, side * 0.065, ...point, ...rim[(i + 1) % rim.length])
      colors.push(1, 0.78, 0.12, ...new Color(i % 2 ? 0xa40e03 : 0xff6309).toArray(), 0.67, 0.018, 0)
    })
  }
  const star = coloredGeometry(positions, colors)
  const topper = new Mesh(star, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }))
  topper.position.y = 3.18
  topper.rotation.y = -Math.PI / 4
  const aura = new Sprite(new SpriteMaterial({
    map: glow(), color: 0xff4812, opacity: 0.54, depthWrite: false, blending: AdditiveBlending,
  }))
  aura.scale.setScalar(0.77)
  aura.position.copy(topper.position)
  room.add(topper, aura)
}

function addGarland(room: Group) {
  const circuits = Array.from({ length: 3 }, () => ({ lights: [] as number[], colors: [] as number[] }))
  const palette = [0xffb328, 0xff3620, 0xffda65, 0x45ffad, 0xff8b16, 0x55cdff, 0xffcb52]
  const wire = []
  for (let i = 0; i <= 240; i++) {
    const angle = turn * 6.5 * i / 240
    const y = 0.32 + 2.69 * i / 240 + Math.sin(angle * 3) * 0.064
    wire.push(onTree(angle, y, 0.018))
  }
  const path = new CatmullRomCurve3(wire)
  room.add(new Mesh(new TubeGeometry(path, 420, 0.004, 4), new MeshPhongMaterial({ color: 0x433120 })))
  const sockets = path.getSpacedPoints(154)
  const bulbs = new InstancedMesh(new SphereGeometry(0.013, 8, 6), new MeshBasicMaterial(), sockets.length)
  sockets.forEach((p, i) => {
    const { lights, colors } = circuits[i % circuits.length]
    const color = new Color(palette[i % palette.length])
    p.y -= 0.012
    bulbs.setMatrixAt(i, new Matrix4().makeTranslation(p.x, p.y, p.z))
    bulbs.setColorAt(i, color)
    lights.push(p.x * 1.025, p.y, p.z * 1.025)
    colors.push(...color.toArray())
  })
  room.add(bulbs)
  const halo = glow()
  const strings = circuits.map(({ lights, colors }) => {
    const glows = coloredGeometry(lights, colors)
    const garland = new Points(glows, new PointsMaterial({
      map: halo, transparent: true, blending: AdditiveBlending,
      depthWrite: false, vertexColors: true,
    }))
    // Mirror only the bulbs across the panes. The wall and mullions mask
    // this virtual image without a second render of the hall.
    const reflection = new Points(glows, garland.material.clone())
    reflection.scale.x = -1
    reflection.position.x = 2 * glassX
    room.add(garland, reflection)
    return { garland: garland.material, reflection: reflection.material }
  })
  const warm = new PointLight(0xff9239, 0, 1.7 * hallScale)
  const gold = new PointLight(0xffb248, 0, 1.7 * hallScale)
  warm.position.set(0.96, 0.52, -0.63)
  gold.position.set(-0.96, 0.52, 0.63)
  // The higher strings blend into a steady glow beyond the individual bulbs.
  const front = new PointLight(0xff9740, 1.26 * hallScale ** 2, 4.8 * hallScale)
  const back = new PointLight(0xffb248, 1.26 * hallScale ** 2, 4.8 * hallScale)
  front.position.set(0, 1.45, -1.19)
  back.position.set(0, 1.4, 1.19)
  room.add(warm, gold, front, back)
  const floorLights = [warm, gold]
  return (seconds: number, beat: number) => {
    strings.forEach(({ garland, reflection }, i) => {
      const twinkle = 0.63 + 0.37 * Math.cos(3.2 * seconds + i * turn / strings.length)
      garland.opacity = twinkle + (1 - twinkle) * beat
      garland.size = 0.38 * hallScale * (1 + 0.38 * beat)
      reflection.size = garland.size * 0.64
      reflection.opacity = garland.opacity * 0.13
      const light = floorLights[i]
      if (light) light.intensity = (0.24 + 0.85 * garland.opacity) * hallScale ** 2
    })
  }
}

export function addNewYearTree(room: Group) {
  const matcap = silver()
  const hangers = addOrnaments(room, matcap)
  addSpruce(room, hangers)
  addTinsel(room, matcap)
  addStar(room)
  return addGarland(room)
}
