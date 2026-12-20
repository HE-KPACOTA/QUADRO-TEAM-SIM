// One airframe key for the garage, camera, receiver, OFS canvas and FC.
// TYPE-R and VOID have equal flight specs but use different video hardware.
const pal = Object.freeze({ id:'analog', hd:false, cols:30, rows:16, hz:50 });
const hd = Object.freeze({ id:'hdzero', hd:true, cols:53, rows:20, hz:60 });

export function videoProfile(droneId, installedHd) {
  // A matched workshop camera/VTX pair can override either factory format.
  if (typeof installedHd === 'boolean') return installedHd ? hd : pal;
  switch (droneId) {
    case 'void': case 'vader': case 'pyro': case 'moth26': return hd;
    default: return pal;
  }
}
