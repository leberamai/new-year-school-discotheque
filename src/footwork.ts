import { Quaternion, Vector3, type Object3D } from 'three'

// Solve in the skeleton's own metres, before the model's scale and hall rotation.
// Each joint has different local axes, so remove its parent's turn from the
// desired absolute rotation before applying it to the rest pose.
function segment(bone: Object3D, parentRest: Quaternion) {
  const rest = parentRest.clone().multiply(bone.quaternion)
  const inverse = parentRest.clone().invert()
  const turn = new Quaternion()
  function apply(parentTurn: Quaternion) {
    bone.quaternion.copy(parentTurn).invert().premultiply(inverse).multiply(turn).multiply(rest)
  }
  return { rest, turn, apply }
}

export function dancingLeg(hips: Object3D, side: string, sign: number) {
  const joint = (name: string) => hips.getObjectByName('mixamorig' + side + name)!
  const thigh = segment(joint('UpLeg'), hips.quaternion)
  const shin = segment(joint('Leg'), thigh.rest)
  const foot = segment(joint('Foot'), shin.rest)
  const position = (name: string) => hips.parent!.worldToLocal(joint(name).getWorldPosition(new Vector3()))
  const ankle = position('Foot')
  const knee = position('Leg')
  const socket = position('UpLeg')
  const upper = knee.clone().sub(socket)
  const lower = ankle.clone().sub(knee)
  const a = upper.length(), b = lower.length()
  upper.normalize()
  lower.normalize()
  socket.sub(hips.position)
  const start = new Vector3()
  const target = new Vector3()
  const axis = new Vector3()
  const pole = new Vector3()
  const bend = new Vector3()
  const direction = new Vector3()

  // Set both feet first. The longer reach limits how high the pelvis can rise.
  function plant(pelvis: Quaternion, out: number, forward: number, lift: number, heel: number) {
    start.copy(socket).applyQuaternion(pelvis).add(hips.position)
    foot.turn.setFromAxisAngle(right, heel)
    // Pivot the unloaded heel around the front of the shoe.
    target.set(0, ankle.y, -0.18).applyQuaternion(foot.turn)
    target.x += ankle.x + sign * out
    target.y += lift
    target.z += ankle.z + forward + 0.18
    const horizontal = (target.x - start.x) ** 2 + (target.z - start.z) ** 2
    return target.y + Math.sqrt(Math.max(0, (a + b - 0.003) ** 2 - horizontal)) - start.y
  }

  function solve(pelvis: Quaternion, drop: number) {
    start.y -= drop
    axis.subVectors(target, start)
    const distance = axis.length()
    axis.divideScalar(distance)
    // The knee bends towards the toes, slightly outwards, in the plane of the leg.
    const along = (a * a - b * b + distance * distance) / (2 * distance)
    pole.set(sign * 0.19, 0, 1).applyQuaternion(pelvis)
    pole.addScaledVector(axis, -pole.dot(axis)).normalize()
    bend.copy(axis).multiplyScalar(along).addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)))
    thigh.turn.setFromUnitVectors(upper, direction.copy(bend).normalize())
    shin.turn.setFromUnitVectors(lower, direction.subVectors(target, start).sub(bend).normalize())
    thigh.apply(pelvis)
    shin.apply(thigh.turn)
    foot.apply(shin.turn)
  }

  return { plant, solve }
}

const right = new Vector3(1, 0, 0)
