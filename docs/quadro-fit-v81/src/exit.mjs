/*
 * The parent keeps only the elapsed in-game time. The v8 lab remains the
 * sole writer of the print stock, receipts, paused flag and print progress.
 */
function runPrintClock81() {
  const key='quadro.h8.print.transfer.81';
  let packet;
  try {packet=JSON.parse(sessionStorage.getItem(key))} catch {return}
  if(!packet?.stamp || !Number.isFinite(packet.seconds))return;
  const start=performance.now(), initial=packet.seconds;
  let timer=0;
  function tick() {
    try {
      const current=JSON.parse(sessionStorage.getItem(key));
      if(current?.stamp===packet.stamp) {
        packet.seconds=initial+(performance.now()-start)/1000;
        sessionStorage.setItem(key,JSON.stringify(packet));
        return;
      }
    } catch {}
    stop();
  }
  function stop() {
    clearInterval(timer);
    window.removeEventListener('pagehide',flush);
    if(stopPrintClock81===flush)stopPrintClock81=null;
  }
  function flush() {tick();stop()}
  stopPrintClock81?.();
  timer=setInterval(tick,1000);
  stopPrintClock81=flush;
  window.addEventListener('pagehide',flush);
}
function once(text,marker,insert) {
  const pos=text.indexOf(marker);
  if(pos<0 || pos!==text.lastIndexOf(marker))throw new Error('V8: выход из 3D-печати, проверьте узел '+marker.slice(0,55));
  return text.slice(0,pos)+insert+text.slice(pos+marker.length);
}

export function patchExit(html,host) {
  const lab=(old,value)=>{html=once(html,old,value)};
  const shell=(old,value)=>{host=once(host,old,value)};
  const board='VB("hangar",r3(eQ),"returnBoard")';
  lab(board,board+'+VB("fitExit","✕ Закрыть лабораторию","fitClose")');
  const origin="  camera() { navigate('optics'); },";
  lab(origin,origin+"\n  printOrigin(){return placeTool||Object.keys(routeTabs).find(k=>routeTabs[k]===tab)||'overview'},");
  const enter='window.leaveFrames(),document.getElementById("reliability").hidden=!0;let A=String(Q!=="demo"';
  lab(enter,'fitExit.enter(),'+enter);
  lab('A.paused=!0:delete PB.orders[B];qs=!0,window.dispatchEvent(new CustomEvent("quadro-print-stock"',
      'A.paused=!fitExit.resume(B,A):delete PB.orders[B];qs=!0,fitExit.ready(),window.dispatchEvent(new CustomEvent("quadro-print-stock"');
  lab('window.addEventListener("pagehide",g1);window.printReady=Hu()',
      'window.addEventListener("pagehide",fitExit.checkpoint);window.printReady=Hu()');
  // Never busy-loop or change the busy rules for any other editor.
  const busy='if(session.status().busy){tell(';
  shell(busy,'if(frame.contentWindow.quadroPrintExit?.(()=>session.leave(done)))return;\n    '+busy);
  shell('shell.oncancel=e=>{e.preventDefault();exit();};',
        'shell.oncancel=e=>{e.preventDefault();if(!frame.contentWindow?.quadroPrintEscape?.())exit();};');
  shell('if(native){nativeReturn(result);return;}',
        'frame.contentWindow?.quadroPrintHandoff?.();\n    if(native){nativeReturn(result);return;}');
  shell('shell.close();shell.remove();','shell.close();shell.remove();runPrintClock81();');
  shell('sessionStorage.removeItem(ticket);','sessionStorage.removeItem(ticket);runPrintClock81();');
  shell("const native=typeof nativeReturn==='function';",
        "const native=typeof nativeReturn==='function';\n  stopPrintClock81?.();");
  host+='\nlet stopPrintClock81=null;\n'+runPrintClock81.toString()+'\n';
  return {html,host};
}
