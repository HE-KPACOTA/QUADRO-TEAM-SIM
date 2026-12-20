#!/usr/bin/env node
// From the installed game root: node docs/quadro-fleet/export-models.mjs [output-directory]
import { strict as assert } from 'node:assert';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Box3, Vector3 } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

if (process.argv.length > 3 || process.argv[2]?.startsWith('-')) {
  throw new Error('Использование — node docs/quadro-fleet/export-models.mjs [папка]');
}
const folder = resolve(process.argv[2] || 'docs/quadro-fleet/models');
const { DroneModel } = await import(pathToFileURL(resolve('src/drone/DroneModel.js')));
const ids = ['void', 'solovey', 'type-r', 'moth26', 'pyro', 'vader'];

// For binary output without textures Three only needs this subset of FileReader.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

async function build(id) {
  const model = new DroneModel({propDisc:null}, id);
  assert.equal(model.id, id);
  assert.equal(model.blades.length, 4);
  for (const [i, rotor] of model.blades.entries()) {
    rotor.name = 'Rotor-' + (i + 1);
    rotor.visible = true;
  }
  for (const disc of model.props) disc.visible = false;
  // Runtime flags, including any random rotor phase, do not belong in the static asset.
  model.group.traverse(node => { node.userData = {}; });
  model.group.updateMatrixWorld(true);
  const binary = await new GLTFExporter().parseAsync(model.group, {
    binary:true, onlyVisible:true, trs:true,
  });
  // Validate the actual serialized scene, including its world scale and named rotors.
  const { scene } = await new GLTFLoader().parseAsync(binary, '');
  const size = new Box3().setFromObject(scene, true).getSize(new Vector3()).toArray();
  assert(size.every(d => d > .005 && d < 1), id + ' — проверьте масштаб модели в метрах');
  for (const rotor of model.blades) {
    const node = scene.getObjectByName(rotor.name);
    assert(node && !new Box3().setFromObject(node).isEmpty(), id + ' — ' + rotor.name);
  }
  let triangles = 0;
  scene.traverse(node => {
    if (!node.isMesh) return;
    const geo = node.geometry;
    triangles += (geo.index ?? geo.getAttribute('position')).count / 3;
  });
  assert(Number.isInteger(triangles) && triangles > 0, id + ' — нет геометрии');
  console.log(id, size.map(n => Math.round(n * 1000)).join(' × '), 'мм ·', triangles, '△');
  return Buffer.from(binary);
}

// Build and compare every model before writing. Identical exports are safe to rerun.
const fresh = [];
for (const id of ids) {
  const path = join(folder, id + '.glb');
  const bytes = await build(id);
  try {
    const old = await readFile(path);
    if (!old.equals(bytes)) throw new Error('Файл уже существует. Выберите другую папку — ' + path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    fresh.push({path, bytes});
  }
}
await mkdir(folder, {recursive:true});
for (const {path, bytes} of fresh) await writeFile(path, bytes, {flag:'wx'});
console.log('Проверено моделей —', ids.length, '· Создано файлов —', fresh.length);
