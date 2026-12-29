import { CatmullRomCurve3, Vector3 } from 'three'
import { strands } from './textures.mjs'
import { cut } from './cuts.mjs'

const { sin, cos, PI, abs, max, min } = Math
const tau = 2 * PI
const clamp = x => max(0, min(1, x))
const bell = x => Math.exp(-x * x)

// Follow the skull in the base mesh's bind pose, in millimetres.
// a is the angle from the forehead, t runs down from the crown.
function scalp(a, t) {
  const d = max(0, t - 1.55)
  const r = sin(t) * (1 + 0.10 * cos(t) ** 2)
  const x = 79 * r * sin(a)
  const z = 18 + 101 * r * cos(a) - 10 * d
  const y = 1640 + 98 * cos(t)
  return new Vector3(x, y, z)
}

function edge(a) {
  const u = Math.acos(cos(a))
  return 1.16 + 0.49 * clamp((u - 0.54) / 0.55) + 0.31 * bell((u - 1.16) / 0.14)
    + 0.81 * clamp((u - 1.6) / 0.85)
}

function surface() {
  const positions = [], normals = [], uv = [], colors = [], indices = []
  function point(p, n, u, v, value) {
    positions.push(p.x / 1000, p.y / 1000, p.z / 1000)
    normals.push(n.x, n.y, n.z)
    uv.push(u, v)
    colors.push(value, value, value)
  }
  function quad(stride) {
    const i = positions.length / 3 - 1
    indices.push(i - stride - 1, i - 1, i, i, i - stride, i - stride - 1)
  }
  return { positions, normals, uv, colors, indices, point, quad }
}

export function hair({ seed, volume, sweep, fringe, style = 'swept' }) {
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const cap = surface(), locks = surface()
  const center = new Vector3(0, 1640, 18)
  const outward = p => p.clone().sub(center).multiply(new Vector3(1.5, 1, 1)).normalize()
  for (let j = 0; j <= 24; j++) {
    for (let i = 0; i <= 96; i++) {
      const a = i * tau / 96, t = edge(a) * j / 24
      const p = scalp(a, t), n = outward(p)
      cap.point(p.addScaledVector(n, 4 + 4 * bell((t - 0.95) / 0.45) - 10 * (j / 24) ** 9), n, i / 96, j / 24, 0.26)
      if (i && j) cap.quad(97)
    }
  }

  function ribbon(path, width, shade, steps = 10) {
    for (let j = 0; j <= steps; j++) {
      const v = j / steps, p = path(v), n = outward(p)
      // Below the nape the waves hang down the back. A radial normal
      // would point down the strand and flip the ribbon at the next bend.
      if (style === 'waves' && p.y < 1600) {
        const t = clamp((1600-p.y)/85)
        n.lerp(new Vector3(p.x/245,0,-1).normalize(),t*t*(3-2*t)).normalize()
      }
      const side = n.clone().cross(path(v + 0.001).sub(path(v - 0.001))).normalize()
      const radius = width * (style === 'crop' ? 1.1 - v : 0.64 + 0.4 * sin(PI * v) - 0.61 * v ** 2)
      for (let i = 0; i <= 4; i++) {
        const u = i / 2 - 1
        const pos = p.clone().addScaledVector(side, radius * u).addScaledVector(n, -0.22 * radius * u * u)
        const normal = n.clone().addScaledVector(side, (style === 'curls' ? 0.97 : 0.42) * u).normalize()
        locks.point(pos, normal, i / 4, v, shade * (0.48 + 0.52 * sin(v * 2.5)))
        if (i && j) locks.quad(5)
      }
    }
  }

  const newCut = ['buns','braids','coils','pixie','waves','long'].includes(style)
  if (newCut) cut({ scalp, outward, edge, ribbon, random, style, volume, sweep, fringe })
  if (style === 'bob' || style === 'ponytail') {
    const bob = style === 'bob'
    const point = (a, t, lift) => {
      const p = scalp(a, t)
      return p.addScaledVector(outward(p), lift * volume)
    }
    const root = new Vector3(0, 1718, -66)
    const curve = (points, width, value) => {
      const spline = new CatmullRomCurve3(points)
      ribbon(v => spline.getPoint(clamp(v)), width, value, 14)
    }
    for (let i = 0; i < 460; i++) {
      const a = tau * i / 460, b = a + 0.16 * (random() - 0.5)
      const lift = 5 + 16 * random()
      const width = 5 + 11 * random(), value = 0.52 + random() * 0.48
      if (bob) {
        const front = cos(a) > 0.65
        const top = point(a, 0.66, lift + 3)
        const mid = point(b, 1.18, lift + 4)
        if (front) {
          // Sweep a fringe across the forehead from an off-centre part.
          const end = 1.22 + 0.34 * fringe + 0.072 * random() + 0.05 * sin(a * 5)
          curve([point(a - 0.8*sweep, 0.18, 0), point(a - 0.5*sweep, 0.76, lift+4),
            point(a - 0.2*sweep, 1.20, lift+5), point(b, end, 8)], width, value)
        } else {
          const length = 1470 + 19 * random() - 15 * cos(b)
          const side = point(b, 1.58, lift + 8)
          const bottom = new Vector3(side.x * 1.04, length, side.z + 14)
          curve([point(a, -0.14, 2), point(a,0.34,lift+4), top, mid, side,
            new Vector3(side.x * 1.04, 1550, side.z + 4), bottom,
            new Vector3(side.x * 0.86, length - 22, side.z + 21)], width, value)
        }
      } else {
        // Comb from the hairline to a high tie, following the skull.
        const t = edge(a) + 0.09 * random()
        const direction = scalp(a,t).sub(center).normalize()
        const knot = root.clone().sub(center).normalize()
        ribbon(v => {
          const d = direction.clone().lerp(knot,v).normalize()
          return point(Math.atan2(d.x,d.z),Math.acos(d.y), 2 + lift * sin(v*2.8))
        }, width, value, 12)
      }
    }
    if (bob) {
      // Fill in the part and break up the edge with fine outer strands.
      for (let i = 0; i < 115; i++) {
        const a = 0.74 + random() * (tau - 1.48)
        const p = point(a,1.52,22 + 9*random())
        curve([point(a,-0.5,5),point(a,0.12,18),point(a,0.55,24),point(a,1.12,27),p,
          new Vector3(p.x,1480 - random()*60,p.z+15)], 2 + random()*4, 0.95)
      }
    } else {
      for (let i = 0; i < 245; i++) {
        const a = random() * tau, radius = Math.sqrt(random())
        const x = cos(a) * radius, z = sin(a) * radius
        const wave = 6 + 11 * random()
        const end = 1340 + 105 * random()
        curve([root.clone().add(new Vector3(13*x, 12*z, 0)),
          new Vector3(29*x+35, 1772 + 32*z, -112),
          new Vector3(41*x+wave+77, 1693, -164 + 41*z),
          new Vector3(46*x+wave+94, 1560, -176 + 45*z),
          new Vector3(44*x-wave+98, 1460, -204 + 35*z),
          new Vector3(35*x-wave+84, end, -217 + 45*z)],
        6 + random()*12, 0.55 + random()*0.45)
      }
      for (const sign of [-1,1]) for (let i = 0; i < 25; i++) {
        const a = sign * (0.82 + random()*0.24)
        curve([point(a,0.84,2),point(a,1.26,15),point(a+0.13*sign,1.6,12),
          new Vector3(sign*(72+random()*8),1560,80),
          new Vector3(sign*66,1555-80*fringe-random()*28,95)], 1+random()*3,0.7)
      }
    }
  }
  if (newCut || style === 'bob' || style === 'ponytail') {
    // Convert from the shared hair template to base_student_woman's skull.
    for (const mesh of [cap, locks]) for (let i = 0; i < mesh.positions.length; i += 3) {
      mesh.positions[i] *= 0.918
      mesh.positions[i+1] = 1.577 + (mesh.positions[i+1] - 1.64) * 0.923
      mesh.positions[i+2] = 0.015 + (mesh.positions[i+2] - 0.018) * 0.919
      if (style==='long') {
        const underHat=clamp((mesh.positions[i+1]-1.598)/0.045)
        mesh.positions[i] *= 1-0.21*underHat
        mesh.positions[i+2] *= 1-0.32*underHat
      }
    }
    return { cap, locks, texture: strands(random, true, newCut) }
  }

  if (style === 'crop' || style === 'curls') {
    const curly = style === 'curls'
    // Distribute roots by area. Keep the sides close on the crop and
    // let the longer cut fall in loose spirals towards the temples.
    for (let i = 0; i < (curly ? 1020 : 2650); i++) {
      const a = random() * tau, limit = edge(a)
      const t = Math.acos(1 - random() * (1 - cos(limit)))
      const root = scalp(a, t), n = outward(root)
      const across = new Vector3(cos(a), 0, -sin(a))
      const down = across.clone().cross(n).normalize()
      const top = clamp((1.38 - t) * 1.55)
      const front = clamp(cos(a) * 2)
      const phase = tau * random()
      if (curly) {
        const radius = 8 + 10 * random()
        const lift = (15 + top * 22 + random() * 19) * volume
        const length = (32 + 26 * random()) * (1 - front + fringe * front)
        const angle = (1.1 + random() * 0.55) * tau * (random() > 0.5 ? 1 : -1)
        ribbon(v => {
          const angleAt = phase + angle * v
          return root.clone().addScaledVector(n, lift * sin(v * 2.64) + radius * cos(angleAt))
            .addScaledVector(across, radius * sin(angleAt) + sweep * 8 * v)
            .addScaledVector(down, length * v)
        }, 3 + random() * 7, 0.42 + random() * 0.58, 16)
      } else {
        const lift = (6 + random() * 7 + top * (12 + random() * 12)) * volume
        const lean = 0.8 + 0.4 * random()
        ribbon(v => root.clone().addScaledVector(n, 0.8 + lift * sin(1.6 * v))
          .addScaledVector(down, v * (15 - top * front * 33 * lean))
          .addScaledVector(across, v * (sweep * top * 13 + 6 * sin(phase + v))),
        1.6 + random() * 3.3, 0.5 + random() * 0.5, 4)
      }
    }
    return { cap, locks, texture: strands(random) }
  }

  if (['quiff','cap','scene','fade','curtains','shag','hawk'].includes(style)) {
    const lifted = (a,t,d) => {
      const p = scalp(a,t)
      return p.addScaledVector(outward(p),d*volume)
    }
    function tuft(points, width, brightness) {
      const curve = new CatmullRomCurve3(points)
      ribbon(t => curve.getPoint(clamp(t)), width, brightness, 12)
    }
    // The short underlayer follows the hairline behind the ears.
    const long = ['scene','shag','curtains'].includes(style)
    for (let i=0; i<940; i++) {
      const a = random()*tau, end = edge(a)*(0.37+0.7*random())
      const lift = 4+random()*6, shade = 0.44+0.52*random()
      ribbon(v => lifted(a+v*0.12*sweep,end-0.68*(1-v),lift*sin(2.6*v)),
        4+random()*6,shade,5)
    }
    for (let i=0; i<510; i++) {
      const a = tau*(i+random())/510-PI
      const sign = Math.sign(a), u = abs(a)
      const shade = 0.6+0.4*random(), width = 5+random()*11
      const lift = 11+random()*21, top = random()*0.4
      if (style === 'fade' || style === 'hawk') {
        // Tightly coiled high fade or narrow, forward-pointing spikes.
        const t = Math.acos(1-random()*0.56)
        const p = scalp(a,t), n = outward(p)
        const side = new Vector3(cos(a),0,-sin(a))
        const d = random()*tau
        if (style==='fade') {
          const h=(13+random()*13)*clamp((1.16-t)*3)
          ribbon(v=>p.clone().addScaledVector(n,5+h*sin(2.4*v)+4*cos(8*v+d))
            .addScaledVector(side,8*sin(9*v+d)),6,shade,9)
        } else {
          const height = (40+random()*33)*bell(p.x/36)
          const tip = new Vector3(0.29*p.x+random()*12-6,p.y+height,p.z+27)
          tuft([p,p.clone().addScaledVector(n,12).lerp(tip,0.31),tip],width,shade)
        }
      } else if (style==='cap') {
        if (u<0.96) continue
        const end = edge(a)+0.36*random()
        tuft([scalp(a,1.04),lifted(a,1.56,13),lifted(a+0.14,end,16),
          lifted(a+0.31,end+0.06,23)],width*0.6,shade)
      } else if (style==='quiff') {
        if (u>1.2) continue
        const x = a/1.2
        const h = 4+lift-23*x*x
        tuft([lifted(a,1.23,1),lifted(a+0.18,0.88,h*0.63),
          new Vector3(74*x+13,1732+h,63-47*x*x),
          new Vector3(62*x+20,1730+h*0.55,-19),lifted(PI-a,1.2,4)],width,shade)
      } else if (long) {
        const shag = style==='shag', side = style==='scene'
        const start = side ? -sweep*0.75 : sign*0.11
        const front = u<1.03
        if (front) {
          // Sweep from a single temple or part into two arches.
          const b = side ? (a+1.03)*0.87*sweep-0.46*sweep : a
          const end = side ? 1.16+0.60*clamp(b*sweep+0.4)*fringe :
            1.01+fringe*(0.13+0.54*u)
          const h = side?lift:lift+11
          tuft([lifted(start,top,3),lifted(start*0.7+b*0.3,0.65,h),
            lifted(start*0.42+b*0.58,1.1,h+6),
            lifted(b,end+0.14*random(),16+random()*9)],width,shade)
        } else {
          const p=lifted(a,1.48,lift+4)
          const drop=(shag?164:side?98:79)*(0.44+0.66*random())*(1-0.3*cos(a))
          tuft([scalp(a,-0.1),lifted(a,0.51,lift),lifted(a+sign*0.13,1.06,lift+6),p,
            new Vector3(p.x*0.91,1644-drop*0.61,p.z-7),
            new Vector3(p.x*(shag?1.21:1.04),1644-drop,p.z-(shag?28:14))],width,shade)
        }
      }
    }
    return { cap,locks,texture: strands(random,false,long) }
  }

  // Arched ribbons with a separate strand mask and tapered, lifted tips.
  function lock(a, start, end, turn, width, lift, shade) {
    const wiggle = (random() - 0.5) * 0.14, curl = random() * 6, flip = random() * 6
    ribbon(t => {
      const angle = a + sweep * (turn * (1 - t) + wiggle * sin(PI * 2 * t))
      const p = scalp(angle, start + (end - start) * t)
      const n = outward(p)
      const height = lift * volume * sin(PI * t * 0.87) + 2 * sin(6 * t + curl) + flip * t ** 5
      return p.addScaledVector(n, height)
    }, width, shade)
  }

  for (let layer = 0; layer < 5; layer++) {
    const count = 54 + layer * 9
    for (let i = 0; i < count; i++) {
      const a = tau * (i + random()) / count
      const front = clamp((cos(a) - 0.27) * 2)
      const length = edge(a) + 0.14 + random() * 0.20 + front * (0.05 + 0.35 * cos(a - sweep * 0.55)) * fringe
      const end = min(length, 2.9 - 1.09 * front) * (1 - layer * 0.116)
      const turn = front * (-0.84 - 0.21 * random()) + 0.15 * sin(a * 3) + 0.24 * (random() - 0.5)
      lock(a, max(-0.24, end - 1.35 - random() * 0.45), end, turn,
        7 + 8 * random(), 6 + random() * 7 + layer * 2.3 + front * 7, 0.49 + random() * 0.51)
    }
  }
  for (let i = 0; i < 60; i++) {
    const a = sweep * (random() * 1.6 - 0.63)
    lock(a, 0.1 + random() * 0.4, 1.28 + 0.39 * fringe + 0.18 * random(),
      -0.74 * random() - 0.34, 3 + 5 * random(), 12 + random() * 12, 0.52 + random() * 0.48)
  }
  // Short layers to soften the hairline around the ears and at the temples.
  for (const sign of [-1,1]) {
    for (let i = 0; i < 90; i++) {
      const a = (0.86 + random() * 1.35) * sign
      const end = edge(a) + 0.06 + random() * 0.17 - 0.12 * bell((abs(a) - 1.6) / 0.25)
      lock(a, end - 0.62, end, -sign * (0.09 + random() * 0.14),
        3 + 4 * random(), 3 + 5 * random(), 0.4 + random() * 0.32)
    }
  }
  for (let i = 0; i < 140; i++) {
    const a = random() * tau
    lock(a, -0.24, edge(a) * (0.45 + random() * 0.60), -0.4 * cos(a) - 0.18,
      1 + random() * 3, 16 + random() * 10, 0.6 + random() * 0.4)
  }
  return { cap, locks, texture: strands(random) }
}
