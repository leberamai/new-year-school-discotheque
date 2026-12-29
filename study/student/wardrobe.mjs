import { readFileSync } from 'node:fs'
import { Color, SphereGeometry, TorusGeometry } from 'three'
import { slimJeans } from './clothes.mjs'
import { png } from './textures.mjs'
import { fabric } from './fabrics.mjs'
import { ornaments } from './ornaments.mjs'

const { abs, min, max, sin, cos, PI, hypot } = Math
const clamp = v => max(0, min(1, v))
const color = hex => [...new Color(hex).toArray(), 1]

// Only bring across the selected garment streams. Keep the base student's
// skeleton, bind matrices and skin weights on the body and face.
function garmentSource(file, { g, append, texture, outfit }) {
  const input = readFileSync('private/characters/humanoit/' + file + '.glb')
  const end = input.readUInt32LE(12) + 20
  const src = JSON.parse(input.toString('utf8', 20, end))
  const binary = input.subarray(end + 8)
  function view(i) {
    const { byteOffset = 0, byteLength } = src.bufferViews[i]
    return binary.subarray(byteOffset, byteOffset + byteLength)
  }
  const textures = new Map()
  function material(m) {
    for (const block of [m, m.pbrMetallicRoughness]) {
      for (const [key, ref] of Object.entries(block)) {
        if (!key.endsWith('Texture')) continue
        if (!textures.has(ref.index)) {
          const { source, sampler } = src.textures[ref.index]
          const image = src.images[source]
          const id = texture(view(image.bufferView), g.samplers.push(src.samplers[sampler]) - 1)
          g.images[g.textures[id].source].mimeType = image.mimeType
          textures.set(ref.index, id)
        }
        ref.index = textures.get(ref.index)
      }
    }
    return g.materials.push(m) - 1
  }
  return (name, replace, fit, paint) => {
    const node = src.nodes.find(n => n.name === name)
    const skin = src.skins[node.skin]
    const normalize = key => key.replace(':','')
    for (const [i, joint] of skin.joints.entries()) {
      if (normalize(src.nodes[joint].name) !== normalize(g.nodes[g.skins[0].joints[i]].name)) {
        throw Error('Incompatible joint order on ' + name)
      }
    }
    const mesh = src.meshes[node.mesh]
    const attrs = mesh.primitives[0].attributes
    const positions = src.accessors[attrs.POSITION]
    const bytes = view(positions.bufferView)
    const points = new Float32Array(bytes.buffer, bytes.byteOffset, positions.count * 3)
    if (name === 'Cargo jeans' && outfit.style !== 'alpine') {
      slimJeans(src, binary, data => {
        const id = src.bufferViews.length
        const block = { data: Buffer.from(data.buffer, data.byteOffset, data.byteLength) }
        src.bufferViews.push(block)
        return id
      }, mesh, points)
    }
    for (let i = 0; i < points.length; i += 3) {
      points.set(fit(points[i], points[i+1], points[i+2]), i)
    }
    function copy(index) {
      const a = src.accessors[index]
      const block = src.bufferViews[a.bufferView]
      const bufferView = append(block.data ?? view(a.bufferView))
      if (block.byteStride) g.bufferViews[bufferView].byteStride = block.byteStride
      return g.accessors.push({ ...a, bufferView }) - 1
    }
    const attributes = {}
    for (const k of ['POSITION','NORMAL','TEXCOORD_0','TANGENT','JOINTS_0','WEIGHTS_0']) {
      attributes[k] = copy(attrs[k])
    }
    const primitives = mesh.primitives.map(p => {
      if (p.attributes.POSITION !== attrs.POSITION) throw Error('Unexpected garment layout')
      const m = structuredClone(src.materials[p.material])
      paint(m, m.pbrMetallicRoughness)
      return { attributes, indices: copy(p.indices), material: material(m) }
    })
    let added
    if (replace) {
      added = g.nodes.find(n => n.name === replace)
      g.meshes[added.mesh] = { primitives }
      added.name = name
    } else {
      added = { name, skin: 0, mesh: g.meshes.push({ primitives }) - 1 }
      g.scenes[g.scene].nodes.push(g.nodes.push(added) - 1)
    }
    return [attributes.POSITION, points]
  }
}

function sky(palette, skirt) {
  const { main, trim, accent } = palette
  return png(1024, 1024, (i,j) => {
    const x = i / 1024 * 400, y = j / 1024 * (skirt ? 340 : 420)
    const row = Math.floor(y / 50)
    const dx = abs((x + 25 * (row % 2)) % 50 - 25)
    const dy = abs(y % 50 - 25)
    const bright = (Math.floor((x + 25 * (row % 2)) / 50) + row) % 3 === 0
    const star = dx * dy < (bright ? 9 : 3) && dx + dy < (bright ? 12 : 6)
    const stripe = skirt && (abs(y - 12) < 2.2 || abs(y - 20) < 1.1)
    const dot = hypot(25 - dx, 25 - dy) < 1.3
    const k = skirt ? 0.58 + y * 0.0014 : 1
    const rgb = stripe || star ? (bright && !stripe ? accent : trim) : dot ? accent : main.map(n => n * k)
    return [...rgb, 255]
  })
}

function track(palette, sleeves, back = false) {
  const { main, trim, accent } = palette
  return png(768, 768, (i,j) => {
    const x = i / 768 * 260, y = j / 768 * 460
    const h = sleeves ? y - 291 : y - 142 - 0.43*x
    let rgb = main
    if (h > 28 || h < -118 || (sleeves && y < 105)) rgb = trim
    if (abs(h - 6) < 15 || abs(h + 19) < 3) rgb = accent
    if (sleeves && (abs(y - 96) < 6 || abs(y - 79) < 3)) rgb = accent
    if (!back && !sleeves && x < 8) rgb = x < 2.5 ? (j % 6 < 4 ? accent : trim) : trim
    if (!back && !sleeves && abs(x - 87 - y * 0.65) < 5 && y > 12 && y < 63) rgb = accent
    return [...rgb,255]
  })
}

function extras({ attach, outfit }) {
  const stars = outfit.style === 'stars'
  function add(name, geometry, hex, metal = 0.32) {
    const { position, normal } = geometry.attributes
    attach(name, { positions: position.array, normals: normal.array, indices: geometry.index.array },
      { pbrMetallicRoughness: { baseColorFactor: color(hex), metallicFactor: metal, roughnessFactor: 0.34 } })
  }
  if (stars) {
    for (let i = 0; i < 5; i++) {
      const pearl = new SphereGeometry(0.0042, 12, 8).translate(-0.065 - i * 0.003, 1.597 + i * 0.004, 0.102 - i * 0.005)
      add('Pearl ' + i, pearl, outfit.accent)
    }
  } else {
    add('Hair tie', new TorusGeometry(0.023, 0.008, 10, 32).rotateX(0.65).translate(0,1.662,-0.070), outfit.main, 0)
    for (const s of [-1,1]) {
      add('Hoop ' + s, new TorusGeometry(0.014, 0.0016, 8, 36).rotateY(0.74*s).translate(0.074*s,1.501,0.017), '#e5ad58', 0.77)
    }
  }
}

export function wardrobe(ctx) {
  const { g, binary, floats, bounds, texture, outfit } = ctx
  const { style } = outfit
  const stars = style === 'stars', original = stars || style === 'track'
  const hasSkirt = stars || Boolean(outfit.skirt)
  const palette = Object.fromEntries(Object.entries(outfit).filter(([k]) => k !== 'style')
    .map(([k,v]) => [k, [...Buffer.from(v.slice(1),'hex')]]))
  const map = (pixels, width, height) => ({ index: texture(pixels, 8),
    extensions: { KHR_texture_transform: { scale: [1/width,1/height] } } })
  const shirt = g.nodes.find(n => n.name === 'Sand crop top')
  const top = g.meshes[shirt.mesh]
  shirt.name = original ? stars ? 'Star bodice' : 'Track jacket' : 'Blouse'
  function panelMap(part) {
    if (stars) return map(sky(palette,false),0.4,0.42)
    const pixels = original ? track(palette,part==='sleeves',part==='back') : fabric(style,palette,part)
    return map(pixels,0.26,0.46)
  }
  for (const p of top.primitives) {
    const { name, pbrMetallicRoughness: m } = g.materials[p.material]
    if (name === 'jersey' || name === 'sleeves') {
      m.baseColorTexture = panelMap(name === 'sleeves' ? name : 'front')
      m.baseColorFactor = [1,1,1,1]
    } else {
      m.baseColorFactor = color(name === 'snaps' ? (stars ? outfit.trim : outfit.accent) :
        name === 'cuffs' || name === 'hem' ? outfit.trim : outfit.main)
    }
  }
  const { POSITION, JOINTS_0, WEIGHTS_0 } = top.primitives[0].attributes
  const pos = floats(POSITION)
  function data(index, ArrayType) {
    const a = g.accessors[index]
    return new ArrayType(binary.buffer, binary.byteOffset + g.bufferViews[a.bufferView].byteOffset, a.count * 4)
  }
  if (!stars) {
    const front = top.primitives.find(p => g.materials[p.material].name === 'jersey')
    const back = structuredClone(g.materials[front.material])
    back.name = 'Back panel'
    back.pbrMetallicRoughness.baseColorTexture = panelMap('back')
    // Left and right pattern pieces each contain a front and a back panel.
    const a = g.accessors[front.indices]
    const offset = binary.byteOffset + g.bufferViews[a.bufferView].byteOffset
    const ids = new Uint32Array(binary.buffer,offset,a.count)
    const n = ids.length/4
    function pair(start) {
      const part = new Uint32Array(2*n)
      part.set(ids.subarray(start,start+n))
      part.set(ids.subarray(start+2*n,start+3*n),n)
      return g.accessors.push({ type:'SCALAR',componentType:5125,count:part.length,bufferView:ctx.append(part) })-1
    }
    front.indices = pair(0)
    top.primitives.push({ ...front, indices:pair(n), material:g.materials.push(back)-1 })
  }
  const joints = data(JOINTS_0,Uint16Array), weights = data(WEIGHTS_0,Float32Array)
  // Lengthen the torso panels down to the waistband. Transfer the new hem
  // from Spine1 to Spine and Hips, keeping sleeves on the original arm bones.
  for (let i=0; i<pos.length; i+=3) {
    const x=pos[i], y=pos[i+1], z=pos[i+2]
    const panel = abs(x)<0.175 && y<1.22
    const t = panel ? clamp((1.22-y)/0.11) : 0
    pos[i] *= 1 + t * (hasSkirt ? 0.15 : 0.49) + (hasSkirt ? 0.012 : 0.044) * clamp((0.18-abs(x))/0.05)
    pos[i+1] -= t * (hasSkirt ? 0.126 : 0.182)
    pos[i+2] += (z-0.02) * ((hasSkirt ? 0.018 : 0.085) + t * (hasSkirt ? -0.10 : 0.47)) - t*(hasSkirt ? 0.003 : 0.011)
    if (style==='alpine' || style==='frost') {
      const fullness = style==='alpine' ? 0.14 : 0.073
      const ease = fullness * clamp((1.4-y)/0.18)*clamp((0.23-abs(x))/0.086)
      pos[i] *= 1+ease
      pos[i+2] += (z-0.02)*ease
      if (style==='alpine') pos[i+1] -= 0.049*t
    }
    if (t>0) {
      const k=i/3*4
      const low=clamp((1.105-pos[i+1])/0.152)
      joints.set([2,1,0,0],k)
      weights.set([1-low,low*0.7,low*0.3,0],k)
    }
  }
  bounds(POSITION,pos)
  // Skip faces fully inside the clothing without disturbing the original
  // vertex order, skinning, or expression targets. Keep wrists and neckline.
  const body = g.meshes[g.nodes.find(n => n.name==='Fitted body').mesh].primitives[0]
  const skin = floats(body.attributes.POSITION)
  const covered = new Uint8Array(skin.length/3)
  for (let i=0; i<covered.length; i++) {
    const x=abs(skin[3*i]), y=skin[3*i+1]
    const sleeve = x>0.133 && x<0.387 && y<1.397
    covered[i] = y>(hasSkirt ? 0.832 : 0.15) && (sleeve || (y<1.34 && x<0.35))
  }
  bounds(body.attributes.POSITION,skin)
  const a=g.accessors[body.indices]
  const ids=new Uint32Array(binary.buffer,binary.byteOffset+g.bufferViews[a.bufferView].byteOffset,a.count)
  const visible=ids.filter((_,k)=>{
    const i=k-k%3
    return !(covered[ids[i]] && covered[ids[i+1]] && covered[ids[i+2]])
  })
  body.indices=g.accessors.push({type:'SCALAR',componentType:5125,count:visible.length,bufferView:ctx.append(visible)})-1
  if (hasSkirt) {
    const importPiece = garmentSource('student_01_woman',ctx)
    const [index, points] = importPiece('Ink plaid skirt','Sand track shorts',(x,y,z)=>{
      const down=clamp((1.005-y)/0.32)
      const belt=clamp((y-0.949)/0.092)
      const [flare,drop] = {frost:[0.025,0.049],sun:[0.23,0.206],dots:[0.32,0.09]}[style] ?? [0.13,0.115]
      return [x*(1.055+flare*down-0.086*belt), y-drop*down, (z-0.01)*(1.09+(flare+0.01)*down-0.085*belt)+0.01]
    },(m,pbr)=>{
      delete pbr.baseColorTexture
      delete m.normalTexture
      if(m.name==='pleats') pbr.baseColorFactor=[1,1,1,1]
      else pbr.baseColorFactor=color(outfit.trim)
    })
    bounds(index,points)
    const pleats=g.materials.find(m=>m.name==='pleats')
    pleats.pbrMetallicRoughness.baseColorTexture=map(stars?sky(palette,true):fabric(style,palette,'skirt'),0.4,0.34)
    bounds(...importPiece('Lace-up boots',null,(x,y,z)=>[x,y,z],(m,pbr)=>{
      if(['upper','facing'].includes(m.name))pbr.baseColorFactor=color(outfit.boots)
      if(m.name==='hardware')pbr.baseColorFactor=color(outfit.trim)
    }))
  } else {
    const importPiece = garmentSource('man-student-base',ctx)
    bounds(...importPiece('Cargo jeans','Sand track shorts',(x,y,z)=>{
      const center = Math.sign(x)*(0.131-y*0.047)
      const lower = clamp((0.88-y)/0.18)
      const cut = {heart:0.41, denim:0.15, alpine:-0.06}[style] ?? 0.27
      const taper = cut*Math.exp(-(((y-0.51)/0.28)**2)) + 0.08*lower
      return [x*(1-0.04*(1-lower))-(x-center)*taper, y+0.025*clamp((0.25-y)/0.16), z*(1-taper)-0.005]
    },(m,pbr)=>{
      pbr.baseColorFactor = color(original && m.name === 'stitches' ? '#50668a' : outfit.denim)
    }))
    bounds(...importPiece('Canvas high-tops',null,(x,y,z)=>[x,y*0.94,z*0.95-0.004],(m,pbr)=>{
      if(['canvas','tongue','stripe'].includes(m.name))pbr.baseColorFactor=color(outfit.shoes)
    }))
  }
  if (original) extras(ctx)
  else ornaments(ctx)
}
