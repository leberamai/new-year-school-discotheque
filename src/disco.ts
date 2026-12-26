import {
  AdditiveBlending, Color, type Group, IcosahedronGeometry,
  LatheGeometry, Matrix3, Matrix4, Mesh, MeshPhongMaterial,
  PointLight, Sprite, SpriteMaterial, Vector2,
} from 'three'
import { hallScale, model } from './layout'
import { glow, paint } from './surfaces'

const palette = [0xff3368, 0x26cfff, 0xffad32, 0xa85aff, 0x31ffa0, 0x506bff].map(hex => new Color(hex))

function projector(room: Group, x: number, y: number, z: number, tint: number) {
  const profile = [
    [0, 0], [0.11, 0], [0.115, 0.009], [0.115, 0.022], [0.104, 0.024],
    [0.104, 0.03], [0.111, 0.033], [0.098, 0.074], [0.089, 0.08], [0, 0.08],
  ]
  const base = new Mesh(new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), 36),
    new MeshPhongMaterial({ color: 0x292439, specular: 0x948bab, shininess: 36 }))
  base.position.set(x, y, z)
  const glass = new IcosahedronGeometry(0.092, 2)
  // Each triangular face samples a coloured lens and its darker bevel.
  const uv = glass.attributes.uv
  for (let i = 0; i < glass.attributes.position.count; i += 3) {
    const band = (i / 3 + Math.floor(i / 15)) % palette.length
    uv.setXY(i, (band + 0.5) / palette.length, 1)
    uv.setXY(i + 1, band / palette.length, 0)
    uv.setXY(i + 2, (band + 1) / palette.length, 0)
  }
  const prism = paint(64 * palette.length, 64, ctx => {
    palette.forEach((color, i) => {
      const x = i * 64
      const glint = ctx.createRadialGradient(x + 30, 39, 0, x + 32, 42, 27)
      glint.addColorStop(0, '#fff')
      glint.addColorStop(0.21, color.getStyle())
      glint.addColorStop(0.55, '#100e25')
      glint.addColorStop(0.78, '#303451')
      glint.addColorStop(1, '#060816')
      ctx.fillStyle = glint
      ctx.fillRect(x, 0, 64, 64)
    })
  })
  const dome = new Mesh(glass, new MeshPhongMaterial({
    color: 0x161327, emissive: 0xffffff, emissiveMap: prism,
    specular: 0x8598bc, shininess: 24, flatShading: true,
  }))
  dome.position.set(x, y + 0.105, z)
  const haze = new Sprite(new SpriteMaterial({
    map: glow(), color: tint, blending: AdditiveBlending, depthWrite: false,
  }))
  haze.scale.setScalar(0.74)
  haze.position.copy(dome.position)
  const spill = new PointLight(tint, 0.1, 1.85 * hallScale)
  spill.position.set(x, y + 0.26, z)
  room.add(base, dome, haze, spill)
  return { dome, haze, spill }
}

// Two circular images cover the forward and rear hemispheres of each globe.
// Narrower lenses along the axis keep distant spots small across the hall.
function lensPattern() {
  return paint(2048, 1024, ctx => {
    const rings = [
      [0.032, 6], [0.074, 10], [0.124, 13], [0.19, 16], [0.27, 17],
      [0.37, 18], [0.49, 19], [0.63, 20], [0.79, 21], [0.94, 22],
    ]
    function ring(cx: number, radius: number, count: number, width: number, phase: number) {
      for (let i = 0; i < count; i++) {
        const angle = i * Math.PI * 2 / count + phase * 0.53
        const x = cx + 512 * radius * Math.cos(angle)
        const y = 512 + 512 * radius * Math.sin(angle)
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, width)
        const hex = '#' + palette[(i + phase) % palette.length].getHexString()
        gradient.addColorStop(0, '#fffaf2')
        gradient.addColorStop(0.22, hex)
        gradient.addColorStop(0.38, hex + '9c')
        gradient.addColorStop(0.54, hex + '30')
        gradient.addColorStop(1, hex + '00')
        ctx.fillStyle = gradient
        ctx.fillRect(x - width, y - width, 2 * width, 2 * width)
      }
    }
    rings.forEach(([r, count], i) => ring(512, r, count, 2.35 + r * 10, i))
    for (let i = 0; i < 5; i++) ring(1536, 0.13 + i * 0.19, 5 + i * 3, 24 - i * 2.5, i)
  })
}

// Project onto the actual fragment, including fabric folds, steps and moving
// reflections. Both projectors share a texture and need no extra draw calls.
const projection = `
uniform sampler2D lenses;
uniform vec3 lampPosition[2];
uniform mat3 lampRotation[2];
uniform float lampPower;
vec3 projectLight(vec3 point, vec3 surfaceNormal, vec3 origin, mat3 rotation) {
  vec3 ray = point - origin;
  vec3 direction = normalize(ray);
  vec3 d = rotation * direction;
  vec2 uv = d.xy / (1.0 + abs(d.z));
  uv = uv * vec2(0.25, 0.5) + vec2(d.z > 0.0 ? 0.25 : 0.75, 0.5);
  vec4 spot = texture2D(lenses, uv);
  float incidence = max(0.0, dot(-direction, surfaceNormal));
  float falloff = smoothstep(0.0, 0.16, incidence) * (0.34 + 0.66 * sqrt(incidence));

  // The tree casts a tapered shadow across the opposite end of the room.
  float t = clamp(-dot(origin.xz, ray.xz) / max(dot(ray.xz, ray.xz), 0.001), 0.0, 1.0);
  vec3 nearest = origin + ray * t;
  float clear = smoothstep(1.14, 1.39, length(nearest.xz) + 0.36 * nearest.y);
  return spot.rgb * (spot.a * spot.a) * falloff * clear;
}
`

export function addDiscoLights(room: Group) {
  const { desk, piano } = model
  const fixtures = [
    projector(room, desk.x + 0.43, desk.y + desk.height, desk.z - 0.105, 0x77baff),
    projector(room, piano.x + 0.12, piano.top, piano.z + 0.49, 0xff87bd),
  ]
  fixtures[1].spill.position.x -= 0.48
  fixtures[1].spill.position.z += 0.28
  const rotations = fixtures.map(() => new Matrix3())
  const uniforms = {
    lenses: { value: lensPattern() },
    lampPosition: { value: fixtures.map(({ dome }) => dome.position.clone().multiplyScalar(hallScale)) },
    lampRotation: { value: rotations },
    lampPower: { value: 0.4 },
  }
  room.traverse(object => {
    if (!(object instanceof Mesh) || !(object.material instanceof MeshPhongMaterial)) return
    object.material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.fragmentShader = projection + shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 point = cameraPosition - vViewPosition * mat3(viewMatrix);
        vec3 surface = normal * mat3(viewMatrix);
        vec3 projected = projectLight(point, surface, lampPosition[0], lampRotation[0])
                       + projectLight(point, surface, lampPosition[1], lampRotation[1]);
        outgoingLight += lampPower * projected * (0.42 + 0.58 * diffuseColor.rgb);
        #include <opaque_fragment>
      `)
    }
  })

  const spin = new Matrix4()
  const aim = [new Matrix4().makeRotationY(Math.PI - 0.04), new Matrix4().makeRotationY(0.346)]
  let phase = 0
  return (deltaSeconds: number, level: number) => {
    phase += deltaSeconds * (0.45 + 2.4 * level)
    uniforms.lampPower.value = 0.66 + 0.51 * level
    fixtures.forEach(({ dome, haze, spill }, index) => {
      const turn = phase * (index ? -0.19 : 0.16)
      dome.rotation.y = turn * 3
      dome.material.emissiveIntensity = 0.78 + 0.6 * level
      haze.material.opacity = 0.34 + 0.35 * level
      spill.intensity = (index ? 0.46 : 0.16) * (1 + level) * hallScale ** 2
      rotations[index].setFromMatrix4(spin.makeRotationZ(-turn).multiply(aim[index]))
    })
  }
}
