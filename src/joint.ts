import { Euler, Quaternion, type Object3D } from 'three'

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
