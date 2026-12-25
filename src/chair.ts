import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, Float32BufferAttribute,
  type Group, InstancedMesh, type Matrix4, MeshPhongMaterial, Shape, TubeGeometry, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { model } from './layout'
import { paint } from './surfaces'

const { width, depth, seatHeight, backHeight } = model.chairs

// Sweep the edge of the upholstery from its underside up to the crown. The
// outline runs counterclockwise, with the centre of the cushion at the origin.
function cushion(outline: Shape, thickness: number) {
  const edge = outline.getPoints(8)
  edge.pop() // The closed outline repeats the first point.
  const positions = [], uv = [], indices = []
  // Fabric continues around the rolled edge even as the foam curves back in.
  const rings = [
    [0.88, 0, 1.23], [0.97, 0.12, 1.14], [1, 0.35, 1.07],
    [0.985, 0.63, 1], [0.92, 0.85, 0.92], [0.74, 0.96, 0.74],
  ]
  for (const [scale, height, cloth] of rings) {
    for (const { x, y } of edge) {
      positions.push(x * scale, y * scale, height * thickness)
      uv.push(x * cloth * 6, y * cloth * 6)
    }
  }
  const n = edge.length
  const top = (rings.length - 1) * n
  const centre = top + n
  positions.push(0, 0, thickness, 0, 0, 0)
  uv.push(0, 0, 0, 0)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    for (let base = 0; base < top; base += n) {
      const a = base + i, b = base + j
      indices.push(a, b, b + n, a, b + n, a + n)
    }
    indices.push(top + i, top + j, centre, j, i, centre + 1)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

function upholstery() {
  const w = width / 2, d = depth / 2 - 0.02
  const seat = new Shape()
  seat.moveTo(-w + 0.08, -d)
  seat.lineTo(w - 0.08, -d)
  seat.quadraticCurveTo(w, -d, w, -d + 0.08)
  seat.lineTo(w, d - 0.08)
  seat.quadraticCurveTo(w, d, w - 0.08, d)
  seat.lineTo(-w + 0.08, d)
  seat.quadraticCurveTo(-w, d, -w, d - 0.08)
  seat.lineTo(-w, -d + 0.08)
  seat.quadraticCurveTo(-w, -d, -w + 0.08, -d)

  // Leave a small handhold below the arch of the steel frame.
  const back = new Shape()
  back.moveTo(0, -0.195)
  back.bezierCurveTo(0.105, -0.195, 0.176, -0.115, 0.176, -0.025)
  back.lineTo(0.176, 0.045)
  back.bezierCurveTo(0.176, 0.119, 0.13, 0.17, 0.08, 0.19)
  back.bezierCurveTo(0.04, 0.164, -0.04, 0.164, -0.08, 0.19)
  back.bezierCurveTo(-0.13, 0.17, -0.176, 0.119, -0.176, 0.045)
  back.lineTo(-0.176, -0.025)
  back.bezierCurveTo(-0.176, -0.115, -0.105, -0.195, 0, -0.195)
  return mergeGeometries([
    cushion(seat, 0.065).rotateX(-Math.PI / 2).translate(0, seatHeight - 0.065, -0.02),
    cushion(back, 0.043).rotateY(Math.PI).rotateX(0.075).translate(0, backHeight - 0.22, 0.184),
  ])
}

function frame() {
  const parts: BufferGeometry[] = []
  function tube(points: number[][], segments: number) {
    const path = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)))
    parts.push(new TubeGeometry(path, segments, 0.011, 8))
  }
  const base = seatHeight - 0.071
  const arch = backHeight - 0.011
  tube([
    [-0.18, base, 0.1], [-0.18, base + 0.04, 0.144], [-0.18, arch - 0.18, 0.172],
    [-0.127, arch - 0.053, 0.182], [0, arch, 0.186], [0.127, arch - 0.053, 0.182],
    [0.18, arch - 0.18, 0.172], [0.18, base + 0.04, 0.144], [0.18, base, 0.1],
  ], 50)
  tube([
    [-0.18, base, -0.1], [-0.165, base, -0.163], [-0.11, base, -0.178],
    [0.11, base, -0.178], [0.165, base, -0.163], [0.18, base, -0.1],
  ], 16)
  for (const side of [-1, 1]) {
    const x = side * 0.18
    tube([
      [x, 0.012, -0.184], [x, base - 0.06, -0.151], [x, base - 0.012, -0.133],
      [x, base, -0.095], [x, base, 0.095], [x, base - 0.012, 0.133],
      [x, base - 0.06, 0.151], [x, 0.012, 0.184],
    ], 24)
    parts.push(new BoxGeometry(0.016, 0.016, 0.31).translate(x, base - 0.08, 0))
    for (const z of [-0.184, 0.184]) {
      parts.push(new CylinderGeometry(0.012, 0.0115, 0.019, 8).translate(x, 0.0095, z))
    }
  }
  return mergeGeometries(parts)
}

export function addChairs(room: Group, transforms: Matrix4[]) {
  const weave = paint(256, 256, ctx => {
    ctx.fillStyle = '#57565f'
    ctx.fillRect(0, 0, 256, 256)
    for (let x = 0; x < 256; x += 2) {
      for (let y = x % 4; y < 256; y += 4) {
        ctx.fillStyle = Math.random() > 0.5 ? '#72717a' : '#403f46'
        ctx.fillRect(x, y, 2, 2)
      }
    }
  })
  // Two draw calls for all chairs, including the rows on the Rear Riser.
  const padding = new InstancedMesh(upholstery(), new MeshPhongMaterial({
    map: weave, specular: 0x22212a, shininess: 10,
  }), transforms.length)
  const steel = new InstancedMesh(frame(), new MeshPhongMaterial({
    color: 0x35343b, specular: 0xa8acb9, shininess: 42,
  }), transforms.length)
  for (const mesh of [padding, steel]) {
    transforms.forEach((transform, i) => mesh.setMatrixAt(i, transform))
    room.add(mesh)
  }
}
