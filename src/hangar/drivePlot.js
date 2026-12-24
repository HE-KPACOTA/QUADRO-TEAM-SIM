import { t } from './benchView.js';
import { moment } from './driveConfig.js';
import { recordings } from './driveData.js';
const f=(n,d=0)=>Number(n).toLocaleString(document.documentElement.lang||'ru',{minimumFractionDigits:d,maximumFractionDigits:d});
const colors=['#e31d40','#00877b','#4c59c5','#bd6e00'];
const rpm=t('об/мин','аб/хв','rpm');
const tN=t('Н','Н','N'), tQ=t('мН·м','мН·м','mN·m');
export const modes=['AM32',t('Статика','Статыка','Static'),t('Осевой поток','Восевы паток','Axial flow'),t('Момент на раме','Момант на раме','Body torque')];
export const panel=(name,val)=>`<div><small>${name}</small><strong>${val}</strong></div>`;
export function rotor(blades) {
  return `<svg class="dlrotor" viewBox="0 0 310 204" aria-hidden="true">
   <defs>
    <linearGradient id="dlfoil" x2="0.18" y2="1"><stop stop-color="#ffbcc7"/><stop offset=".2" stop-color="#ef0735"/><stop offset=".58" stop-color="#8f002d"/><stop offset="1" stop-color="#fb0c32"/></linearGradient>
    <radialGradient id="dlmetal"><stop stop-color="#22303e"/><stop offset=".6" stop-color="#8b9caf"/><stop offset=".8" stop-color="#effaff"/><stop offset="1" stop-color="#3b4958"/></radialGradient>
   </defs>
   <g transform="translate(155 100)">
    <g stroke="#45607c" fill="none"><circle r="91" stroke-dasharray="2 4"/><circle r="68" opacity=".5"/><path d="M-125 0H125M0-96V96" opacity=".55"/></g>
    ${Array.from({length:blades},(_,i)=>`<g transform="rotate(${(360/blades)*i-22})"><path d="M0 -7C28 -6 56 -24 85 -12Q92 -2 89 6C68 4 24 22 -1 8Z" stroke="#ff5871" stroke-width=".8" fill="url(#dlfoil)"/><path d="M13 1Q60 -9 88 -4" fill="none" stroke="#ff7080" stroke-width=".9"/><path d="M77 -14L83 6" stroke="#eacadd" opacity=".8" stroke-width="2"/></g>`).join('')}
    <circle r="14" fill="#aa1237" stroke="#f85170"/><circle r="10" fill="url(#dlmetal)"/><circle r="4" fill="#162233"/>
   </g></svg>`;
}
function chart(rows,index,labels,markers=[]) {
  const values=rows.flat();
  let bottom=Math.min(0,...values),top=Math.max(.001,...values);
  const x=i=>48+524*i/Math.max(1,rows[0].length-1),y=v=>128-112*(v-bottom)/(top-bottom);
  return `<div class="dllegend">${labels.map((n,i)=>`<span style="border-color:${colors[i]}">${n}</span>`).join('')}</div>
  <svg class="dlchart" viewBox="0 0 586 142" role="img" aria-label="${labels.join(' / ')}">
   ${[0,.25,.5,.75,1].map(a=>{const v=bottom+(top-bottom)*a;return `<text x="42" y="${y(v)+4}" fill="#536477" text-anchor="end" font-size="10">${f(v,top>50?0:2)}</text><path d="M48 ${y(v)}H573" stroke="#dae2ed"/>`;}).join('')}
   ${rows.map((ar,i)=>`<polyline points="${ar.map((v,j)=>x(j).toFixed(2)+','+y(v).toFixed(2)).join(' ')}" fill="none" stroke="${colors[i]}" stroke-width="2" stroke-linejoin="round"/>`).join('')}
   ${markers.map(a=>`<path d="M${x(a)} 8V130" stroke="#e0921f" stroke-dasharray="3,3"/>`).join('')}
   <path d="M${x(index)} 8V132" stroke="#354256" stroke-dasharray="3 3"/>
   ${rows.map((ar,i)=>`<circle cx="${x(index)}" cy="${y(ar[index])}" r="4" stroke="white" fill="${colors[i]}"/>`).join('')}</svg>`;
}
function frame(b,i) {
  const rows=recordings.static[b-2].ref;
  const [total,mx,my,mz]=moment(rows,i);
  return `<div class="dlmetrics">${panel('Σ F',f(total,3)+' '+tN)}${[mx,my,mz].map((v,k)=>panel(['Roll','Pitch','Yaw'][k],f(v,2)+' '+tQ)).join('')}</div>
  <svg viewBox="0 0 420 150" class="dlchart" aria-label="Quad X · M2">
    <path d="M142 32L278 118M142 118L278 32" stroke="#26364b" stroke-width="15"/>
    <rect x="187" y="44" width="46" height="62" rx="8" fill="#142339"/><path d="M200 45L210 31L220 45Z" fill="#e20b33"/>
    <text x="210" y="79" fill="white" font-size="13" text-anchor="middle">OFS</text>
    ${[1,2,3,4].map(n=>`<g transform="translate(${n>2?142:278} ${n%2?118:32})"><circle r="30" fill="${n===2?'#e3153d':'#225363'}"/><g fill="white" font-size="12" font-weight="700" text-anchor="middle"><text y="-1">M${n}</text><text font-size="10" y="13">${f(rows[n===2?i:29][0],3)} ${tN}</text></g></g>`).join('')}
  </svg>`;
}
export function plot(d) {
  const b=d.mode===2?3:d.settings.blades, ref=recordings.static[b-2], i=d.index;
  let html,sub,labels,max;
  if (!d.mode) {
    const live=d.live, closed=d.closed;
    const series=live?.[d.channel]||recordings.runs[d.racer?1:0][b-2];
    const ar=closed?.points || series.points || series.pts;
    max=ar.length-1;
    const p=ar[i];
    labels=[0,f(p[0],2),f(ar[max][0],2)].map(v=>v+' s');
    if (closed) {
      html='<div class="dlmetrics">'+[1,2,3,4].map(n=>panel('M'+n,f(p[n])+' '+rpm)).join('')+'</div>'+
        chart([1,2,3,4].map(n=>ar.map(v=>v[n])),i,['M1','M2','M3','M4']);
      sub=t('Стенд с обратной связью · Betaflight → 4 × AM32 → OFS → IMU','Стэнд са зваротнай сувяззю · Betaflight → 4 × AM32 → OFS → IMU','Closed-loop bench · Betaflight → 4 × AM32 → OFS → IMU');
    } else {
      html=`<div class="dlmetrics">${panel(rpm,f(p[1]))}${panel('U',f(p[2],2)+' V')}${panel('I',f(p[3],2)+' A')}${panel('DShot',p[4])}</div>`+
        chart([ar.map(p=>p[1])],i,[(live?'M'+(1+d.channel):'AM32')+' · '+rpm],series.loss.map(x=>Math.round(x*max/ar[max][0])));
      sub=(live?t('Ответы ESC','Адказы ESC','ESC replies')+' '+series.replies+' · '+t('пропуски','пропускі','dropped')+' '+series.dropped:
        t('Эталонная запись без поправки UIUC','Эталонны запіс без папраўкі UIUC','Reference recording without UIUC correction'))+
        ' · '+t('срывы синхронизации','зрывы сінхранізацыі','desyncs')+' '+series.loss.length;
    }
  } else if (d.mode===3) {
    html=frame(b,i); max=29;
    labels=[2500,2500+i*100,5400].map(v=>'M2 · '+f(v)+' '+rpm);
    sub=t('Рама X, 200 мм. Остальные моторы вращаются с частотой 5 400 об/мин.','Рама X, 200 мм. Астатнія маторы выдаюць 5 400 аб/хв.','200 mm X frame. Other motors hold 5,400 rpm.');
  } else {
    const axial=d.mode===2;
    const rows=axial?recordings.advance:ref.ref.map(([a,q],j)=>{
      const r=2500+j*100,w2=(r*Math.PI/30)**2;
      return [r,ref.k[0]*w2,ref.k[1]*w2,a,q];
    });
    max=rows.length-1;
    const [,raw,torque,real,q]=rows[i];
    labels=[0,i,max].map(k=>f(rows[k][0],axial?2:0)+(axial?' m/s':' '+rpm));
    html=`<div class="dlmetrics">${panel('CCBlade',f(raw,3)+' '+tN)}${panel('UIUC',f(real,3)+' '+tN)}${panel('Δ T',f((raw/real-1)*100,1)+' %')}${panel('Q · UIUC',f(q*1000,2)+' '+tQ)}</div>`+
      chart([rows.map(p=>p[1]),rows.map(p=>p[3])],i,['CCBlade · '+tN,'UIUC · '+tN]);
    sub=(axial?'3B · 6 034 RPM · ':'')+'Q · CCBlade '+f(torque*1000,2)+' '+tQ+' · '+t('Профиль NACA 4412 приближённый','Профіль NACA 4412 прыблізны','NACA 4412 is an approximation');
  }
  return html+`<div class="dltime"><span>${labels[0]}</span><b>${labels[1]}</b><span>${labels[2]}</span></div>
    <input type="range" min="0" max="${max}" value="${i}" step="1" aria-label="${modes[d.mode]}" data-dl-time>
    <p>${sub}</p>`;
}
export function exportCsv(d) {
  const name=d.closed?'closed-loop':d.live?'stand':'reference';
  const lines=d.closed?['time_s,M1_rpm,M2_rpm,M3_rpm,M4_rpm,volts,amps,M1_cmd,M2_cmd,M3_cmd,M4_cmd',
    ...d.closed.points.map((row,i)=>[...row,d.closed.volts[i],d.closed.currentA[i],...d.closed.commands[i]].join(','))]:
    ['source,esc,blades,seconds,rpm,volts,amps,dshot,desync_count,timing_byte,pwm_khz,start_pct,brake'];
  if (!d.closed) {
    const traces=d.live || [recordings.runs[d.racer?1:0][d.settings.blades-2]];
    traces.forEach((s,n)=>{
      const m=d.settings.motors[n];
      for(const row of s.points||s.pts) lines.push([name,d.live?n+1:0,d.settings.blades,...row,
        s.loss.length,...(d.live?[m.timing,m.pwm,m.start,m.brake]:['','','',''])].join(','));
    });
  }
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}));
  link.download='QUADRO-Drive-'+name+'.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),10000);
}
