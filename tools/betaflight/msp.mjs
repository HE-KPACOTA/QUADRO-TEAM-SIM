import { createConnection } from 'node:net';
import { once } from 'node:events';
import { WebSocketServer } from 'ws';

// The browser-based Betaflight App speaks binary WebSocket, SITL speaks TCP.
// Only open this endpoint when the pilot explicitly requests configuration.
export async function openConfigurator(port) {
  const hub = new WebSocketServer({
    host:'127.0.0.1', port:0, perMessageDeflate:false, maxPayload:65536,
    verifyClient:({origin,req}) => origin === 'https://app.betaflight.com' &&
      req.headers.host === '127.0.0.1:' + req.socket.localPort && hub.clients.size === 0,
  });
  hub.on('connection', ws => {
    const tcp = createConnection({host:'127.0.0.1',port});
    tcp.setNoDelay();
    ws.on('message', (data, binary) => {
      if (!binary || tcp.writableLength > 262144) return ws.terminate();
      tcp.write(data);
    });
    tcp.on('data', data => {
      if (ws.bufferedAmount > 262144) return ws.terminate();
      if (ws.readyState === 1) ws.send(data);
    });
    tcp.on('error', () => ws.terminate());
    tcp.on('close', () => ws.close());
    ws.on('error', () => tcp.destroy());
    ws.on('close', () => tcp.destroy());
  });
  await once(hub, 'listening');
  return {
    url:'ws://127.0.0.1:' + hub.address().port,
    close() {
      for (const client of hub.clients) client.terminate();
      hub.close();
    },
  };
}
