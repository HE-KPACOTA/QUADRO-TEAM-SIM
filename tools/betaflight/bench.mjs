import { BenchController, BenchError } from './bench-controller.mjs';
import { openConfigurator } from './msp.mjs';
import { workshopLoad } from './workshop-load.mjs';

// One same-origin control socket owns both the bench and its short-lived
// settings endpoint. No renderer-supplied path, port or native RPC is used.
export async function serveBench(ws, paths, setUrl) {
  let bench, bridge, timer, tick, pending;
  let phase = 'idle', dirty = false, paired = false, finish;
  const done = new Promise(resolve => { finish = resolve; });
  const began = Date.now();
  let active = began, seen = began;

  function send(type, fields) {
    if (ws.readyState === 1) ws.send(JSON.stringify({type,...fields}));
  }
  function detach() {
    clearTimeout(timer);
    setUrl(null);
    bridge?.close();
    bridge = null;
  }
  function stop(error) {
    if (phase === 'closing') return;
    if (error) {
      const message = error instanceof BenchError ? error.message :
        'Не удалось прочитать Betaflight SITL. Проверьте комплект игры и повторите подключение.';
      if (!(error instanceof BenchError)) console.error('[SITL bench]',error.message);
      send('error',{message,unsaved:!!error.unsaved});
    }
    phase = 'closing';
    detach();
    bench?.cancel();
    finish();
  }
  function event(type) {
    if (phase !== 'ready') return;
    active = Date.now();
    if (type === 'connected') paired = true;
    if (type === 'dirty') {
      if (dirty) return;
      dirty = true;
    }
    send(type, type === 'blocked' ? {
      message:'Стенд поддерживает PID, Rates, фильтры и OSD. Команда заблокирована.',
    } : undefined);
  }
  // Forward UART bytes only while advancing the disarmed lockstep clock.
  // Never run an unbounded interval of concurrent gRPC requests.
  function pump() {
    if (phase !== 'ready') return;
    tick = bench.advance(.02).then(() => {
      if (phase === 'ready') timer = setTimeout(pump,bridge.active ? 8 : 150);
    }).catch(stop);
  }
  async function start(packet) {
    phase = 'loading';
    let selected;
    try {
      selected = workshopLoad({drone:packet.id,
        ...(Object.hasOwn(packet,'workshop') ? {workshop:packet.workshop} : {})});
    } catch {
      throw new BenchError('Проверьте плату, питание и совместимость комплектующих в ангаре.');
    }
    bench = new BenchController(paths,selected);
    const info = await bench.start();
    if (phase === 'closing') return;
    bridge = await openConfigurator(bench.port, bench.video, event, stop);
    if (phase === 'closing') return detach();
    phase = 'ready';
    setUrl(bridge.url);
    send('ready',{url:bridge.url,...info});
    pump();
  }
  async function check(restore, transfer=false) {
    phase = 'checking';
    detach();
    await tick;
    if (phase === 'closing') return;
    const info = restore ? await bench.restore() : transfer ? await bench.transfer() : await bench.verify();
    await bench.shutdown();
    if (phase === 'closing') return;
    phase = restore ? 'restored' : 'verified';
    active = Date.now();
    send(phase,info);
  }
  ws.on('error', () => stop());
  ws.on('close', () => stop());
  ws.on('pong', () => { seen = Date.now(); });
  ws.on('message', (raw,binary) => {
    if (phase === 'closing') return;
    try {
      if (binary || raw.length > (phase === 'idle' ? 131072 : 128)) throw Error();
      const p = JSON.parse(raw.toString());
      seen = active = Date.now();
      if (p.op === 'close') return stop();
      if (phase === 'idle' && p.op === 'start') pending = start(p).catch(stop);
      else if (phase === 'ready' && !dirty && !paired && !bridge.active && p.op === 'transfer') pending = check(false,true).catch(stop);
      else if (phase === 'ready' && !bridge.active && paired && p.op === 'verify') pending = check(false).catch(stop);
      else if ((phase === 'ready' || phase === 'verified') && p.op === 'restore') pending = check(true).catch(stop);
      else throw Error();
    } catch { stop(new BenchError('Неожиданный запрос к стенду. Подключитесь заново.')); }
  });
  const heartbeat = setInterval(() => {
    const now = Date.now();
    if (ws.readyState !== 1) return stop();
    if (now-seen > 90000 || now-began > 45*60000 ||
        now-active > (phase === 'idle' ? 30000 : 10*60000)) {
      return stop(new BenchError('Срок работы стенда истёк. Откройте подключение заново.'));
    }
    if (now-seen > 10000) ws.ping();
  },5000);
  await done;
  clearInterval(heartbeat);
  await Promise.all([pending,tick]);
  try { await bench?.close(); }
  finally {
    send('closed');
    ws.close();
  }
}
