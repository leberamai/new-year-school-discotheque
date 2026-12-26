import {
  DoubleSide, Float32BufferAttribute, type Group, Mesh, MeshPhongMaterial, PlaneGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { model } from './layout'
import { paint } from './surfaces'

// Each strip has a woven face, a selvedge and a stitched pocket for the weight.
function weave() {
  return paint(128, 1024, ctx => {
    ctx.fillStyle = '#ffa581'
    ctx.fillRect(0, 0, 128, 1024)
    for (let i = 0; i < 128; i += 2) {
      ctx.fillStyle = i % 4 ? '#9a34204a' : '#fff6e333'
      ctx.fillRect(i, 0, 1, 1024)
      if (i % 14 === 0) ctx.fillRect(i, 0, 3, 1024)
    }
    for (let i = 0; i < 1024; i += 2) {
      ctx.fillStyle = '#682f2826'
      ctx.fillRect(0, i, 128, 1)
    }
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = i % 2 ? '#ffdeb553' : '#68262244'
      ctx.fillRect(Math.random() * 128, Math.random() * 1024, 1, Math.random() * 14)
    }
    const fold = ctx.createLinearGradient(0, 0, 128, 0)
    fold.addColorStop(0, '#5f2019bd')
    fold.addColorStop(0.12, '#92312855')
    fold.addColorStop(0.42, '#ffd6bd20')
    fold.addColorStop(0.89, '#ffefce38')
    fold.addColorStop(1, '#9e40275e')
    ctx.fillStyle = fold
    ctx.fillRect(0, 0, 128, 1024)
    ctx.fillStyle = '#ffddba94'
    ctx.fillRect(122, 0, 2, 1024)
    ctx.fillStyle = '#66211b88'
    ctx.fillRect(0, 988, 128, 4)
    ctx.fillStyle = '#ffdfb7'
    for (let x = 4; x < 128; x += 10) ctx.fillRect(x, 993, 6, 3)
  })
}

export function addBlinds(room: Group, bays: number[][], top: number) {
  const strips: PlaneGeometry[] = []
  for (const [z, span] of bays) {
    const count = Math.round(span / 0.074)
    const pitch = span / count
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count
      const middle = z + (t - 0.5) * span
      const length = 0.56 + 0.21 * Math.cos(t * Math.PI * 4) + 0.95 * Math.abs(2 * t - 1) ** 12
      // The slightly cupped strips hang at a shallow angle. A weighted hem
      // keeps the bottom straight while the rest of the fabric bows outward.
      const rows = [0, 0.033, length * 0.46, length - 0.03, length - 0.022, length - 0.02, length - 0.004, length]
      const shade = [0.42, 0.8, 1, 1.04, 0.65, 1.28, 0.92, 0.52]
      const cloth = new PlaneGeometry(1, 1, 6, rows.length - 1)
      const { position, uv } = cloth.attributes
      const colors = []
      const twist = 0.019 + 0.004 * Math.sin(i * 1.9)
      for (let j = 0; j < position.count; j++) {
        const row = Math.floor(j / 7)
        const u = uv.getX(j)
        const drop = rows[row]
        const bow = Math.sin(drop / length * Math.PI)
        const curve = Math.sin(u * Math.PI)
        const x = -model.halfWidth + 0.058 + (u - 0.5) * twist + curve * 0.006 + bow * 0.009
        position.setXYZ(j, x, top + 0.019 - drop - 0.002 * curve, middle - (u - 0.5) * (pitch + 0.002))
        uv.setXY(j, u, row < 4 ? 1 - 0.965 * drop / (length - 0.022) : 0.035 * (length - drop) / 0.022)
        const tint = shade[row] * (0.72 + u * 0.42 + 0.06 * Math.sin(i * 7))
        colors.push(tint, tint, tint)
      }
      cloth.setAttribute('color', new Float32BufferAttribute(colors, 3))
      cloth.computeVertexNormals()
      strips.push(cloth)
    }
  }
  const fabric = weave()
  const material = new MeshPhongMaterial({
    map: fabric, vertexColors: true, side: DoubleSide, specular: 0x251714, shininess: 8,
    emissiveMap: fabric, emissive: 0x231b28,
  })
  room.add(new Mesh(mergeGeometries(strips), material))
}
