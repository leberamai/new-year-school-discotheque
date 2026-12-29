// Run from the repo root. Pass --dj to process the seated operator instead of the student.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { MeshoptEncoder as encoder, MeshoptDecoder as decoder, MeshoptSimplifier as simplifier } from 'meshoptimizer'
import { chromium } from 'playwright'
import { studentNumber } from './student/id.mjs'

const dj = process.argv.includes('--dj')
const id = process.argv.find(arg => arg.startsWith('--student='))?.slice('--student='.length)
if (dj && id !== undefined) throw Error('Choose either --dj or --student')
if (id !== undefined && id !== 'base') studentNumber(id)
const stem = dj ? 'DJ' : id === 'base' ? 'man-student-base' : id ?? 'student_01_woman'
const base = 'private/characters/humanoit/' + stem
const input = readFileSync(base + '.glb')
const jsonEnd = 20 + input.readUInt32LE(12)
const source = JSON.parse(input.toString('utf8', 20, jsonEnd))
const generated = id === 'base' || source.nodes.some(node => node.name === 'Hair base')
const profiles = dj ? {
  balanced: { ratio: 0.38, body: 1,   size: 1024, eyes: 384, quality: 0.90, precision: 18 },
} : generated ? {
  balanced: { ratio: 0.28, body: 0.72, hair: 0.55, size: 768, eyes: 320, quality: 0.88, precision: 17 },
} : {
  detail:   { ratio: 1,    body: 1,    tights: 1,    hair: 1,    size: 1024, quality: 0.94, precision: 19 },
  balanced: { ratio: 0.21, body: 0.42, tights: 0.55, hair: 0.63, size: 640,  quality: 0.82, precision: 16 },
  compact:  { ratio: 0.08, body: 0.26, tights: 0.46, hair: 0.36, size: 448,  quality: 0.70, precision: 15 },
}

function view(index) {
  const { byteOffset = 0, byteLength } = source.bufferViews[index]
  const start = jsonEnd + 8 + byteOffset
  return input.subarray(start, start + byteLength)
}

function read(index) {
  const { bufferView, componentType, byteOffset = 0, count, type, sparse } = source.accessors[index]
  if (sparse) {
    // The DJ stores only the vertices displaced by each expression.
    assert.equal(bufferView, undefined)
    assert.equal(type, 'VEC3')
    assert.equal(componentType, 5126)
    assert.equal(sparse.indices.componentType, 5125)
    const indices = view(sparse.indices.bufferView)
    const values = view(sparse.values.bufferView)
    const result = new Float32Array(count * 3)
    for (let i = 0; i < sparse.count; i++) {
      const vertex = indices.readUInt32LE((sparse.indices.byteOffset ?? 0) + i * 4)
      for (let k = 0; k < 3; k++) {
        result[vertex * 3 + k] = values.readFloatLE((sparse.values.byteOffset ?? 0) + (3 * i + k) * 4)
      }
    }
    return result
  }
  const data = view(bufferView)
  const ArrayType = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[componentType]
  const width = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type]
  const stride = source.bufferViews[bufferView].byteStride
  if (stride) assert.equal(stride, width * ArrayType.BYTES_PER_ELEMENT)
  return new ArrayType(data.buffer, data.byteOffset + byteOffset, count * width)
}

// Use the browser's WebP encoder locally, including the alpha channel on hair and clothes.
async function webp(page, image, limit, quality) {
  const png = view(image.bufferView).toString('base64')
  const result = await page.evaluate(async ({ png, limit, quality }) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + png
    await img.decode()
    const scale = Math.min(1, limit / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    const ctx = canvas.getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/webp', quality).split(',')[1]
  }, { png, limit, quality })
  return Buffer.from(result, 'base64')
}

const align = n => Math.ceil(n / 4) * 4
function uint32(...values) {
  return Buffer.from(new Uint32Array(values).buffer)
}

function writer(g) {
  const chunks = []
  let offset = 0
  let decoded = 0
  function append(bytes) {
    const block = { buffer: 0, byteOffset: offset, byteLength: bytes.length }
    chunks.push(bytes, Buffer.alloc(align(bytes.length) - bytes.length))
    offset += align(bytes.length)
    return block
  }
  function compressed(array, count, type, componentType, filter, normalized) {
    const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength)
    const byteStride = bytes.length / count
    const mode = type === 'SCALAR' ? 'TRIANGLES' : 'ATTRIBUTES'
    const encoded = encoder.encodeGltfBuffer(bytes, count, byteStride, mode)
    const compression = { ...append(encoded), byteStride, count, mode, filter }
    const bufferView = g.bufferViews.push({
      buffer: 1, byteOffset: decoded, byteLength: bytes.length,
      byteStride: mode === 'ATTRIBUTES' ? byteStride : undefined,
      extensions: { EXT_meshopt_compression: compression },
    }) - 1
    decoded += align(bytes.length)
    const accessor = { bufferView, type, count, componentType, normalized }
    if (type === 'VEC3' && componentType === 5126) {
      // Bounds must describe the decoded positions after quantization.
      const points = new Float32Array(count * 3)
      decoder.decodeGltfBuffer(new Uint8Array(points.buffer), count, byteStride, encoded, mode, filter)
      accessor.min = [Infinity, Infinity, Infinity]
      accessor.max = [-Infinity, -Infinity, -Infinity]
      for (let i = 0; i < points.length; i++) {
        accessor.min[i % 3] = Math.min(accessor.min[i % 3], points[i])
        accessor.max[i % 3] = Math.max(accessor.max[i % 3], points[i])
      }
    }
    return g.accessors.push(accessor) - 1
  }
  function finish() {
    g.buffers = [{ byteLength: offset }, { byteLength: decoded, extensions: { EXT_meshopt_compression: { fallback: true } } }]
    const json = Buffer.from(JSON.stringify(g))
    const size = align(json.length)
    return Buffer.concat([
      uint32(0x46546c67, 2, 28 + size + offset, size, 0x4e4f534a),
      json, Buffer.alloc(size - json.length, 32), uint32(offset, 0x004e4942), ...chunks,
    ])
  }
  return { raw: bytes => g.bufferViews.push(append(bytes)) - 1, compressed, finish }
}

function attribute(out, key, index, remap, count, precision, values) {
  const { type } = source.accessors[index]
  const width = Number(type.at(-1))
  const floating = ['POSITION', 'TEXCOORD_0', 'NORMAL', 'TANGENT'].includes(key)
  const stride = key === 'POSITION' || key === 'TEXCOORD_0' ? width : 4
  const data = floating ? new Float32Array(count * stride) : new Uint8Array(count * stride)
  for (let i = 0; i < remap.length; i++) {
    if (remap[i] === 0xffffffff) continue
    const dest = remap[i] * stride
    const scale = !floating && values instanceof Float32Array ? 255 : 1
    for (let k = 0; k < width; k++) {
      const value = values[i * width + k]
      data[dest + k] = floating ? value : Math.round(Math.min(255, Math.max(0, value * scale)))
    }
    if (key === 'COLOR_0' && width === 3) data[dest + 3] = 255
    if (key === 'WEIGHTS_0') {
      let largest = dest
      let remaining = 255
      for (let k = dest; k < dest + 4; k++) {
        remaining -= data[k]
        if (data[k] > data[largest]) largest = k
      }
      data[largest] += remaining
    }
  }
  if (!floating) return out.compressed(data, count, 'VEC4', 5121, undefined, key !== 'JOINTS_0')
  if (stride === 4) {
    return out.compressed(encoder.encodeFilterOct(data, count, 4, 8), count, type, 5120, 'OCTAHEDRAL', true)
  }
  const bits = key === 'POSITION' ? precision : precision - 2
  const packed = encoder.encodeFilterExp(data, count, stride * 4, bits, 'SharedComponent')
  return out.compressed(packed, count, type, 5126, 'EXPONENTIAL')
}

function packMesh(out, primitives, name, profile) {
  const attrs = primitives[0].attributes
  // The four parts of the footwear and trousers use independent vertex buffers.
  if (primitives.some(p => p.attributes.POSITION !== attrs.POSITION)) {
    return primitives.flatMap(p => packMesh(out, [p], name, profile))
  }
  const positions = read(attrs.POSITION).slice()
  const normals = read(attrs.NORMAL)
  // Independent simplification can pull the fabric inside the bent leg.
  if (name === 'Sheer tights' && profile.ratio < 1) {
    for (let i = 0; i < positions.length; i++) positions[i] += normals[i] * 0.001
  }
  const parts = primitives.map(p => {
    assert.deepEqual(p.attributes, attrs)
    const indices = Uint32Array.from(read(p.indices))
    // Keep the ribbing and the original contact line with the skin in close-ups.
    if (profile.ratio === 1 || (generated && ['Frames', 'Lenses'].includes(name)) ||
        ((dj || generated) && ['neck', 'cuffs'].includes(source.materials[p.material].name))) {
      return indices
    }
    // Preserve UV seams on the face, hair silhouettes and the fit over bent knees.
    const ratio = dj ? ({
      'Slouch knit': profile.ratio, 'Trousers and oxfords': profile.ratio, 'Fitted body': profile.body,
    }[name] ?? 1) : {
      'Fitted body': profile.body, 'Sheer tights': profile.tights, 'Baked hair cards': profile.hair,
      'Swept hair': profile.hair,
    }[name] ?? profile.ratio
    const target = Math.max(24, Math.round(indices.length / 3 * ratio) * 3)
    if (target >= indices.length) return indices
    const lock = dj || (generated && ['Fitted body', 'Slouch knit', 'Cargo jeans', 'Track jacket', 'Star bodice', 'Blouse', 'Ink plaid skirt'].includes(name))
    const [reduced] = simplifier.simplifyWithAttributes(indices, positions, 3, normals, 3,
      [0.02, 0.02, 0.02], null, target, lock ? 0.003 : 0.02, lock ? ['LockBorder'] : ['Prune'])
    return reduced.length ? reduced : indices
  })
  // Remap all material groups together to keep their shared vertex streams.
  const combined = new Uint32Array(parts.reduce((sum, part) => sum + part.length, 0))
  let offset = 0
  for (const part of parts) {
    combined.set(part, offset)
    offset += part.length
  }
  const [remap, count] = simplifier.compactMesh(combined)
  const attributes = {}
  for (const key of ['POSITION', 'NORMAL', 'TANGENT', 'TEXCOORD_0', 'COLOR_0', 'WEIGHTS_0', 'JOINTS_0']) {
    if (attrs[key] === undefined) continue
    const values = key === 'POSITION' ? positions : read(attrs[key])
    attributes[key] = attribute(out, key, attrs[key], remap, count, profile.precision, values)
  }
  offset = 0
  return primitives.map(({ material }, i) => {
    const part = combined.subarray(offset, offset + parts[i].length)
    offset += part.length
    const small = count < 65536
    const indices = out.compressed(small ? Uint16Array.from(part) : part, part.length, 'SCALAR', small ? 5123 : 5125)
    const targets = dj ? primitives[i].targets?.map(({ POSITION }) => ({
      POSITION: attribute(out, 'POSITION', POSITION, remap, count, 14, read(POSITION)),
    })) : undefined
    return { attributes, indices, material, targets }
  })
}

async function optimize(page, profile) {
  const extensionsRequired = ['EXT_meshopt_compression', 'KHR_mesh_quantization', 'EXT_texture_webp']
  const g = {
    ...source, nodes: structuredClone(source.nodes), meshes: [], materials: [], textures: [], images: [],
    accessors: [], bufferViews: [], extensionsRequired, extensionsUsed: [...source.extensionsUsed, ...extensionsRequired],
  }
  const out = writer(g)
  const skin = source.skins[0]
  const bind = source.accessors[skin.inverseBindMatrices]
  for (const other of source.skins) {
    assert.deepEqual(other.joints, skin.joints)
    assert.deepEqual(read(other.inverseBindMatrices), read(skin.inverseBindMatrices))
  }
  g.accessors.push({ ...bind, bufferView: out.raw(view(bind.bufferView)) })
  g.skins = [{ ...skin, inverseBindMatrices: 0 }]
  const textures = new Map()
  for (const node of g.nodes) {
    delete node.extras
    if (node.mesh === undefined) continue
    if (node.name === 'Teeth') {
      delete node.mesh
      delete node.skin
      continue
    }
    if (node.skin !== undefined) node.skin = 0
    const mesh = source.meshes[node.mesh]
    const primitives = packMesh(out, mesh.primitives, node.name, profile)
    node.mesh = g.meshes.push(dj ? { ...mesh, primitives } : { primitives }) - 1
    for (const p of primitives) {
      const material = structuredClone(source.materials[p.material])
      // Only copy textures referenced by a retained material.
      function visit(obj) {
        for (const [key, value] of Object.entries(obj)) {
          if (key.endsWith('Texture') && Number.isInteger(value.index)) {
            if (!textures.has(value.index)) textures.set(value.index, textures.size)
            value.index = textures.get(value.index)
          } else if (value && typeof value === 'object') visit(value)
        }
      }
      visit(material)
      p.material = g.materials.push(material) - 1
    }
  }
  const images = new Map()
  for (const index of textures.keys()) {
    const { sampler, source: image, name } = source.textures[index]
    if (!images.has(image) || (!dj && !generated)) {
      const small = dj || generated ? name === 'Iris stroma and sclera' : image === 5 || image === 6
      const limit = small ? profile.eyes ?? profile.size / 3 : profile.size
      const bytes = await webp(page, source.images[image], limit, profile.quality)
      images.set(image, g.images.push({ mimeType: 'image/webp', bufferView: out.raw(bytes) }) - 1)
    }
    g.textures.push({ sampler, extensions: { EXT_texture_webp: { source: images.get(image) } } })
  }
  return out.finish()
}

await Promise.all([encoder.ready, decoder.ready, simplifier.ready])
const browser = await chromium.launch({ channel: existsSync(chromium.executablePath()) ? undefined : 'chrome' })
try {
  const page = await browser.newPage()
  const sizes = { original: input.length }
  for (const [name, profile] of Object.entries(id !== undefined ? { balanced: profiles.balanced } : profiles)) {
    const glb = await optimize(page, profile)
    writeFileSync(dj ? 'src/operator.glb' : base + '-' + name + '.glb', glb)
    sizes[name] = glb.length
    console.log(name, glb.length)
  }
  if (!dj && id === undefined) writeFileSync(base + '.variants.json', JSON.stringify(sizes))
} finally {
  await browser.close()
}
