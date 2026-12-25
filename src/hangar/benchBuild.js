// The same board key and firmware seed must survive a round trip through PRO.
// Only the USB bench may use a reference assembly. It is never published.
import { energyBuild } from './energyFlight.js';
import { init, models } from '../workshop/data.js';
import { factory } from '../workshop/net.js';
import { packFlightBuild, validateFlightBuild } from '../workshop/contract.js';

const packetFor = (build, slot) => packFlightBuild(build, 'h8-' + slot.slice(-60));

export function transfer(build, dispatch) {
  const packet = packetFor(build, dispatch.slot);
  packet.hangar = dispatch.setup;
  const spec = validateFlightBuild(build.id, packet);
  if (spec.hd !== spec.hangar.hd) throw Error('Камера и видеопередатчик несовместимы');
  return {...spec, workshop:packet};
}

function reference(build, parts) {
  const b = init(build.id);
  b.layout = {fcYaw:build.layout?.fcYaw ?? 0};
  // Only HD/PAL, pack cell count and capacity enter the firmware seed.
  // Never "fix" the player's wiring, add parts to inventory, or issue clearance.
  const hd = parts.vtx?.hd ?? parts.cam?.hd ?? models[b.id].hd;
  b.p[5] = b.p[6] = Number(hd !== models[b.id].hd);
  if (parts.bat) {
    b.p[8] = build.p[8];
    if (b.p[8] === 0 && build.real.bat) b.real.bat = structuredClone(build.real.bat);
    if (build.custom) b.custom = {...build.custom};
  }
  b.harness = factory(b);
  return b;
}

export function inspectBench(ctx, session) {
  const {s, craft:slot, A:{stats}, mode} = ctx;
  const {o, circuit} = stats;
  const status = session.status();
  if (mode !== 'mine') return {fault:'sample'};
  if (!o.fc) return {fault:'missing'};
  // A missing receiver lead can precede a short in the circuit report. Focus
  // the actual blocking joint, not the first row in the workshop's list.
  const issue = circuit.issues.find(i =>
    ['power','polarity','bridge','burnt','shared'].includes(i.code) ||
    (i.group==='stack' && ['v','g'].includes(i.id)) || i.group==='bat') ||
    (stats.full && circuit.issues[0]);
  if (issue) return {fault:'solder', reason:issue.message, contact:{group:issue.group, id:issue.id}};
  if (ctx.fcFailed || status.busy || !ctx.storage || s.workOrder) {
    return {fault:'diagnostics', reason:status.hint};
  }
  const id = s.b.id;
  try {
    let spec;
    const partial = !status.ok || !stats.full || !ctx.activeVideo;
    if (partial) {
      const workshop = packetFor(reference(s.b, o), slot);
      spec = {...validateFlightBuild(id, workshop), workshop};
    } else {
      const current = session.snapshot();
      if (current.slot !== slot || current.b.id !== id) throw Error('Сборка изменилась');
      spec = transfer(current.energy ? energyBuild(current.b, current).build : current.b, current);
    }
    const {workshop, capacityMah, cells, hd} = spec;
    return {partial, capacityMah, cells, hd, request:{op:'start', id, workshop}};
  } catch (error) {
    return {fault:'diagnostics', reason:error.message};
  }
}
