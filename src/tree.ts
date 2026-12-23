import {
  BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute,
  InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshPhongMaterial, PlaneGeometry, Points,
  PointsMaterial, Shape, SphereGeometry, type Scene,
} from 'three'
import { treeHeight, treeRadius } from './layout'
import { glow } from './surfaces'

export function addNewYearTree(scene: Scene) {
  const trunk = new Mesh(new CylinderGeometry(0.14, 0.2, 0.55), new MeshPhongMaterial({ color: 0x654232 }))
  trunk.position.y = 0.275
  const treeStand = new Mesh(new CylinderGeometry(0.32, 0.48, 0.27, 16), new MeshPhongMaterial({ color: 0xab4839 }))
  treeStand.position.y = 0.135
  const shadow = new Mesh(new PlaneGeometry(treeRadius * 3.4, treeRadius * 3.4), new MeshBasicMaterial({
    map: glow(), color: 0x10091a, transparent: true, opacity: 0.92, depthWrite: false,
  }))
  shadow.position.y = 0.005
  shadow.rotation.x = -Math.PI / 2
  shadow.renderOrder = 2
  scene.add(trunk, treeStand, shadow)

  const lights: number[] = []
  const colors: number[] = []
  const tiers = 9
  const starRadius = 0.24
  const lowestBranch = 0.27
  const topTierHeight = 1.04
  const tierSpacing = (treeHeight - starRadius - topTierHeight - lowestBranch) / (tiers - 1)
  const ornaments = new InstancedMesh(new SphereGeometry(1, 12, 8), new MeshPhongMaterial({
    shininess: 60, specular: 0xffddb0,
  }), tiers * (tiers + 1))
  let count = 0
  for (let tier = 0; tier < tiers; tier++) {
    const fraction = tier / (tiers - 1)
    const radius = treeRadius * (1 - fraction * 0.74)
    const tierBaseY = lowestBranch + tier * tierSpacing
    const height = topTierHeight + (1 - fraction) * 0.48
    const branches = new ConeGeometry(radius, height, 64, 1, true)
    const positions = branches.attributes.position
    for (let i = 0; i < positions.count; i++) {
      if (positions.getY(i) > 0) continue
      const scale = i % 2 ? 0.91 : 1
      positions.setXYZ(i, positions.getX(i) * scale, -height / 2 + (i % 2) * 0.07, positions.getZ(i) * scale)
    }
    branches.computeVertexNormals()
    const layer = new Mesh(branches, new MeshPhongMaterial({
      color: tier % 2 ? 0x17604b : 0x145640, side: DoubleSide,
    }))
    layer.position.y = tierBaseY + height / 2
    layer.rotation.y = tier * 0.45
    scene.add(layer)

    function onBranch(angle: number, rise: number): [number, number, number] {
      const r = radius * (1 - rise / height) + 0.025
      return [Math.cos(angle) * r, tierBaseY + rise, Math.sin(angle) * r]
    }
    const bulbCount = 56 - tier * 5
    for (let i = 0; i < bulbCount; i++) {
      const angle = i / bulbCount * Math.PI * 2 + tier
      const rise = 0.14 + Math.cos(angle * 5 + tier) * 0.085
      lights.push(...onBranch(angle, rise))
      const color = [0xffc550, 0xff6438, 0xffec96, 0x52cfff, 0xffab38][i % 5]
      colors.push(...new Color(color).toArray())
    }
    const ornamentCount = 2 * (tiers - tier)
    for (let i = 0; i < ornamentCount; i++) {
      const angle = i / ornamentCount * Math.PI * 2 + tier * 2.6
      const size = 0.055 + (i % 3) * 0.012
      ornaments.setMatrixAt(count, new Matrix4().makeScale(size, size, size)
        .setPosition(...onBranch(angle, 0.39)))
      ornaments.setColorAt(count++, new Color([0xffb82b, 0xe72132, 0xffe7ab][i % 3]))
    }
  }
  const bulbs = new BufferGeometry()
  bulbs.setAttribute('position', new Float32BufferAttribute(lights, 3))
  bulbs.setAttribute('color', new Float32BufferAttribute(colors, 3))
  scene.add(ornaments, new Points(bulbs, new PointsMaterial({
    size: 0.38, map: glow(), transparent: true, depthWrite: false, vertexColors: true,
  })))

  const star = new Shape()
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5
    const r = i % 2 ? starRadius * 0.44 : starRadius
    if (!i) star.moveTo(0, r)
    else star.lineTo(Math.sin(a) * r, Math.cos(a) * r)
  }
  const topper = new Mesh(new ExtrudeGeometry(star, { depth: 0.035, bevelEnabled: false }),
    new MeshBasicMaterial({ color: 0xff7036 }))
  topper.position.y = treeHeight - starRadius
  topper.rotation.y = -Math.PI / 4
  scene.add(topper)
}
