import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { parts } from './parts.js'
import url01 from './glb/01-open-gate.glb?url'
import url02 from './glb/02-open-double.glb?url'
import url03 from './glb/03-open-ladder.glb?url'
import url04 from './glb/04-open-tower.glb?url'
import url05 from './glb/05-open-flag-right.glb?url'
import url06 from './glb/06-open-flag-left.glb?url'
import url07 from './glb/07-open-timing.glb?url'
import url08 from './glb/08-champ-gate.glb?url'
import url09 from './glb/09-champ-tower.glb?url'
import url10 from './glb/10-champ-double.glb?url'
import url11 from './glb/11-champ-ladder.glb?url'
import url12 from './glb/12-champ-topless.glb?url'
import url13 from './glb/13-champ-dive.glb?url'
import url14 from './glb/14-champ-launch.glb?url'
import url15 from './glb/15-champ-split-s.glb?url'
import url16 from './glb/16-champ-offset90.glb?url'
import url17 from './glb/17-champ-timing.glb?url'
import url18 from './glb/18-hurdle-flags.glb?url'
import url19 from './glb/19-super-hurdle-flags.glb?url'
import url20 from './glb/20-h-hurdle-right.glb?url'
import url21 from './glb/21-h-hurdle-left.glb?url'
import url22 from './glb/22-hurdle.glb?url'
import url23 from './glb/23-super-hurdle.glb?url'
import url24 from './glb/24-feather-flag.glb?url'
import url25 from './glb/25-square-flag.glb?url'
import url26 from './glb/26-gq-flag.glb?url'
import url27 from './glb/27-flag-extension.glb?url'
import url28 from './glb/28-whoop-class.glb?url'
import url29 from './glb/29-whoop-gate.glb?url'
import url30 from './glb/30-whoop-timing.glb?url'
import url31 from './glb/31-micro-wide.glb?url'
import url32 from './glb/32-micro-tall.glb?url'
import url33 from './glb/33-micro-timing.glb?url'
import url34 from './glb/34-mega-gate.glb?url'
import url35 from './glb/35-mega-timing.glb?url'
import url36 from './glb/36-mega-utt9.glb?url'
import url37 from './glb/37-utt-19.glb?url'
import url38 from './glb/38-utt-19-timing.glb?url'
import url39 from './glb/39-gq-flag-right.glb?url'
import url40 from './glb/40-gq-flag-left.glb?url'
import url41 from './glb/41-gq-combo-right.glb?url'
import url42 from './glb/42-gq-combo-left.glb?url'

const urls = new Map([
  ['01-open-gate', url01],
  ['02-open-double', url02],
  ['03-open-ladder', url03],
  ['04-open-tower', url04],
  ['05-open-flag-right', url05],
  ['06-open-flag-left', url06],
  ['07-open-timing', url07],
  ['08-champ-gate', url08],
  ['09-champ-tower', url09],
  ['10-champ-double', url10],
  ['11-champ-ladder', url11],
  ['12-champ-topless', url12],
  ['13-champ-dive', url13],
  ['14-champ-launch', url14],
  ['15-champ-split-s', url15],
  ['16-champ-offset90', url16],
  ['17-champ-timing', url17],
  ['18-hurdle-flags', url18],
  ['19-super-hurdle-flags', url19],
  ['20-h-hurdle-right', url20],
  ['21-h-hurdle-left', url21],
  ['22-hurdle', url22],
  ['23-super-hurdle', url23],
  ['24-feather-flag', url24],
  ['25-square-flag', url25],
  ['26-gq-flag', url26],
  ['27-flag-extension', url27],
  ['28-whoop-class', url28],
  ['29-whoop-gate', url29],
  ['30-whoop-timing', url30],
  ['31-micro-wide', url31],
  ['32-micro-tall', url32],
  ['33-micro-timing', url33],
  ['34-mega-gate', url34],
  ['35-mega-timing', url35],
  ['36-mega-utt9', url36],
  ['37-utt-19', url37],
  ['38-utt-19-timing', url38],
  ['39-gq-flag-right', url39],
  ['40-gq-flag-left', url40],
  ['41-gq-combo-right', url41],
  ['42-gq-combo-left', url42],
])

// For this specific kit, equal material names imply identical PBR parameters
// and identical embedded PNGs. Reuse 48 decoded textures across all 42 models.
const materials = new Map()
const models = new Map()
let loading

function intern(mat) {
  const cached = materials.get(mat.name)
  if (cached) {
    if (cached.map?.image !== mat.map?.image) {
      mat.map?.image?.close?.()
      mat.map?.dispose()
    }
    return cached
  }
  if (mat.map) {
    mat.map.anisotropy = 4
    mat.map.generateMipmaps = true
    mat.map.minFilter = T.LinearMipmapLinearFilter
  }
  materials.set(mat.name, mat)
  return mat
}

async function loadPart(part, loader) {
  const url = urls.get(part.type)
  if (!url) throw new Error('Missing GLB for ' + part.type)
  const { scene } = await loader.loadAsync(url)
  scene.updateMatrixWorld(true)

  // Keep the author's origin, including the offset of asymmetrical gates.
  // Sort indexed primitives by material so each material needs one draw.
  const buckets = new Map()
  scene.traverse(node => {
    if (!node.isMesh) return
    const mat = intern(node.material)
    if (!buckets.has(mat)) buckets.set(mat, [])
    buckets.get(mat).push(node.geometry.clone().applyMatrix4(node.matrixWorld))
  })
  const geometry = mergeGeometries([...buckets.values()].flat())
  if (!geometry) throw new Error('Cannot merge GLB ' + part.type)
  let start = 0, index = 0
  for (const pieces of buckets.values()) {
    const count = pieces.reduce((n, piece) => n + piece.index.count, 0)
    geometry.addGroup(start, count, index++)
    start += count
  }
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  const size = geometry.boundingBox.getSize(new T.Vector3())
  if (size.distanceTo(new T.Vector3(part.w, part.h, part.d)) > 0.0002) {
    throw new Error('GLB dimensions differ from catalog for ' + part.type)
  }
  models.set(part.type, { geometry, materials: [...buckets.keys()], name: part.title })
}

// Load once, with bounded parallelism to limit peak memory on mobile GPUs.
export async function prepareModels(onProgress = () => {}) {
  if (loading) return loading
  const loader = new GLTFLoader()
  let cursor = 0, done = 0, failure
  async function worker() {
    while (!failure && cursor < parts.length) {
      const part = parts[cursor++]
      try {
        if (!models.has(part.type)) await loadPart(part, loader)
        onProgress(++done, parts.length)
      } catch (error) {
        failure = new Error(part.type + ': ' + error.message, { cause: error })
      }
    }
  }
  loading = Promise.all([worker(), worker(), worker()]).then(() => {
    if (failure) {
      loading = undefined
      throw failure
    }
  })
  return loading
}

// Instances own transforms. Their geometry and materials belong to the cache.
// Clone materials before changing opacity or tint for placement previews.
export function raceModel(type) {
  const cached = models.get(type)
  if (!cached) return null
  const group = new T.Group()
  group.name = cached.name
  const mesh = new T.Mesh(cached.geometry, cached.materials)
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
  return group
}
