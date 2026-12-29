import { Vector3 } from 'three'
import { png } from './textures.mjs'
import { prints } from './prints.mjs'

const { abs, min, max, hypot, sin, cos, PI } = Math
const ink = [22, 21, 31], ivory = [249, 237, 212]
const shade = (color, k) => color.map(value => min(255, value * k))
const mix = (a, b, k) => a.map((value, i) => value + (b[i] - value) * k)
const repeat = (x, width) => abs(x - width * Math.round(x / width))

// The cargo pockets share materials with the fly and the trouser seams.
// Remove complete connected pieces, keeping the continuous leg panels intact.
export function slimJeans(g, binary, append, mesh, positions) {
  mesh.primitives = mesh.primitives.filter(p => g.materials[p.material].name !== 'straps')
  for (const p of mesh.primitives) {
    if (['whole', 'waistband'].includes(g.materials[p.material].name)) continue
    const a = g.accessors[p.indices]
    const offset = binary.byteOffset + g.bufferViews[a.bufferView].byteOffset
    const ids = new Uint32Array(binary.buffer, offset, a.count)
    const parent = new Uint32Array(positions.length / 3).map((_, i) => i)
    function root(i) {
      while (parent[i] !== i) i = parent[i]
      return i
    }
    for (let i = 0; i < ids.length; i++) parent[root(ids[i])] = root(ids[i - i % 3])
    const keep = new Set()
    for (const i of ids) {
      const y = positions[i * 3 + 1]
      if (y < 0.13 || y > 0.745) keep.add(root(i))
    }
    const part = ids.filter(i => keep.has(root(i)))
    p.indices = g.accessors.push({ type: 'SCALAR', componentType: 5125, count: part.length, bufferView: append(part) }) - 1
  }
}

function varsity({ body, rib, sleeves, trim }, part, x, y) {
  const u = abs(x)
  if (part === 'sleeves') {
    const d = abs(y - 268)
    return d < 8 ? body : d < 12 ? sleeves : d < 16 ? trim : d < 20 ? body : sleeves
  }
  if (part !== 'front' && part !== 'back') {
    const d = abs(y - ({ neck: 15, cuffs: 26, welt: 22 }[part]))
    return d < 2 ? trim : d > 5 && d < 10 ? sleeves : rib
  }
  // Two-tone chenille patch on the chest and large block numerals on the back.
  const back = part === 'back'
  const a = back ? (-x - 55) / 2.05 : x - 94
  const b = (y - (back ? 315 : 370)) / (back ? 2.05 : 1)
  const zero = max(abs(a + 54) - 21, abs(b) - 36, abs(a + 54) + abs(b) - 49)
  const seven = min(max(abs(a) - 22, abs(b - 29) - 7), max(abs(a - 0.49 * b - 1) - 8, abs(b + 6) - 30))
  const numeral = back ? min(seven, max(zero, -zero - 13)) : seven
  if (numeral <= 4) return numeral <= 0 ? sleeves : numeral < 2 ? rib : trim
  if (!back) {
    const snap = hypot(x, repeat(y - 28, 76))
    if (snap < 7) return snap < 5.6 ? shade(sleeves, 1 - 0.03 * (y - 28 - 76 * Math.round((y - 28) / 76))) : rib
    if (u < 12) return u > 10 ? rib : shade(body, 1.22)
    if (u < 17) return shade(body, 0.62 + 0.07 * (u - 12))
    const pocket = max(abs(y - 132) - 68, abs(u - 129 - (y - 130) * 0.47) - 9)
    if (pocket < 4) return pocket < -6 ? rib : pocket < 0 ? sleeves : rib
  }
  return body
}

function check({ body, trim }, x, y) {
  const a = repeat(x, 78), b = repeat(y, 78)
  const band = t => t < 12 ? 0.63 : t < 16 || t > 30 && t < 33 ? 0.34 : 0
  const cloth = mix(body, ink, min(0.94, band(a) + band(b)))
  return abs(a - 23) < 0.85 || abs(b - 23) < 0.85 ? mix(cloth, trim, 0.66) : cloth
}

function tee(x, y) {
  // Printed sunset with a broken horizon and two ridgelines.
  const d = hypot(x, y - 309)
  if (d > 70 || repeat(y, 11) < 1.15) return ink
  const ridge = max(296 - abs(x + 21) * 0.85, 327 - abs(x - 34) * 1.2, 291 - abs(x + 65))
  if (y < ridge && y > ridge - 6) return ivory
  if (y < ridge) return y < 271 && abs(x) < 38 && repeat(y, 13) < 2 ? [228, 105, 53] : ink
  return mix([236, 72, 30], [255, 207, 91], min(1, (y - 285) / 90))
}

function flannel(palette, part, x, y) {
  if (part === 'neck') return ink
  if (part === 'cuffs') return shade(check(palette, y, x), 0.68)
  if (part === 'front' || part === 'weltFront') {
    const u = abs(x), h = part === 'front' ? y : y - 49
    const edge = 77 + 0.00024 * (h - 250) ** 2 - max(0, h - 355) * 0.32
    const d = u - edge
    if (d < 0) return shade(tee(x, h), min(1, 0.42 - d / 26))
    if (d < 21) {
      if (x > 0 && hypot(d - 10, repeat(h - 42, 78)) < 5) return ivory
      if (x < 0 && d > 9 && d < 11 && repeat(h - 42, 78) < 6) return ink
      return d > 19 || d < 2 ? ink : check(palette, h, d + 20)
    }
    const pocket = max(abs(u - 144) - 37, h - 389, 292 - h + abs(u - 144) * 0.37)
    if (pocket < 2) return pocket > -1 || abs(h - 369) < 2 ? ink : check(palette, (x+y)*0.707, (x-y)*0.707)
  }
  return check(palette, x, y)
}

// Use separate materials for front and back. Their UV islands overlap in this export.
export function dress(g, binary, append, texture, knit) {
  const palette = Object.fromEntries(Object.entries(knit).filter(([k]) => k !== 'style')
    .map(([key, hex]) => [key, [...Buffer.from(hex.slice(1), 'hex')]]))
  const sport = knit.style === 'varsity'
  const paint = sport ? varsity : knit.style === 'plaid' ? flannel : prints[knit.style]
  if (!paint) throw Error('Unknown garment ' + knit.style)
  const shirt = g.meshes[g.nodes.find(n => n.name === 'Slouch knit').mesh]
  function apply(material, part) {
    const rib = ['cuffs', 'welt', 'weltFront', 'neck'].includes(part)
    const width = rib && part !== 'weltFront' ? 128 : 720, height = rib ? 64 : 560
    const size = rib ? 512 : 1024
    const pixels = png(size, size, (i, j) => {
      const x = width * (i / size - 0.5), y = height * j / size
      const rgb = paint(palette, part, x, y)
      const k = (i + j) % 3 === 0 ? 0.95 : 1
      return [rgb[0] * k, rgb[1] * k, rgb[2] * k, 255]
    })
    const pbr = material.pbrMetallicRoughness
    const sampler = g.textures[pbr.baseColorTexture.index].sampler
    pbr.baseColorFactor = [1, 1, 1, 1]
    pbr.baseColorTexture = { index: texture(pixels, sampler), extensions: {
      KHR_texture_transform: { scale: [1000 / width, 1000 / height], offset: [0.5, 0] },
    } }
    material.normalTexture.scale = sport ? 0.22 : 0.36
    pbr.roughnessFactor = sport ? 0.76 : 0.9
  }
  for (const p of [...shirt.primitives]) {
    const m = g.materials[p.material]
    const { name } = m
    if (name !== 'body' && (name !== 'welt' || sport)) {
      apply(m, name)
      continue
    }
    const a = g.accessors[p.indices]
    const view = g.bufferViews[a.bufferView]
    const ids = new Uint32Array(binary.buffer, binary.byteOffset + view.byteOffset, a.count)
    function half(offset) {
      const part = ids.slice(offset, offset + ids.length / 2)
      return g.accessors.push({ type: 'SCALAR', componentType: 5125, count: part.length, bufferView: append(part) }) - 1
    }
    const front = structuredClone(m)
    front.name = name + ' front'
    p.indices = half(0)
    shirt.primitives.push({ ...p, indices: half(ids.length / 2), material: g.materials.push(front) - 1 })
    apply(m, name === 'body' ? 'back' : name)
    apply(front, name === 'body' ? 'front' : 'weltFront')
  }
  if (['formal', 'argyle', 'field'].includes(knit.style)) {
    const rgb = knit.style === 'field' ? palette.body : palette.sleeves
    return { mesh: collar(true), surface: { doubleSided: true, pbrMetallicRoughness: {
      metallicFactor: 0, roughnessFactor: 0.82, baseColorFactor: [...rgb.map(c => (c/255)**2.2), 1],
    } } }
  }
  if (knit.style !== 'plaid') return
  const map = png(256, 256, (i,j) => [...check(palette, (i + j) / 2, (i - j) / 2), 255])
  return { mesh: collar(), surface: { doubleSided: true, pbrMetallicRoughness: {
    metallicFactor: 0, roughnessFactor: 0.88, baseColorTexture: { index: texture(map, 0) },
  } } }
}

// Fold each point forward over the chest and wrap the other end around the neck.
function collar(fitted = false) {
  const positions = [], normals = [], indices = [], uv = []
  function point(sign, u, t) {
    if (fitted) {
      const a = 0.22 + (PI - 0.22)*u
      const tip = Math.exp(-u * 12), front = max(0,cos(a))
      const x = sign*((76+49*t)*sin(a)+tip*t*26)
      const y = 1505-23*cos(a)-t*(53+49*tip)
      const z = (88+45*t)*cos(a)+front*(15+18*t+18*tip*t)+8*sin(PI*t)
      return new Vector3(x,y,z).multiplyScalar(0.001)
    }
    const a = 0.48 + (PI - 0.48) * u
    const tip = Math.exp(-u * 9)
    const x = sign * ((73 + 58*t) * sin(a) + (1-t) * 12 * tip + t * 57 * tip)
    const y = 1507 - 18 * cos(a) - t * (56 + 68 * tip)
    const z = (89 + 61*t) * cos(a) + 19 * tip + t * (36 * tip - 7) + 7 * sin(PI*t)
    return new Vector3(x,y,z).multiplyScalar(0.001)
  }
  for (const sign of [-1,1]) {
    for (let j = 0; j <= 8; j++) for (let i = 0; i <= 40; i++) {
      const u = i / 40, t = j / 8
      const p = point(sign, u, t)
      const normal = point(sign,u,t+0.001).sub(p).cross(point(sign,u+0.001,t).sub(p)).normalize().multiplyScalar(sign)
      const k = positions.length / 3
      positions.push(...p.toArray())
      normals.push(...normal.toArray())
      uv.push(u, t * 0.4)
      if (i && j) {
        const tri = [k-42,k-1,k, k,k-41,k-42]
        indices.push(...(sign === 1 ? tri : tri.reverse()))
      }
    }
  }
  return { positions, normals, indices, uv }
}
