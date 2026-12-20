import http from 'node:http';
const host = new URL(process.env.PUBLIC_ORIGIN).host;
const flight = process.argv[2] === 'flight';
const req = http.get({host:'127.0.0.1', port:flight?3010:3001,
  path:flight?'/api/social/flight/status':'/api/social/ready',headers:{Host:host},
  signal:AbortSignal.timeout(3500)}, res=>{
  let body='';
  res.on('data', c=>{body+=c});
  res.on('end',()=>{
    try {
      const d=JSON.parse(body);
      if (process.argv[3] === 'idle' && d.busy === true) console.log('busy');
      process.exitCode = res.statusCode===200 && (flight?d.hosted && d.ready:d.ok && d.version) ? 0 : 1;
    } catch { process.exitCode=1; }
  });
});
req.on('error',()=>{process.exitCode=1});
