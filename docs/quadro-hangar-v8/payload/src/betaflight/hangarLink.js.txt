// The native link already includes geometry, frame attitude and power.
// A clean training channel changes the receive path only. Hardware faults
// are retained, and this code never edits native RC samples or MSP data.
const clamp = x => Math.max(0, Math.min(1, x));

export function hangarVideo(state, setup, status) {
  const raw = state.video;
  if (!setup?.enabled) return {video:raw};
  const faults = status?.issues ?? setup.issues ?? [];
  const has = (...ids) => faults.some(x => ids.includes(x.id));
  const disconnected = status?.powerOff || has('D39','D40','D41','D46','X12',
    'V16','V18','V22','V23','V25') || setup.vtx === 0;
  // A camera lead can break before the OSD layer. The VTX and FC may
  // still be powered. A VTX outage on the other hand removes both layers.
  const flags = {
    cameraOff:!!disconnected || has('V01','V07','V09','V10') ||
      (has('V08') && Math.floor(state.timeS * 12) % 4 === 1),
    osdOff:!!disconnected || has('F20', setup.hd ? 'V14' : 'V15'),
    clean:setup.lossV === false,
  };
  if (disconnected || !raw?.present) {
    return {...flags, video:{...raw, present:false}, cameraOff:true, osdOff:true};
  }
  let video = raw;
  if (flags.clean) {
    video = {...raw, snrDb:32, sync:1, chroma:1, noise:0, sparkles:0, fieldValid:true};
  }
  // Apply only losses that OFS does not already simulate. The 0.1 mW PIT
  // step cannot be represented by its positive-integer SmartAudio table.
  let penalty = (has('V19') ? 26 : 0) + (has('V20') ? 9 : 0) + (has('V24') ? 4 : 0);
  const basePower = state.vtx?.powerMw || 25;
  if (!flags.clean && !state.vtx?.pitMode && (setup.vtx === .1 || has('V21'))) {
    penalty += 10 * Math.log10(basePower / .1);
  } else if (!flags.clean && has('V17') && basePower > 25) {
    penalty += 10 * Math.log10(basePower / 25);
  }
  if (has('V11','V12')) penalty += 8;
  if (penalty > 0) {
    const snrDb = video.snrDb - penalty;
    const noise = Math.max(video.noise ?? 0, clamp((20 - snrDb) / 20));
    video = {...video, snrDb, noise, chroma:Math.min(video.chroma ?? 1, clamp((snrDb - 2) / 12)),
      sync:Math.max(video.sync ?? 1, snrDb < 1 ? 3 : snrDb < 7 ? 2 : 1)};
  }
  return {...flags, video};
}

export function lensRect(width, height, shape) {
  const aspect = shape === 0 ? 4 / 3 : 16 / 9;
  const w = Math.min(width, height * aspect), h = Math.min(height, width / aspect);
  return {x:(width - w) / 2, y:(height - h) / 2, w, h};
}

export function hangarBootMatches(config, value) {
  if (!config?.enabled) return true;
  return value.profile?.hangarVersion === 1 && value.profile.hangarSeed === config.seed &&
    Array.isArray(value.state?.hangar?.issues) && value.state.hangar.rotors?.length === 4;
}

