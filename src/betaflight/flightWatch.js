// A slow graphics frame can block the main thread while advancing FC samples
// are already in the WebSocket queue. Yield once without consuming controls.
// A repeated FC time, OSD packet or a busy socket cannot renew the deadline.
export function checkFlightClock(link,now,onStall,schedule=setTimeout){
  if (link.paused || link.advancedAt==null || now-link.advancedAt<=5000) return true;
  if (link.clockCheck!=null) return false;
  const gen=link.gen, last=link.advancedAt;
  link.clockCheck=schedule(()=>{
    link.clockCheck=null;
    if (link.ready && !link.paused && link.gen===gen && link.advancedAt===last) onStall();
  },200);
  return false;
}
