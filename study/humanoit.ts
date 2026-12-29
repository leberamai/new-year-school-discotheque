import { Mesh, MeshPhysicalMaterial, Vector3, type Material, type Object3D } from 'three'
import { hall } from '../src/layout'
import { joint } from './motion'

function prepareAppearance(root: Object3D) {
  root.traverse(part => {
    if (!(part instanceof Mesh)) return
    // Keep the source and the simplified versions in the same neutral expression.
    part.geometry.morphAttributes = {}
    part.morphTargetInfluences = undefined
    part.morphTargetDictionary = undefined
    // A standing eye's cached bounding sphere is outside the seated close-up.
    part.frustumCulled = false
    if (part.name === 'Teeth') {
      // Mouth stays closed. The teeth alone would add 167k triangles.
      part.visible = false
      return
    }
    const material: Material = part.material
    // Avoid a second full-scene pass for the lenses and the necklace.
    if (material instanceof MeshPhysicalMaterial) material.transmission = 0
    if (part.name === 'Baked_hair_cards') {
      material.depthWrite = false
      material.alphaTest = 0.01
      part.renderOrder = 3
    }
    if (material.name === 'leg' || material.name === 'sleeves') {
      material.polygonOffset = true
      material.polygonOffsetFactor = -1
      material.polygonOffsetUnits = -12
    }
    // The GLB has no cloth simulation. Stop the lower pleats at the cushion
    // after skinning, in model space. The standing hem is above this plane.
    if (material.name === 'pleats') {
      const seat = hall.chairs.seatHeight - root.position.y + 0.001
      material.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader.replace('#include <skinning_vertex>',
          `#include <skinning_vertex>\ntransformed.y = max(transformed.y, ${seat});`)
      }
    }
  })
}

// student_01_woman is in metres, facing +Z, with straight knees and arms in an A-pose.
export function studentMotion(root: Object3D) {
  // Boots extend 33 mm below the barefoot origin. Parquet is at +2 mm.
  root.position.y = 0.035
  prepareAppearance(root)
  const bone = (name: string) => root.getObjectByName('mixamorig' + name)!
  const rotate = (name: string) => joint(root, 'mixamorig' + name)
  const hips = bone('Hips')
  const rest = hips.position.clone()
  const spine = rotate('Spine1')
  const chest = rotate('Spine2')
  const head = rotate('Head')
  const sides = ['Left', 'Right'].map(side => ({
    sign: side === 'Left' ? 1 : -1,
    thigh: rotate(side + 'UpLeg'),
    knee: rotate(side + 'Leg'),
    ankle: rotate(side + 'Foot'),
    arm: rotate(side + 'Arm'),
    elbow: rotate(side + 'ForeArm'),
    hand: rotate(side + 'Hand'),
  }))

  // Both knees bend symmetrically, so one ankle gives the pelvis correction.
  const foot = bone('LeftFoot')
  const point = new Vector3()
  // Measure the correction in the hips' parent space, including scaled students.
  const anklePosition = () => hips.parent!.worldToLocal(foot.getWorldPosition(point))
  const planted = anklePosition().clone()
  return (seconds: number, sitting: boolean) => {
    const phase = seconds * Math.PI * 2
    const sway = Math.sin(phase)
    const turn = Math.sin(seconds * 1.2)
    const bend = sitting ? 1.342 : 0.19 - 0.12 * Math.cos(2 * phase)
    const shin = sitting ? 0.03 : 1.08 * bend
    spine(sitting ? 0.07 : 0.035, sitting ? 0.03 * turn : 0.16 * sway, sitting ? 0 : -0.12 * sway)
    chest(0, sitting ? 0 : 0.1 * Math.cos(phase))
    head(sitting ? -0.16 : 0.055 * Math.sin(phase * 2) - 0.05, sitting ? 0.16 * turn : -0.13 * sway)
    for (const { sign, thigh, knee, ankle, arm, elbow, hand } of sides) {
      thigh(-bend)
      knee(bend + shin)
      ankle(-shin)
      if (sitting) {
        arm(-0.18, 0, -sign * 0.53)
        elbow(0.15, -sign * 0.79)
        hand(-0.18)
      } else {
        const reach = sign * Math.sin(phase - 0.5)
        arm(-0.32 - 0.25 * reach, -sign * 0.18, sign * (0.34 * reach - 0.17))
        elbow(-0.6 - 0.45 * reach, -sign * 0.6)
        hand(0.13)
      }
    }
    hips.position.copy(rest)
    const current = anklePosition()
    hips.position.y += planted.y - current.y
    if (!sitting) hips.position.z += planted.z - current.z
  }
}
