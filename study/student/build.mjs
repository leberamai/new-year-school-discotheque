// From the repository root: node study/student/build.mjs student_03_man
import { readFileSync, writeFileSync } from 'node:fs'
import { Color, Matrix3, Vector3 } from 'three'
import { glasses } from './glasses.mjs'
import { hair } from './hair.mjs'
import { wool, png } from './textures.mjs'
import { dress, slimJeans } from './clothes.mjs'
import { studentNumber } from './id.mjs'
import { wardrobe } from './wardrobe.mjs'
import { accessories } from './accessories.mjs'

const id = process.argv[2] ?? 'student_03_man'
studentNumber(id)
const woman = id.endsWith('_woman')
const profile = JSON.parse(readFileSync(new URL('./' + id + '.json', import.meta.url)))
const { face: f, knit, denim, canvas } = profile
for (const key of ['chinLift', 'cheeks', 'nose', 'smile', 'brows', 'eyeSpacing']) {
  if (!Number.isFinite(f[key])) throw Error('Invalid face.' + key)
}
for (const key of ['seed', 'volume', 'sweep', 'fringe']) {
  if (!Number.isFinite(profile.hair[key])) throw Error('Invalid hair.' + key)
}
const base = 'private/characters/humanoit/'
const input = readFileSync(base + (woman ? 'base_student_woman.glb' : 'man-student-base.glb'))
const end = input.readUInt32LE(12) + 20
const g = JSON.parse(input.toString('utf8', 20, end))
const binary = input.subarray(end + 8)
const chunks = [binary]
function append(data) {
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength)
  const byteOffset = g.buffers[0].byteLength
  const pad = Buffer.alloc((4 - bytes.length % 4) % 4)
  chunks.push(bytes, pad)
  g.buffers[0].byteLength += bytes.length + pad.length
  return g.bufferViews.push({ buffer: 0, byteOffset, byteLength: bytes.length }) - 1
}

function floats(index) {
  const a = g.accessors[index]
  const view = g.bufferViews[a.bufferView]
  if (a.componentType !== 5126 || a.type !== 'VEC3' || (view.byteStride ?? 12) !== 12) throw Error('Expected float triples')
  delete a.min
  delete a.max
  return new Float32Array(binary.buffer, binary.byteOffset + (view.byteOffset ?? 0) + (a.byteOffset ?? 0), a.count * 3)
}

function bounds(index, values) {
  const a = g.accessors[index]
  a.min = [Infinity, Infinity, Infinity]
  a.max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < values.length; i++) {
    a.min[i % 3] = Math.min(a.min[i % 3], values[i])
    a.max[i % 3] = Math.max(a.max[i % 3], values[i])
  }
}

// Apply the same smooth field to skin, eyes, lashes, brows and teeth.
// Coordinates and profile offsets here are millimetres in the bind pose.
function shape(x, height, z) {
  const y = woman ? 1619 + (height - 1558) / 0.914 : height
  const u = Math.abs(x)
  const zone = (cx, cy, w, h) => Math.exp(-(((u - cx) / w) ** 2 + ((y - cy) / h) ** 2))
  const front = Math.max(0, Math.min(1, (z - 20) / 55, (y - 1490) / 17))
  const tip = zone(0, 1583, 17, 24)
  const cheeks = zone(48, 1585, 27, 34)
  const chin = zone(0, 1511, 47, 32)
  const smile = zone(28, 1554, 16, 19)
  const dx = Math.sign(x) * (f.cheeks * cheeks + f.eyeSpacing * zone(35, 1619, 24, 19)
    + (f.jaw ?? 0) * zone(49, 1546, 29, 30)
    + 0.56 * f.smile * smile + 0.005 * f.chinLift * u * chin + f.nose * 0.026 * u * tip)
  const dy = f.chinLift * chin + f.smile * smile - 0.1 * f.smile * zone(0, 1554, 18, 13)
    + f.brows * zone(26, 1635, 25, 10) - 0.5 * f.nose * tip
  const dz = f.nose * tip + f.cheeks * 0.8 * cheeks - 0.25 * f.chinLift * chin
  return new Vector3(x + front * dx, height + front * dy, z + front * dz)
}
for (const name of ['Fitted body', 'Right eye', 'Left eye', 'Individual brow hairs', 'Articulated lashes', 'Teeth']) {
  const node = g.nodes.find(n => n.name === name)
  const mesh = g.meshes[node.mesh]
  const { attributes, targets } = mesh.primitives[0]
  const { POSITION, NORMAL } = attributes
  const p = floats(POSITION), n = floats(NORMAL)
  if (f.squint) {
    for (const key of ['eyeSquintLeft', 'eyeSquintRight']) {
      const { POSITION } = targets[mesh.extras.targetNames.indexOf(key)]
      const { sparse } = g.accessors[POSITION]
      if (!sparse) continue
      const data = entry => binary.byteOffset + g.bufferViews[entry.bufferView].byteOffset + (entry.byteOffset ?? 0)
      const ids = new Uint32Array(binary.buffer, data(sparse.indices), sparse.count)
      const values = new Float32Array(binary.buffer, data(sparse.values), sparse.count * 3)
      for (let i = 0; i < ids.length; i++) {
        for (let axis = 0; axis < 3; axis++) p[ids[i] * 3 + axis] += f.squint * values[i * 3 + axis]
      }
    }
  }
  const tights = profile.outfit?.tights ? new Color(profile.outfit.tights).toArray()
    : profile.outfit?.style === 'stars' ? [0.032,0.042,0.078] : null
  if ((f.freckles || tights) && name === 'Fitted body') {
    const rgb = new Float32Array(p.length).fill(1)
    for (let i = 0; i < p.length; i += 3) {
      const [x,y,z] = p.subarray(i,i+3)
      if (tights && y < 0.87) rgb.set(tights, i)
      if (!f.freckles || z < 0.09 || Math.abs(x) > 0.056 || Math.abs(y - (woman ? 1.539 : 1.597)) > 0.012) continue
      const value = Math.sin(Math.round(x * 1300) * 18 + Math.round(y * 1300) * 413) * 6921
      if (value - Math.floor(value) < 0.052) rgb.set(woman ? [0.89,0.7,0.57] : [0.82,0.57,0.41], i)
    }
    attributes.COLOR_0 = g.accessors.push({ type: 'VEC3', count: p.length / 3,
      componentType: 5126, bufferView: append(rgb) }) - 1
  }
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] * 1000, y = p[i + 1] * 1000, z = p[i + 2] * 1000
    if (y < (woman ? 1430 : 1490) || z < 20 || Math.abs(x) > 100) continue
    const v = shape(x, y, z)
    // Use the local inverse transpose to keep the original smooth shading at UV seams.
    const dx = shape(x + 0.1, y, z).sub(v)
    const dy = shape(x, y + 0.1, z).sub(v)
    const dz = shape(x, y, z + 0.1).sub(v)
    const normal = new Matrix3().set(dx.x, dy.x, dz.x, dx.y, dy.y, dz.y, dx.z, dy.z, dz.z).invert().transpose()
    new Vector3().fromArray(n, i).applyNormalMatrix(normal).toArray(n, i)
    v.multiplyScalar(0.001).toArray(p, i)
  }
  bounds(POSITION, p)
}

function texture(bytes, sampler) {
  const source = g.images.push({ bufferView: append(bytes), mimeType: 'image/png' }) - 1
  return g.textures.push({ sampler, source }) - 1
}
const pattern = knit?.band ? texture(wool(knit), g.textures.find(t => t.name === 'wool weave').sampler) : null
const color = (hex, brightness = 1) => [...new Color(hex).multiplyScalar(brightness).toArray(), 1]
for (const node of g.nodes.filter(n => n.mesh !== undefined)) {
  for (const { material } of g.meshes[node.mesh].primitives) {
    const { name, pbrMetallicRoughness: pbr } = g.materials[material]
    if (name === 'Eyebrows') pbr.baseColorFactor = color(profile.hair.color, 0.45)
    if (name === 'Character surface' && f.skin) pbr.baseColorFactor = color(f.skin)
    if (name === 'Cornea and iris' && (f.blueEyes || f.greenEyes)) {
      const cx = node.name === 'Right eye' ? 0.512 : 0.488
      const iris = png(512, 512, (i, j) => {
        const x = i / 512 - cx, y = j / 512 - 0.459
        const r = Math.hypot(x, y) / 0.207, a = Math.atan2(y, x)
        if (r < 0.44) return [15, 19, 26, 255]
        if (r > 1) return [201, 184, 182, 255]
        const k = (0.87 + 0.18 * Math.sin(a * 117 + r * 5) + 0.15 * Math.cos(a * 42)) * Math.sin(r * Math.PI)
        return f.greenEyes ? [28 + 75*k, 34 + 104*k, 37 + 50*k, 255] : [29 + 58 * k, 36 + 91 * k, 48 + 110 * k, 255]
      })
      pbr.baseColorTexture.index = texture(iris, 0)
    }
    if (node.name === 'Slouch knit') {
      const panel = name === 'body' || name === 'sleeves'
      if (panel && pattern !== null) {
        pbr.baseColorFactor = [1, 1, 1, 1]
        pbr.baseColorTexture = { index: pattern, extensions: { KHR_texture_transform: {
          scale: [1 / 0.72, 1 / 0.72], offset: [0, name === 'body' ? 0 : 0.17],
        } } }
      } else pbr.baseColorFactor = color(panel ? knit.body : knit.rib)
    }
    if (node.name === 'Cargo jeans' && !['stitches', 'hardware', 'straps'].includes(name)) {
      pbr.baseColorFactor = color(denim, name === 'seams' ? 1.6 : 1)
    }
    if (['canvas', 'tongue', 'stripe'].includes(name)) pbr.baseColorFactor = color(canvas)
    if (knit?.style === 'formal' && node.name === 'Canvas high-tops') {
      pbr.baseColorFactor = color(['sole','bumper','piping'].includes(name) ? '#191820' : canvas)
      pbr.roughnessFactor = 0.49
    }
    if (['formal','track','pixel'].includes(knit?.style) && node.name === 'Cargo jeans' && name === 'stitches')
      pbr.baseColorFactor = color(denim,1.6)
  }
}

const { cap, locks, texture: mask } = hair(profile.hair)
const head = g.skins[0].joints.findIndex(i => g.nodes[i].name === 'mixamorig:Head')
if (head < 0) throw Error('Missing head bone')
function attach(name, mesh, surface, joint = head) {
  const { positions, normals, uv, colors, indices } = mesh
  const count = positions.length / 3
  const joints = new Uint16Array(count * 4), weights = new Float32Array(count * 4)
  const draped = name === 'Swept hair' && ['waves','long','braids'].includes(profile.hair.style)
  const chest = draped ? g.skins[0].joints.findIndex(i => g.nodes[i].name === 'mixamorig:Spine2') : -1
  for (let i = 0; i < count; i++) {
    joints[i * 4] = joint
    weights[i * 4] = 1
    // Let the ends rest on the shoulders while the roots turn with the head.
    if (chest >= 0) {
      const t = Math.min(1,Math.max(0,(1.513-positions[i*3+1])/0.112))
      joints[i*4+1] = chest
      weights[i*4] = 1-t
      weights[i*4+1] = t
    }
  }
  function attr(array, width, componentType = 5126) {
    return g.accessors.push({ bufferView: append(array), componentType, count: array.length / width,
      type: width === 1 ? 'SCALAR' : 'VEC' + width }) - 1
  }
  const attributes = {
    POSITION: attr(new Float32Array(positions), 3), NORMAL: attr(new Float32Array(normals), 3),
    JOINTS_0: attr(joints, 4, 5123), WEIGHTS_0: attr(weights, 4),
  }
  if (uv) attributes.TEXCOORD_0 = attr(new Float32Array(uv), 2)
  if (colors) attributes.COLOR_0 = attr(new Float32Array(colors), 3)
  bounds(attributes.POSITION, new Float32Array(positions))
  const material = g.materials.push({ name, ...surface }) - 1
  const primitive = { attributes, indices: attr(new Uint32Array(indices), 1, 5125), material }
  const meshIndex = g.meshes.push({ primitives: [primitive] }) - 1
  const node = g.nodes.push({ name, mesh: meshIndex, skin: 0 }) - 1
  g.scenes[g.scene].nodes.push(node)
}
const hairPbr = { metallicFactor: 0, roughnessFactor: 0.72, baseColorFactor: color(profile.hair.color) }
attach('Hair base', cap, { pbrMetallicRoughness: hairPbr, doubleSided: true })
attach('Swept hair', locks, { doubleSided: true, alphaMode: 'MASK',
  pbrMetallicRoughness: { ...hairPbr, baseColorTexture: { index: texture(mask, 0) } } })
if (profile.frames) {
  const { frames, lenses } = glasses(profile.round)
  if (woman) for (const mesh of [frames,lenses]) {
    for (let i=0; i<mesh.positions.length; i+=3) {
      mesh.positions[i] *= 0.924
      mesh.positions[i+1] = 1.558+(mesh.positions[i+1]-1.618)*0.916
      mesh.positions[i+2] *= 0.926
    }
  }
  attach('Frames', frames, { pbrMetallicRoughness: {
    metallicFactor: 0.12, roughnessFactor: 0.32, baseColorFactor: color(profile.frames),
  } })
  attach('Lenses', lenses, { alphaMode: 'BLEND', pbrMetallicRoughness: {
    metallicFactor: 0, roughnessFactor: 0.2, baseColorFactor: [0.43,0.6,0.69,0.07],
  } })
}

if (woman) {
  wardrobe({ g, binary, append, floats, bounds, texture, attach, outfit: profile.outfit })
} else if (knit.style) {
  const collar = dress(g, binary, append, texture, knit)
  if (collar) attach('Collar', collar.mesh, collar.surface,
    g.skins[0].joints.findIndex(i => g.nodes[i].name === 'mixamorig:Spine1'))
  const sport = knit.style === 'varsity'
  const fitted = ['formal','argyle','track','pixel'].includes(knit.style)
  const loose = ['hoodie','hockey'].includes(knit.style)
  const joint = name => g.skins[0].joints.findIndex(i => g.nodes[i].name === 'mixamorig:'+name)
  accessories(attach,joint,knit.style)
  for (const name of ['Fitted body', 'Slouch knit', 'Cargo jeans', 'Canvas high-tops']) {
    const mesh = g.meshes[g.nodes.find(n => n.name === name).mesh]
    const index = mesh.primitives[0].attributes.POSITION
    const p = floats(index)
    if ((sport || fitted || knit.style === 'hockey') && name === 'Cargo jeans') slimJeans(g, binary, append, mesh, p)
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i+1], z = p[i+2]
      if (name === 'Canvas high-tops') {
        // Tuck the upper tongue under the trouser cuff.
        const top = Math.max(0, Math.min(1, (y - 0.068) / 0.06))
        p[i+2] -= Math.max(0, z - 0.02) * top * 0.35
      } else if (name === 'Fitted body') {
        // Leave clearance beneath the tailored clothes, fading out before
        // the neckline, hands and sneakers. Preserve topology for morphs.
        const covered = Math.max(0, Math.min(1, (1.455-y)/0.055, (0.36-Math.abs(x))/0.11, (y-0.1)/0.12))
        const leg = Math.max(0, Math.min(1, (0.94-y)/0.14))
        const center = leg * Math.sign(x) * (0.131 - y * 0.047)
        const taper = fitted ? 0.23 + 0.12 * leg : sport ? 0.12 + 0.16 * leg : 0.20
        p[i] -= (x - center) * covered * taper
        p[i+2] -= (z - 0.02) * covered * taper
        const shoulder = Math.exp(-(((Math.abs(x) - 0.153) / 0.08) ** 2 + ((y - 1.465) / 0.074) ** 2))
        p[i+1] -= 0.014 * shoulder
      } else if (name === 'Slouch knit') {
        const waist = Math.exp(-(((y - 1.18) / 0.168) ** 2 + (x / 0.25) ** 4))
        const shoulder = Math.exp(-(((y - 1.384) / 0.126) ** 2 + ((Math.abs(x) - 0.209) / 0.111) ** 2))
        p[i] *= 1 + (sport ? 0.06 : -0.05) * shoulder - (sport ? 0.03 : 0.14) * waist
        p[i+2] -= (z - 0.02) * waist * (sport ? 0.02 : 0.09)
        const hem = Math.exp(-(((y - 0.958) / 0.085) ** 2 + (x / 0.25) ** 4))
        p[i] *= 1 + 0.045 * hem
        p[i+2] += (z - 0.02) * 0.055 * hem
        if ((fitted || loose || knit.style === 'field') && Math.abs(x)<0.29) {
          // Relax the diagonal drape of the original sweater over the hips.
          const drape = Math.exp(-(((y-0.955)/0.183)**2 + (x/0.228)**8))
          p[i+1] += (0.032*Math.tanh(x*13)-0.007)*drape
        }
        if (loose) {
          p[i] *= 1 + 0.18*waist + 0.03*shoulder
          p[i+2] += (z-0.02)*waist*0.11
          p[i+1] -= hem * (knit.style === 'hockey' ? 0.064 : 0.028)
        } else if (fitted) {
          p[i] *= 1 - 0.059*shoulder
          p[i+1] += hem*0.037
        }
      } else {
        const cut = { formal:-0.13, pixel:-0.27, argyle:-0.12, track:-0.19, hoodie:0.15, hockey:0 }
        const leg = Math.exp(-(((y - 0.48) / 0.32) ** 2)) * (cut[knit.style] ?? (sport ? -0.18 : 0.06))
        p[i] += (x - Math.sign(x) * (0.131 - y * 0.047)) * leg
        p[i+2] += (z - 0.014) * leg
      }
    }
    bounds(index, p)
  }
}
const scene = g.scenes[g.scene]
scene.name = id
if (profile.scale) {
  const group = { name: 'Student', scale: Array(3).fill(profile.scale), children: scene.nodes }
  group.scale[0] *= profile.width ?? 1
  scene.nodes = [g.nodes.push(group) - 1]
}
const json = Buffer.from(JSON.stringify(g))
const pad = Buffer.alloc((4 - json.length % 4) % 4, 32)
const size = json.length + pad.length
const words = (...values) => Buffer.from(new Uint32Array(values).buffer)
const length = g.buffers[0].byteLength
const file = Buffer.concat([words(0x46546c67, 2, 28 + size + length, size, 0x4e4f534a),
  json, pad, words(length, 0x004e4942), ...chunks])
writeFileSync(base + id + '.glb', file)
console.log(id, file.length, 'bytes')
