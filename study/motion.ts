import { AnimationMixer, Euler, Quaternion, type Object3D } from 'three'
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { hall } from '../src/layout'

// Both FBX conversions have a 100x armature scale. Keep the same proportions
// as the source pair (1.72 and 1.79 m standing, including hair).
const scale = 0.37
const metresPerBoneUnit = 100 * scale

export function seated({ scene, animations }: GLTF) {
  scene.scale.setScalar(scale)
  const mixer = new AnimationMixer(scene)
  mixer.clipAction(animations.find(clip => clip.name.endsWith('_Sitting'))!).play()
  mixer.setTime(1)

  // The original shorts touch a 39.7 cm seat. Lift the seated pose and
  // lengthen the shins to the floor, leaving the separate feet in place.
  const lift = hall.chairs.seatHeight - 0.397
  const body = scene.getObjectByName('Body')!
  const height = body.position.y + lift / metresPerBoneUnit
  const shins = ['LowerLegL', 'LowerLegR'].map(name => scene.getObjectByName(name)!)
  const left = scene.getObjectByName('LowerArmL')!
  const right = scene.getObjectByName('LowerArmR')!
  return (seconds: number) => {
    // Play the settled part back and forth without standing up at the loop.
    mixer.setTime(4.5 - 3.5 * Math.cos(seconds * Math.PI / 10))
    body.position.y = height
    for (const shin of shins) shin.scale.y = 1 + lift / 0.495
    // Bend the elbows so the hands clear the cushion.
    left.rotation.z = -0.9
    right.rotation.z = 0.9
  }
}

// The exported bones have different local axes on each side. Apply offsets
// in the model's rest frame, before turning the character towards the hall.
export function joint(root: Object3D, name: string) {
  const bone = root.getObjectByName(name)!
  const parent = bone.parent!.getWorldQuaternion(new Quaternion())
  const inverse = parent.clone().invert()
  const rest = bone.quaternion.clone()
  const angles = new Euler()
  return (x: number, y = 0, z = 0) => {
    bone.quaternion.setFromEuler(angles.set(x, y, z)).premultiply(inverse).multiply(parent).multiply(rest)
  }
}

export function dance({ scene }: GLTF) {
  scene.scale.setScalar(scale)
  scene.position.y = 0.012
  const body = scene.getObjectByName('Body')!
  const rest = body.position.clone()
  const hips = joint(scene, 'Hips')
  const torso = joint(scene, 'Torso')
  const head = joint(scene, 'Head')
  const sides = ['L', 'R'].map(side => ({
    sign: side === 'L' ? 1 : -1,
    arm: joint(scene, 'UpperArm' + side),
    elbow: joint(scene, 'LowerArm' + side),
    thigh: joint(scene, 'UpperLeg' + side),
    knee: joint(scene, 'LowerLeg' + side),
  }))
  return (seconds: number) => {
    const phase = seconds * Math.PI * 2
    const sway = Math.sin(phase)
    const bend = 0.13 - 0.11 * Math.cos(2 * phase)
    // Counter-rotate the shins and lower the pelvis as both knees bend.
    body.position.y = rest.y - (0.12 * bend + 0.25 * bend ** 2) / metresPerBoneUnit
    hips(0.07, 0.2 * sway, -0.12 * sway)
    torso(-0.08, 0.2 * Math.cos(phase), 0.06 * sway)
    head(0.08 * Math.sin(2 * phase), -0.15 * sway, 0.09 * sway)
    for (const { sign, arm, elbow, thigh, knee } of sides) {
      thigh(-bend)
      knee(1.65 * bend)
      const reach = sign * Math.sin(phase - 0.5)
      arm(-0.35 - 0.32 * reach, -sign * 0.35, sign * (0.65 + 0.42 * reach))
      elbow(-1.15 - 0.38 * reach, 0, -sign * 0.26)
    }
  }
}
