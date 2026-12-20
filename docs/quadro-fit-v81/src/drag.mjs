/** Insert listeners only in the Three.js viewer used by frame + STL.
 * Require the exact declarations from the v8 bundle. Unknown source is
 * reported rather than silently touching another renderer.
 */
export function patchDrag(html) {
  const start = html.lastIndexOf('function Ss(Q,B,A,w){let e=w.domElement;')
  const end = html.indexOf('var n8=null,Kt;function qa(Q)',start)
  if (start < 0 || end < start) throw Error('V8: нет рендера Ss для примерки')
  let s = html.slice(start,end)
  const replace=(old,replacement)=>{
    const at=s.indexOf(old)
    if(at<0 || at!==s.lastIndexOf(old))throw Error('V8: не совпал узел 3D-примерки '+old.slice(0,39))
    s=s.slice(0,at)+replacement+s.slice(at+old.length)
  }
  replace('let TB=W=>{if(o=0,!u){',
          'let fitPointer=null;let TB=W=>{if(o=0,!u){')
  replace('w.render(t,E)}};function _()', 'fitPointer?.paint(),w.render(t,E)}};function _()')
  replace('let P=new ResizeObserver(yB);return P.observe(Q),aB(),yB(),_(),',
          'let P=new ResizeObserver(yB);return P.observe(Q),aB(),yB(),fitPointer=fitDrag.attach(Q,e,E,s,WB,A,_,()=>h,()=>{uB=null;b=null;aB()},()=>NB(!0,!1,{yaw:Math.PI/2,pitch:.055,zoom:E.zoom})),_(),')
  replace('u=!0,cancelAnimationFrame(o),P.disconnect()', 'u=!0,fitPointer?.dispose(),cancelAnimationFrame(o),P.disconnect()')
  return html.slice(0,start)+s+html.slice(end)
}
