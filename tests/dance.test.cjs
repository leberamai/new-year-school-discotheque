const { test } = require('node:test')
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

test('dancing Students step sideways and forward without jumping or sliding between poses', async t => {
  const { createServer } = await import('vite')
  const { Vector3 } = await import('three')
  const server = await createServer({ server: { middlewareMode: true, hmr: false } })
  t.after(() => server.close())
  const { studentDance } = await server.ssrLoadModule('/src/dance.ts')
  const { students } = await server.ssrLoadModule('/src/students.ts')
  for (const [i, student] of students.entries()) {
    if (student.activity !== 'dance') continue
    const root = await skeleton(student.id)
    const feet = ['Left', 'Right'].map(side => root.getObjectByName('mixamorig' + side + 'Foot'))
    const start = feet.map(foot => foot.getWorldPosition(new Vector3()))
    // The heel can rise while the front of a shoe stays on the parquet.
    const sole = start.map((p, j) => feet[j].worldToLocal(new Vector3(p.x, 0, p.z + 0.16)))
    const last = sole.map((p, j) => feet[j].localToWorld(p.clone()))
    const animate = studentDance(root, i)
    let sideways = 0, forward = 0
    for (let frame = 0; frame < 120 * 30; frame++) {
      const beats = frame / 30
      const energy = Math.min(1, beats) * (0.85 + 0.15 * Math.sin(beats))
      animate(frame / 60, { beats, energy, accent: 0.4 })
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
