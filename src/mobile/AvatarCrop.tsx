import {useRef,useState} from 'react'

type Point={x:number;y:number}
type Props={bitmap:ImageBitmap;done:(src:string)=>void;cancel:()=>void}
export function AvatarCrop({bitmap,done,cancel}:Props){
 const {width:w,height:h}=bitmap
 const [box,set]=useState({x:0,y:0,z:1})
 const touches=useRef(new Map<number,Point>())
 const scale=box.z/Math.min(w,h)
 const limit=(v:number,dim:number)=>Math.sign(v)*Math.min(Math.abs(v),Math.max(0,(dim-1)/2))
 function adjust(x:number,y:number,zoom:number){
  const z=Math.min(4,Math.max(1,zoom))
  set({x:limit(x,w*z/Math.min(w,h)),y:limit(y,h*z/Math.min(w,h)),z})
 }
 function commit(){
  const size=1/scale
  const out=document.createElement('canvas')
  out.width=out.height=Math.min(720,w,h)
  out.getContext('2d')!.drawImage(bitmap,w/2-(.5+box.x)*size,h/2-(.5+box.y)*size,size,size,0,0,out.width,out.height)
  done(out.toDataURL('image/jpeg',.91))
 }
 return <div className="crop-screen" role="dialog" aria-label="Кадрирование фото">
  <div className="crop-area">
   <div className="crop-circle" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY})}}
    onLostPointerCapture={e=>touches.current.delete(e.pointerId)}
    onPointerMove={e=>{
     const last=touches.current.get(e.pointerId)
     if(!last)return
     const other=[...touches.current.entries()].find(([id])=>id!==e.pointerId)?.[1]
     const d=e.currentTarget.clientWidth
     const factor=other?Math.hypot(e.clientX-other.x,e.clientY-other.y)/Math.max(1,Math.hypot(last.x-other.x,last.y-other.y)):1
     adjust(box.x+(e.clientX-last.x)/d,box.y+(e.clientY-last.y)/d,box.z*factor)
     touches.current.set(e.pointerId,{x:e.clientX,y:e.clientY})
    }}>
    <canvas width={w} height={h} ref={c=>{if(c&&!c.dataset.ready){c.getContext('2d')!.drawImage(bitmap,0,0);c.dataset.ready='1'}}}
     style={{width:w*scale*100+'%',height:h*scale*100+'%',left:(.5+box.x)*100+'%',top:(.5+box.y)*100+'%'}}/>
   </div>
  </div>
  <input type="range" min="1" max="4" step=".01" aria-label="Масштаб" value={box.z} onChange={e=>adjust(box.x,box.y,+e.target.value)}/>
  <div><button data-phone-detail onClick={cancel}>Отмена</button><button onClick={commit}>Готово</button></div>
 </div>
}
