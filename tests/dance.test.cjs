const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')

// Keep the actual joint positions, rotations and scale. No textures or GPU needed.
async function skeleton(id) {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const file = readFileSync(`src/students/student_${id}.glb`)
  const { asset, scenes, nodes } = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)))
  const rig = nodes.map(({ mesh, skin, ...node }) => node)
  const model = await new GLTFLoader().parseAsync({ asset, scenes, nodes: rig }, '')
  return model.scene
}

let server, students
before(async () => {
  const { createServer } = await import('vite')
  server = await createServer({ server: { middlewareMode: true, hmr: false } })
  students = (await server.ssrLoadModule('/src/students.ts')).students
})
after(() => server?.close())

test('dancing Students step sideways and forward without jumping or sliding between poses', async () => {
  const { Vector3 } = await import('three')
  const { studentDance } = await server.ssrLoadModule('/src/dance.ts')
  for (const [i, student] of students.entries()) {
    const root = await skeleton(student.id)
    const feet = ['Left', 'Right'].map(side => root.getObjectByName('mixamorig' + side + 'Foot'))
    const start = feet.map(foot => foot.getWorldPosition(new Vector3()))
    // The heel can rise while the front of a shoe stays on the parquet.
    const sole = start.map((p, j) => feet[j].worldToLocal(new Vector3(p.x, 0, p.z + 0.16)))
    const last = sole.map((p, j) => feet[j].localToWorld(p.clone()))
    const animate = studentDance(root, i)
    let sideways = 0, forward = 0
    for (let frame = 0; frame < 120 * 30; frame++) {
      const beats = frame / 24
      const energy = Math.min(1, beats) * (0.85 + 0.15 * Math.sin(beats))
      animate(frame / 60, { beats, energy, accent: 0.4, pace: 1 })
      let planted = false
      for (const [j, foot] of feet.entries()) {
        const p = foot.localToWorld(sole[j].clone())
        const lift = p.y
        const travel = p.distanceTo(last[j])
        assert.ok(lift >= -0.001 && travel < 0.03, `${student.id} at beat ${beats}, lift ${lift}, travel ${travel}`)
        if (lift < 0.006 && travel < 0.002) planted = true
        sideways = Math.max(sideways, Math.abs(p.x - start[j].x))
        forward = Math.max(forward, p.z - start[j].z - 0.16)
        last[j].copy(p)
      }
      assert.ok(planted, `${student.id} lost floor contact at beat ${beats}`)
    }
    assert.ok(sideways > 0.05 && forward > 0.08, student.id + ' missing a step pattern')
  }
})

test('a fast pulse gives a bigger knee bend and more active hands at the same audio level', async t => {
  const { studentDance } = await server.ssrLoadModule('/src/dance.ts')
  const { createDanceRhythm } = await server.ssrLoadModule('/src/rhythm.ts')
  const { Vector3 } = await import('three')
  async function motion(bpm) {
    const root = await skeleton(students[3].id)
    const animate = studentDance(root, 3)
    const hips = root.getObjectByName('mixamorigHips')
    const hand = root.getObjectByName('mixamorigRightHand')
    const clock = createDanceRhythm()
    let low = Infinity, high = -Infinity, travel = 0
    const last = new Vector3()
    for (let frame = 0; frame < 720; frame++) {
      const time = frame / 60
      const hit = (frame * bpm / 3600) % 1 < 0.15
      animate(time, clock.update(1 / 60, time, hit ? 1 : 0, 0.25))
      const point = hand.getWorldPosition(new Vector3())
      if (frame >= 240) {
        low = Math.min(low, hips.position.y)
        high = Math.max(high, hips.position.y)
        travel += point.distanceTo(last)
      }
      last.copy(point)
    }
    return { dip: high - low, travel }
  }
  const slow = await motion(80)
  const fast = await motion(150)
  t.diagnostic(JSON.stringify({ slow, fast }))
  assert.ok(fast.dip > slow.dip * 1.3)
  assert.ok(fast.travel > slow.travel * 1.5)
})

test('seated Students look around and shift their weight and hands while keeping their feet still', async () => {
  const { Vector3 } = await import('three')
  const { studentDance } = await server.ssrLoadModule('/src/dance.ts')
  for (const [i, student] of students.entries()) {
    const root = await skeleton(student.id)
    const animate = studentDance(root, i)
    const position = name => root.getObjectByName('mixamorig' + name).getWorldPosition(new Vector3())
    const sitting = { ...student, seated: 1, dancing: 0 }
    const pose = seconds => {
      animate(seconds, { beats: 0, energy: 0, accent: 0, pace: 0 }, sitting)
      const chest = root.getObjectByName('mixamorigSpine2')
      return {
        gaze: root.getObjectByName('mixamorigHead').getWorldDirection(new Vector3()),
        neck: position('Neck'),
        hands: ['Left', 'Right'].map(side => chest.worldToLocal(position(side + 'Hand'))),
        feet: ['Left', 'Right'].map(side => position(side + 'Foot')),
      }
    }
    const start = pose(0)
    let turn = 0, lean = 0, gesture = 0
    for (let frame = 1; frame <= 12 * 30; frame++) {
      const { gaze, neck, hands, feet } = pose(frame / 30)
      turn = Math.max(turn, gaze.angleTo(start.gaze))
      lean = Math.max(lean, neck.distanceTo(start.neck))
      for (const [j, hand] of hands.entries()) {
        gesture = Math.max(gesture, hand.distanceTo(start.hands[j]))
        assert.ok(feet[j].distanceTo(start.feet[j]) < 0.002, student.id + ' slid a foot')
      }
    }
    assert.ok(gesture > 0.06, student.id + ' kept both hands still')
    assert.ok(lean > 0.04, student.id + ' stayed upright')
    assert.ok(turn > 0.35, student.id + ' never looked away')
  }
})

test('all Students wait in separate chairs and leave for the Dance Floor after playback starts', async () => {
  const { studentLife } = await server.ssrLoadModule('/src/student-life.ts')
  const { hall } = await server.ssrLoadModule('/src/layout.ts')
  const crowd = students.map(s => ({ ...s }))
  let seed = 11
  const advance = studentLife(crowd, () => (seed = seed * 16807 % 2147483647) / 2147483647)
  const player = { x: hall.desk.x, z: hall.desk.z - 0.6 }
  assert.equal(new Set(crowd.map(s => s.seat)).size, 20)
  assert.ok(crowd.every(s => s.seat && s.activity === 'sit' && s.seated === 1 && !s.dancing))
  for (let i = 0; i < 120; i++) advance(0, player)
  assert.deepEqual(crowd, students)
  const danced = new Set()
  for (let frame = 0; frame < 30 * 15; frame++) {
    advance(1 / 15, player)
    if (frame === 10) assert.ok(crowd.some(s => s.seated > 0 && s.seated < 1))
    for (const s of crowd) if (s.activity === 'dance') {
      assert.ok(s.stride > 0.5, s.id + ' walked away from the chair')
      danced.add(s.id)
    }
  }
  assert.equal(danced.size, 20)
})

test('each Student takes a break, leaves the chair and rejoins the Dance Floor', async () => {
  const { studentLife, footprint } = await server.ssrLoadModule('/src/student-life.ts')
  const { hall } = await server.ssrLoadModule('/src/layout.ts')
  const crowd = students.map(s => ({ ...s }))
  const player = hall.chairs.rows[1][3]
  let seed = 11
  const advance = studentLife(crowd, () => (seed = seed * 16807 % 2147483647) / 2147483647)
  const seated = new Map()
  const returned = new Set()
  const visited = new Set()
  const dt = 1 / 15
  for (let frame = 0; frame < 240 / dt; frame++) {
    const previous = crowd.map(s => ({ ...s }))
    advance(dt, player, player)
    const occupied = new Set([player])
    const bodies = []
    for (const [i, s] of crowd.entries()) {
      const old = previous[i]
      assert.ok(Math.hypot(old.x - s.x, old.z - s.z) <= 1.4 * dt, s.id + ' jumped')
      assert.ok(Math.hypot(s.x, s.z) >= hall.treeRadius + 0.36, s.id + ' entered the tree')
      const body = footprint(s)
      for (const other of bodies) {
        assert.ok(Math.hypot(body.x - other.x, body.z - other.z) >= body.radius + other.radius,
          s.id + ' crossed another Student')
      }
      bodies.push(body)
      if (s.seat) {
        assert.ok(!occupied.has(s.seat), 'chair already reserved')
        occupied.add(s.seat)
      }
      if (s.activity === 'sit') {
        assert.equal(s.seated, 1)
        assert.ok(Math.hypot(s.x - s.seat.x, s.z - s.seat.z) < 0.03)
        if (old.activity !== 'sit') seated.set(s.id, frame)
      } else if (s.activity === 'dance') {
        assert.equal(s.seat, undefined)
        assert.equal(s.seated, 0)
        if (seated.has(s.id)) {
          assert.ok((frame - seated.get(s.id)) * dt >= 11, 'rest ended too early')
          returned.add(s.id)
        }
        if (Math.hypot(s.x - students[i].x, s.z - students[i].z) > 0.8) visited.add(s.id)
      }
    }
  }
  assert.equal(returned.size, 20)
  assert.equal(visited.size, 20)
})

test('a dancing Student between the Player and a free chair blocks sitting', async () => {
  const { hall } = await server.ssrLoadModule('/src/layout.ts')
  const { lookForChair } = await server.ssrLoadModule('/src/seating.ts')
  const { footprint } = await server.ssrLoadModule('/src/student-life.ts')
  const { PerspectiveCamera } = await import('three')
  const chair = hall.chairs.rows[1][3]
  const camera = new PerspectiveCamera()
  camera.position.set(chair.x - 1.45, 1.58, chair.z)
  camera.lookAt(chair.x, 0.7, chair.z)
  const dancer = { ...students[0], seated: 0, x: chair.x - 0.78, z: chair.z }
  assert.equal(lookForChair(camera, new Set(), [footprint(dancer)]), undefined)
  assert.equal(lookForChair(camera, new Set(), []), chair)
})

test('a Student waits for space to stand and gives the chair back to the Player', async () => {
  const { studentLife, footprint } = await server.ssrLoadModule('/src/student-life.ts')
  const { lookForChair } = await server.ssrLoadModule('/src/seating.ts')
  const { PerspectiveCamera } = await import('three')
  const crowd = students.map(s => ({ ...s }))
  const student = crowd.find(s => s.activity === 'sit')
  const chair = student.seat
  const camera = new PerspectiveCamera()
  let seed = 31
  const advance = studentLife(crowd, () => (seed = seed * 16807 % 2147483647) / 2147483647)
  const selection = () => lookForChair(camera, new Set(crowd.map(s => s.seat)), crowd.map(footprint))
  camera.position.set(chair.x + 1, 1.58, chair.z)
  camera.lookAt(chair.x, 0.7, chair.z)
  for (let i = 0; i < 100; i++) advance(0.1, camera.position)
  assert.equal(student.activity, 'sit', 'no room to stand in front of the Player')
  assert.equal(selection(), undefined)
  camera.position.x = chair.x + 1.43
  camera.lookAt(chair.x, 0.7, chair.z)
  for (let i = 0; i < 400; i++) {
    advance(0.1, camera.position)
    if (student.activity === 'dance' && selection() === chair) return
  }
  assert.fail('the chair never became available again')
})
