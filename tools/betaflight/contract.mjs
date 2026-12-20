export function modelId(id) {
  if (!['void','type-r','solovey','moth26','pyro','vader'].includes(id)) throw new Error('Unknown aircraft');
  return id;
}
export function mspPort(address) {
  const match = /^tcp:\/\/127\.0\.0\.1:(\d{1,5})$/.exec(address);
  const port = Number(match?.[1]);
  if (!port || port > 65535) throw new Error('No local Betaflight Configurator endpoint');
  return port;
}

export function neutral() {
  return {roll:0, pitch:0, yaw:0, throttle:0, aux:[-1,-1,-1,-1]};
}
export function controls(value) {
  function stick(v,min=-1) {
    if (!Number.isFinite(v) || v < min || v > 1) throw new Error('Invalid channel');
    return v;
  }
  const {roll,pitch,yaw,throttle,arm,angle} = value;
  return {roll:stick(roll), pitch:stick(pitch), yaw:stick(yaw), throttle:stick(throttle,0),
    aux:[arm === true ? 1 : -1, angle === true ? 1 : -1, -1, -1]};
}

export function local(req, socket = false) {
  const { remoteAddress, localPort } = req.socket;
  if (!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(remoteAddress)) return false;
  const { host, origin } = req.headers;
  return ['localhost','127.0.0.1','[::1]'].some(name => host === name + ':' + localPort) &&
    ((!socket && !origin) || origin === 'http://' + host || origin === 'https://' + host);
}
