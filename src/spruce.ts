import {
  Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, type Group, InstancedMesh, Matrix4,
  Mesh, MeshBasicMaterial, MeshPhongMaterial, PlaneGeometry, type Vector3,
} from 'three'
import { model } from './layout'
import { glow, paint } from './surfaces'

// The outer tips and everything hanging from them share the walking boundary.
export function branchRadius(y: number) {
  return model.treeRadius * (3.15 - y) / 2.95
}

function spruceSpray() {
  return paint(1024, 512, ctx => {
    ctx.lineCap = 'round'
    function twig(x: number, y: number, dx: number, dy: number, width: number) {
      ctx.strokeStyle = '#654028'
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + dx, y + dy)
      ctx.stroke()
      const angle = Math.atan2(dy, dx)
      const length = Math.hypot(dx, dy)
      for (let i = 0; i < length; i += 1.5) {
        const t = i / length
        const px = x + t * dx
        const py = y + t * dy
        const direction = angle + (Math.random() - 0.5) * 2.9
        const size = 11 + Math.random() * 19
        ctx.lineWidth = 2 + Math.random() * 3
        ctx.strokeStyle = `hsl(${97 + Math.random() * 38} 43% ${16 + Math.random() * 20 + t * 9}%)`
        ctx.beginPath()
        ctx.moveTo(px, py)
        ctx.lineTo(px + size * Math.cos(direction), py + size * Math.sin(direction))
        ctx.stroke()
      }
    }
    twig(0, 256, 990, 0, 12)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const x = 10 + i * 81 + Math.random() * 24
        const spread = Math.min(1, (990 - x) / 460)
        const dx = (135 + Math.random() * 95) * spread
        const dy = side * (132 + Math.random() * 86) * spread
        twig(x, 256, dx, dy, 5)
        for (let j = 1; j <= 3; j++) {
          const t = j / 7
          twig(x + t * dx, 256 + t * dy, dx * 0.42, dy * (j % 2 ? 0.08 : 0.43), 3)
        }
      }
    }
  })
}

export function addSpruce(room: Group, hangers: Vector3[]) {
  const trunk = new Mesh(new CylinderGeometry(0.015, 0.105, 3.13), new MeshPhongMaterial({ color: 0x654232 }))
  trunk.position.y = 3.13 / 2
  const stand = new Mesh(new CylinderGeometry(0.27, 0.46, 0.22, 16), new MeshPhongMaterial({ color: 0x883129 }))
  stand.position.y = 0.11
  const shadow = new Mesh(new PlaneGeometry(4.2, 4.2), new MeshBasicMaterial({
    map: glow(), color: 0x10091a, transparent: true, opacity: 0.92, depthWrite: false,
  }))
  shadow.position.y = 0.005
  shadow.rotation.x = -Math.PI / 2
  shadow.renderOrder = 2
  room.add(trunk, stand, shadow)

  // Cross two sprays along each bough so the needles also show in profile.
  const spray = new PlaneGeometry(1, 1, 8, 1).translate(0.5, 0, 0)
  const position = spray.attributes.position
  const colors = []
  for (let i = 0; i < position.count; i++) {
    const t = position.getX(i)
    position.setY(i, position.getY(i) * (1 - 0.85 * t ** 6) - 0.16 * Math.sin(t * Math.PI))
    colors.push(...new Color().setScalar(0.22 + t * 1.2).toArray())
  }
  spray.setAttribute('color', new Float32BufferAttribute(colors, 3))
  spray.computeVertexNormals()
  const branches: Matrix4[] = []
  function bough(angle: number, y: number, length: number, width: number) {
    const base = new Matrix4().makeRotationY(-angle).setPosition(0, y, 0)
    // Leave room for the spread of the needles at the collision boundary.
    const scale = new Matrix4().makeScale(Math.min(model.treeRadius - 0.01, length), width, 1)
    for (const tilt of [0.46, 1.84]) {
      branches.push(base.clone().multiply(new Matrix4().makeRotationX(tilt + 0.28 * Math.sin(angle * 8)))
        .multiply(scale))
    }
  }
  for (const { x, y, z } of hangers) bough(Math.atan2(z, x), y, Math.hypot(x, z) + 0.075, 0.21)
  for (let layer = 0; layer < 17; layer++) {
    const y = 0.23 + layer * 0.17
    const radius = branchRadius(y)
    const count = Math.round(6 + radius * 16)
    for (let i = 0; i < count; i++) {
      const angle = layer * 2.4 + (i + 0.25 * Math.sin(i * 52)) * Math.PI * 2 / count
      const length = radius + 0.035 + 0.115 * Math.sin(i * 15 + layer)
      bough(angle, y + 0.05 * Math.sin(i * 35), length, Math.min(0.52, length * 0.87, y * 1.12))
    }
  }
  const needles = new InstancedMesh(spray, new MeshPhongMaterial({
    map: spruceSpray(), side: DoubleSide, alphaTest: 0.38, vertexColors: true, shininess: 6, specular: 0x06090a,
  }), branches.length)
  branches.forEach((matrix, i) => needles.setMatrixAt(i, matrix))
  room.add(needles)
}
