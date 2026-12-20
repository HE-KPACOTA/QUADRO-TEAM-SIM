import { droneSpec } from './specs.js';

// Keep the garage and the simulation on the same class and battery data.
export const defaultId = 'type-r';
export const fleet = [
  { id:'type-r', name:'TYPE-R', product:212, badge:'ELRS', style:['Гоночный','Гоначны','Racing'] },
  { id:'void', name:'VOID', product:425, style:['Гоночный','Гоначны','Racing'] },
  { id:'pyro', name:'PYRO', product:426, style:['Спек-класс','Спек-клас','Spec racing'] },
  { id:'moth26', name:'MOTH26', product:440, style:['Микродрон','Мікрадрон','Micro quad'] },
  { id:'solovey', name:'Соловей', product:305, badge:'FPV', style:['Учебный','Навучальны','Trainer'] },
  { id:'vader', name:'VADER', product:428, style:['Гоночный','Гоначны','Racing'] },
].map(item => ({ ...item, mm:droneSpec(item.id).mm }));
export const findDrone = id => fleet.find(d=>d.id===id) ?? fleet[0];
export const slot = 'quadro.fleet.v1';
export function savedDrone() {
  try { return findDrone(localStorage.getItem(slot)); } catch { return findDrone(defaultId); }
}
export function keepDrone(id) {
  try { localStorage.setItem(slot,findDrone(id).id); } catch { /* Session still works. */ }
}
