import { CatmullRomCurve3, TubeGeometry, Vector3 } from 'three'

// Rounded rectangular rims. Bend the front back at the temples and tuck
// the tips of the arms behind the ears. All dimensions are in millimetres.
export function glasses(round = false) {
  const frames = { positions: [], normals: [], indices: [] }
  const lenses = { positions: [], normals: [], indices: [] }
  function tube(points, radius, closed = false) {
    const curve = new CatmullRomCurve3(points, closed)
    const mesh = new TubeGeometry(curve, points.length * 5, radius, 8, closed)
    const offset = frames.positions.length / 3
    frames.positions.push(...mesh.attributes.position.array)
    frames.normals.push(...mesh.attributes.normal.array)
    for (const index of mesh.index.array) frames.indices.push(offset + index)
    return curve
  }
  const front = (x, y) => new Vector3(x, 1618 + y, 125 - x * x * 0.0036 + y * 0.05)
  for (const sign of [-1, 1]) {
    const outline = round ? Array.from({length: 16}, (_, i) => {
      const a = (7-i)*Math.PI/8
      return front((35+25*Math.cos(a))*sign, 23*Math.sin(a))
    }) : [[10,10],[15,15],[36,17],[59,16],[66,13],[65,1],[60,-13],
      [53,-16],[30,-17],[18,-15],[13,-10],[10,0]].map(([x,y]) => front(x * sign,y))
    const rim = tube(outline, round ? 1.45 : 1.85, true)
    if (!round) tube(outline.slice(0,5), 2.25)
    tube([outline[round ? 6 : 4], ...[[71,1629,104],[74,1628,88],[78,1624,39],[79,1620,15],
      [78,1615,5],[75,1592,-9]].map(([x,y,z]) => new Vector3(x * sign,y,z))], 2.1)
    const start = lenses.positions.length / 3
    const points = [front(37 * sign,0), ...rim.getPoints(60)]
    for (const p of points) {
      lenses.positions.push(p.x, p.y, p.z)
      lenses.normals.push(...new Vector3(0.0072 * p.x, -0.05, 1).normalize().toArray())
    }
    for (let i = 1; i <= 60; i++) {
      const k = start + i
      lenses.indices.push(start, sign === 1 ? k + 1 : k, sign === 1 ? k : k + 1)
    }
  }
  tube([front(-10,6),front(-6,8),front(0,8.6),front(6,8),front(10,6)], 2)
  for (const mesh of [frames, lenses]) mesh.positions = mesh.positions.map(value => value / 1000)
  return { frames, lenses }
}
