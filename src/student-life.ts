import { MathUtils } from 'three'
import { hall, playerRadius, type Seat } from './layout'
import type { Student } from './students'

type Point = Pick<Seat, 'x' | 'z'>
type Block = Point & { radius: number }
const { sin, cos, atan2, hypot, abs, PI } = Math
const distance = (a: Point, b: Point) => hypot(a.x - b.x, a.z - b.z)
const facing = (a: Point, b: Point) => atan2(b.x - a.x, b.z - a.z)
const angle = (yaw: number) => atan2(sin(yaw), cos(yaw))
const chairs = hall.chairs.rows.slice(0, 2).flat()
const chairFront = 0.52
const approach = (seat: Seat) => ({ x: seat.x - Math.sign(seat.x) * chairFront, z: seat.z })

export function footprint(s: Student) {
  // Cover the knees in front of a chair as the Student sits or stands.
  return { x: s.x + 0.32 * sin(s.yaw) * s.seated, z: s.z, radius: 0.36 - 0.12 * s.seated }
}

function clear(a: Point, b: Point, blocks: Block[]) {
  const dx = b.x - a.x, dz = b.z - a.z
  const length = dx * dx + dz * dz
  return blocks.every(({ x, z, radius }) => {
    const t = length && MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / length, 0, 1)
    // Someone can step into personal space mid-route. Always allow separating.
    if (length && t === 0) return true
    return (x - a.x - t * dx) ** 2 + (z - a.z - t * dz) ** 2 >= radius ** 2
  })
}

// The level parquet is convex except for the tree and people. Try a straight
// walk, then the shortest clear detour. Prefer another destination to a maze.
function route(a: Point, b: Point, blocks: Block[]) {
  if (!clear(b, b, blocks)) return
  if (clear(a, b, blocks)) return [b]
  let best = distance(a, b) + 3
  let turn: Point | undefined
  for (let x = -4.75; x <= 4.75; x += 0.5) {
    for (let z = -6.5; z <= 6.5; z += 0.5) {
      const p = { x, z }
      const length = distance(a, p) + distance(p, b)
      if (length < best && clear(a, p, blocks) && clear(p, b, blocks)) {
        best = length
        turn = p
      }
    }
  }
  if (turn) return [turn, b]
}

function turn(s: Student, yaw: number, dt: number, speed: number) {
  const delta = angle(yaw - s.yaw)
  s.yaw += MathUtils.clamp(delta * (1 - Math.exp(-6 * dt)), -speed * dt, speed * dt)
  return abs(delta)
}

export function studentLife(students: Student[], random = Math.random) {
  const between = (a: number, b: number) => a + random() * (b - a)
  const people = students.map((s, i) => ({
    s, speed: between(0.94, 1.32), path: [] as Point[], waiting: 0,
    restIn: 8 + (i * 29 + 5) % 69 + between(0, 4),
    firstDance: true, moveIn: i * 0.31 + between(0.05, 0.35),
    sitting: s.seated, lookIn: between(0.4, 4), yaw: s.yaw,
  }))
  type Person = typeof people[number]

  function obstacles(person: Person, player: Point, seat?: Seat): Block[] {
    const blocks: Block[] = [
      { x: 0, z: 0, radius: hall.treeRadius + 0.52 },
      { x: player.x, z: player.z, radius: playerRadius + 0.43 },
    ]
    if (seat) blocks.push({ ...approach(seat), radius: 0.77 })
    for (const other of people) {
      if (other === person) continue
      const body = footprint(other.s)
      // Neighbouring chairs are 61 cm apart. Leave space to rise beside
      // seated knees, then use the wider clearance around moving people.
      blocks.push({ ...body, radius: body.radius + (other.s.seated === 1 ? 0.36 : 0.42) })
      // Keep the aisle in front clear while a Student rises from a chair.
      if (other.s.seated && other.path.length) blocks.push({ ...approach(other.s.seat!), radius: 0.78 })
    }
    return blocks
  }

  function choose(person: Person, player: Point, occupied?: Seat) {
    const { s } = person
    const from = s.seat ? approach(s.seat) : s
    const blocks = obstacles(person, player, occupied)
    if (s.seat && !clear(from, from, blocks)) return
    const resting = !s.seat && person.restIn <= 0
    if (resting) {
      // Give the Player first choice of chairs that are already within reach.
      const free = chairs.filter(chair => chair !== occupied && distance(chair, player) > 1.5
        && !students.some(other => other.seat === chair))
      free.sort((a, b) => distance(a, s) - distance(b, s))
      for (const chair of free.slice(0, 10)) {
        const path = route(from, approach(chair), blocks)
        if (!path) continue
        s.seat = chair
        person.path = path
        return
      }
      return
    }
    // Join a loose group, leaving room for the neighbours' arms. On a break
    // from dancing, the next group can be several metres from the old one.
    for (let i = 0; i < (person.firstDance ? 60 : 36); i++) {
      let target: Point
      if (person.firstDance) {
        // Start on the same side of the tree, even before a group has formed.
        target = { x: Math.sign(from.x) * between(0.1, 3.85), z: from.z + between(-4.5, 4.5) }
      } else {
        const yaw = between(0, 2 * PI)
        const length = s.seat ? between(2.1, 5.6) : between(0.95, 2.35)
        target = { x: from.x + length * sin(yaw), z: from.z + length * cos(yaw) }
      }
      if (abs(target.x) > 3.85 || abs(target.z) > 6.25 || hypot(target.x, target.z) < 2.25) continue
      if (distance(target, player) < 1.15) continue
      const neighbours = people.filter(p => p !== person).map(p => distance(target, p.path.at(-1) ?? p.s))
      const nearest = Math.min(...neighbours)
      if (person.firstDance ? nearest < 1.25 : nearest < 1.55 || nearest > 3.1) continue
      const path = route(from, target, blocks)
      if (!path) continue
      person.path = path
      return
    }
  }

  function advance(person: Person, dt: number, player: Point, seat?: Seat) {
    const { s, path } = person
    const target = path[0]
    const length = distance(s, target)
    const delta = turn(s, facing(s, target), dt, 3.4)
    const speed = person.speed * Math.max(0, cos(delta)) * Math.min(1, length / 0.34 + 0.14)
    const travel = Math.min(length, dt * speed)
    const next = { x: s.x + (target.x - s.x) * travel / length, z: s.z + (target.z - s.z) * travel / length }
    const blocks = obstacles(person, player, seat)
    if (!clear(s, next, blocks)) {
      person.waiting += dt
      if (person.waiting > 0.6) {
        const detour = route(s, path.at(-1)!, blocks)
        if (detour) person.path = detour
        else {
          // A Player may stop in the aisle. Yield and try again later.
          s.seat = undefined
          person.path = []
          person.moveIn = between(1, 3)
          person.restIn = Math.max(2, person.restIn)
        }
        person.waiting = 0
      }
      return 0
    }
    person.waiting = 0
    Object.assign(s, next)
    s.stride += travel
    if (length <= travel + 0.0001) path.shift()
    return speed
  }

  function settle(person: Person, dt: number, down: boolean) {
    const { s } = person
    const seat = s.seat!
    person.sitting = MathUtils.clamp(person.sitting + (down ? dt : -dt) / 1.05, 0, 1)
    s.seated = MathUtils.smoothstep(person.sitting, 0, 1)
    s.x = seat.x - Math.sign(seat.x) * MathUtils.lerp(chairFront, 0.015, s.seated)
    if (s.seated === 1) {
      s.activity = 'sit'
      person.moveIn = between(11, 23)
    } else if (s.seated === 0) {
      s.seat = undefined
      person.restIn = between(53, 91)
    }
  }

  let first = 0
  return (dt: number, player: Point, seat?: Seat) => {
    if (!dt) return
    let moving = people.filter(p => p.s.activity === 'walk').length
    // Rotate priority so the last Student in the list also gets a turn.
    const start = first
    for (let i = 0; i < people.length; i++) {
      const index = (start + i) % people.length
      const person = people[index]
      const { s } = person
      const startYaw = s.yaw
      let speed = 0
      if (s.activity !== 'walk') {
        person.moveIn -= dt
        if (s.activity === 'dance') {
          person.restIn -= dt
          person.lookIn -= dt
          if (person.lookIn <= 0) {
            const nearby = students.filter(p => p !== s && p.activity === 'dance' && distance(p, s) < 3.2)
            // Favour someone who is already facing us over an abrupt about-turn.
            const partners = nearby.filter(p => cos(p.yaw - facing(p, s)) > 0.6 && cos(s.yaw - facing(s, p)) > 0)
            const group = partners.length ? partners : nearby
            const neighbour = group[Math.floor(random() * group.length)]
            person.yaw = facing(s, neighbour ?? { x: 0, z: 0 }) + between(-0.38, 0.38)
            person.lookIn = between(4, 10)
          }
          turn(s, person.yaw, dt, 0.73)
        }
        if (moving < (person.firstDance ? 9 : 3) && (person.moveIn <= 0 || (s.activity === 'dance' && person.restIn <= 0))) {
          choose(person, player, seat)
          if (person.path.length) {
            s.activity = 'walk'
            first = (index + 1) % people.length
            moving++
          } else {
            person.moveIn = between(1, 3)
            person.restIn = Math.max(1, person.restIn)
          }
        }
      }
      if (s.activity === 'walk') {
        if (s.seated && person.path.length) settle(person, dt, false)
        else if (person.path.length) speed = advance(person, dt, player, seat)
        else if (s.seat) {
          if (turn(s, s.seat.yaw + PI, dt, 3.5) < 0.07) settle(person, dt, true)
        } else {
          person.firstDance = false
          s.activity = 'dance'
          person.yaw = s.yaw
          person.lookIn = 0
          person.moveIn = between(15, 31)
        }
      }
      s.walking = MathUtils.damp(s.walking, speed / person.speed, 9, dt)
      const rotation = s.yaw - startYaw
      s.pivot += abs(rotation) * 0.5
      s.turning = MathUtils.damp(s.turning, MathUtils.clamp(rotation / (dt * 2.5), -1, 1), 9, dt)
      s.dancing = MathUtils.damp(s.dancing, s.activity === 'dance' ? 1 : 0, 6, dt)
    }
  }
}
