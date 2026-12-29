import { Group, Mesh, MeshPhongMaterial, MeshBasicMaterial, PlaneGeometry, SkinnedMesh, Sphere, Vector3, type Object3D } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { students, type Student } from './students'
import { glow } from './surfaces'
import { studentLife } from './student-life'
import type { Seat } from './layout'
import { studentDance } from './dance'
import type { DanceRhythm } from './rhythm'

function prepare(root: Object3D) {
  // The exports include the barefoot origin and an optional scaled parent.
  const scale = root.getObjectByName('Student')?.scale.y ?? 1
  let sole = 0
  root.traverse(part => {
    if (!(part instanceof Mesh)) return
    sole = Math.min(sole, part.geometry.boundingBox.min.y)
    // A single conservative bound covers the whole pose, including bent limbs.
    if (part instanceof SkinnedMesh) part.boundingSphere = new Sphere(new Vector3(0, 0.88, 0), 1.12)
    const { color, map, side, name, transparent, opacity, alphaTest, vertexColors } = part.material
    const material = new MeshPhongMaterial({
      color, map, side, name, transparent, opacity, alphaTest, vertexColors, specular: 0x12121c,
    })
    part.material = material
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
    // Cool window light and a softer warm fill from the opposite wall.
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        vec3 surface = normal * mat3(viewMatrix);
        float windowLight = max(0.0, dot(surface, vec3(-0.86, 0.48, 0.16)));
        float warmLight = max(0.0, dot(surface, vec3(0.78, 0.54, -0.32)));
        outgoingLight += diffuseColor.rgb * (0.037 + windowLight * vec3(0.09, 0.14, 0.26)
                                                 + warmLight * vec3(0.15, 0.085, 0.06));
        #include <opaque_fragment>
      `)
    }
  })
  root.position.y = 0.002 - sole * scale
}

export async function addStudents(scene: Object3D, onLoaded: () => void) {
  const group = new Group()
  scene.add(group)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const animations: Array<(seconds: number, rhythm: DanceRhythm) => void> = []
  const shadow = new Mesh(new PlaneGeometry(1.25, 0.85).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map: glow(), color: 0x080411, transparent: true, opacity: 0.78, depthWrite: false }))
  shadow.renderOrder = 2
  async function place(student: Student, i: number) {
    const { id } = student
    const url = new URL(`./students/student_${id}.glb`, import.meta.url)
    const { scene: root } = await loader.loadAsync(url.href)
    prepare(root)
    const animate = studentDance(root, i)
    const contact = shadow.clone()
    function update(seconds: number, rhythm: DanceRhythm) {
      const { x, z, yaw } = student
      root.position.x = x
      root.position.z = z
      root.rotation.y = yaw
      contact.position.set(x, 0.005, z)
      contact.rotation.y = yaw
      animate(seconds + i * 0.37, rhythm, student)
    }
    update(0, { beats: 0, energy: 0, accent: 0, pace: 0 })
    animations.push(update)
    group.add(contact, root)
    onLoaded()
    return student
  }

  const all = await Promise.all(students.map((student, i) => place({ ...student }, i)))
  const advance = studentLife(all)
  // Walking and chair selection share this list, including while it is empty.
  const present = all.slice()
  function setEnabled(enabled: boolean) {
    if (enabled === !!group.parent) return
    if (enabled) {
      present.push(...all)
      scene.add(group)
    } else {
      present.length = 0
      group.removeFromParent()
    }
  }

  function updateStudents(seconds: number, rhythm: DanceRhythm, dt: number, player: { x: number, z: number }, seat?: Seat) {
    if (!group.parent) return
    advance(dt, player, seat)
    for (const animate of animations) animate(seconds, rhythm)
  }
  return { present, setEnabled, updateStudents }
}
