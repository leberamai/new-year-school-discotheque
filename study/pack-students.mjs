// Optional offline step. The game only reads the resulting files in src/students.
import { readdirSync } from 'node:fs'
import { NodeIO, Logger } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions'
import { dedup, prune, simplifyPrimitive } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier as simplifier } from 'meshoptimizer'

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, simplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder,
})
const approved = 'private/characters/approved/'
for (const file of readdirSync(approved).filter(name => /^student_\d\d_(wo)?man\.glb$/.test(name))) {
  const doc = await io.read(approved + file)
  doc.setLogger(new Logger(Logger.Verbosity.WARN))
  const root = doc.getRoot()
  for (const material of root.listMaterials()) {
    material.setNormalTexture(null).setMetallicRoughnessTexture(null)
  }
  // The hall uses Phong lighting. Keep the colour maps and spend more of
  // the geometry budget on faces, which the Player sees at eye level.
  let triangles = 0
  for (const mesh of root.listMeshes()) {
    for (const part of mesh.listPrimitives()) {
      part.setAttribute('TANGENT', null)
      const name = part.getMaterial().getName()
      const face = name === 'Character surface'
      if (part.getIndices().getCount() > 1500) {
        simplifyPrimitive(part, { simplifier, ratio: face ? 0.22 : 0.12, error: face ? 0.0015 : 0.012 })
      }
      triangles += part.getIndices().getCount() / 3
    }
  }
  await doc.transform(prune({ keepLeaves: true }), dedup())
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER })
  await io.write('src/students/' + file, doc)
  console.log(file, triangles, root.listTextures().length)
}
