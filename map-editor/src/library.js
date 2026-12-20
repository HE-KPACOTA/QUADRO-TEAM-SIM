import {icon} from './icons.js'
import {parseMap} from './model.js'

// Explicit immutable local copies are kept separately from the active autosave.
function openDB(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('quadro.maps.collection',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('maps',{keyPath:'id',autoIncrement:true})
    req.onsuccess=()=>resolve(req.result)
    req.onerror=req.onblocked=()=>reject(req.error)
  })
}
async function query(op,value){
  const db=await openDB()
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('maps',op==='list'?'readonly':'readwrite')
      const table=tx.objectStore('maps')
      const items=[]
      if(op==='list'){
        const request=table.openCursor(null,'prev')
        request.onsuccess=()=>{
          const cursor=request.result
          if(!cursor)return
          const {name,preview,id,time}=cursor.value
          items.push({name,preview,id,time})
          cursor.continue()
        }
      }else if(op==='add')table.add(value)
      else if(op==='remove')table.delete(value)
      else if(op==='open'){
        const request=table.get(value)
        request.onsuccess=()=>items.push(request.result)
      }
      tx.oncomplete=()=>resolve(items)
      tx.onabort=tx.onerror=()=>reject(tx.error)
    })
  }finally{db.close()}
}
export function attachCollection(current,restore){
  const $=id=>document.getElementById(id)
  const list=$('copies')
  const fail=()=>{list.textContent='Браузер ограничил хранение карт. Используйте скачивание файла.'}
  const run=fn=>async()=>{
    try{await fn()}catch{fail()}
  }
  async function populate(){
    const items=await query('list')
    list.replaceChildren()
    for(const a of items){
      const row=document.createElement('div')
      const open=document.createElement('button')
      open.className='openCopy'
      const image=new Image()
      image.src=a.preview;image.alt=''
      const label=document.createElement('span')
      label.textContent=a.name
      const time=document.createElement('small')
      time.textContent=new Date(a.time).toLocaleString(document.documentElement.lang,{dateStyle:'short',timeStyle:'short'})
      label.append(time);open.append(image,label)
      open.onclick=run(async()=>{
        const [item]=await query('open',a.id)
        const doc=parseMap(item.data)
        if(!$('filesDlg').open)return
        $('filesDlg').close()
        restore(doc)
      })
      const del=document.createElement('button')
      del.className='icononly danger'
      del.title='Удалить копию';del.innerHTML=icon('bin')
      let armed=false
      del.onclick=run(async()=>{
        if(!armed){
          armed=true;del.title='Подтвердить удаление';del.innerHTML=icon('check')
          setTimeout(()=>{armed=false;del.title='Удалить копию';del.innerHTML=icon('bin')},3000)
          return
        }
        await query('remove',a.id);await populate()
      })
      row.append(open,del);list.append(row)
    }
  }
  $('files').onclick=run(async()=>{$('filesDlg').showModal();await populate()})
  $('addCopy').onclick=run(async()=>{
    const {doc,preview}=current()
    await query('add',{name:doc.name,data:JSON.stringify(doc),time:Date.now(),preview})
    await populate()
    list.scrollTop=0
  })
}
