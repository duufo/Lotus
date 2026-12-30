import {createContext,useContext,useEffect,useState} from 'react';
import type {Settings} from '../types';

export const Backdrop=createContext({image:'',color:''});
const limit=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(v,hi));

// Size static pictures once. Animated GIFs keep their native playback.
export async function fitPhoto(src:string,edge:number){
 if(!src.startsWith('data:image/')||src.startsWith('data:image/gif'))return src;
 const image=new Image();image.src=src;await image.decode();
 const ratio=edge/Math.max(image.naturalWidth,image.naturalHeight);
 if(ratio>=1)return src;
 const canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));
 canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
 const ctx=canvas.getContext('2d');if(!ctx)return src;
 ctx.drawImage(image,0,0,canvas.width,canvas.height);
 const result=canvas.toDataURL('image/webp',.9);
 canvas.width=canvas.height=0;
 return result.startsWith('data:image/')?result:src;
}
export function useWallpaper(s:Settings){
 const src=s.background==='image'?s.backgroundImage:'';
 const edge=s.backgroundBlur>=12?768:s.backgroundBlur>=5?1280:2560;
 const [result,set]=useState({src:'',image:''});
 useEffect(()=>{
   let active=true;
   if(!src){set({src:'',image:''});return}
   fitPhoto(src,edge).catch(()=>src).then(image=>{if(active)set({src,image})});
   return ()=>{active=false};
 },[src,edge]);
 return result.src===src?result.image:'';
}
export function Wallpaper({s,small=false}:{s:Settings;small?:boolean}){
 const {image,color}=useContext(Backdrop);
 const reduced=!small&&s.backgroundBlur>=10;
 const blur=limit(s.backgroundBlur,0,48)*(small ? .43 : reduced ? .5 : 1);
 const dynamic=s.background==='dynamic';
 const background=dynamic?'radial-gradient(ellipse at 18% 0%,rgba('+(color||'94,105,143')+',.52),transparent 74%),radial-gradient(ellipse at 98% 20%,rgba('+(color||'94,105,143')+',.24),transparent 60%)':s.background==='oled'?'#000':'rgb(var(--c-page))';
 return <div aria-hidden="true" className="lotus-wall" style={{background}}>
  {s.background==='image'&&image&&<>
  <img src={image} alt="" style={{width:reduced?'50%':'100%',height:reduced?'50%':'100%',inset:reduced?'25%':'0',filter:'blur('+blur+'px) saturate('+limit(s.backgroundSaturation??100,0,200)+'%) brightness('+limit(s.backgroundBrightness??100,30,170)+'%)',transform:'scale('+((reduced?2:1)*(limit(s.backgroundZoom??100,100,160)/100+blur/(small?165:reduced?200:400)))+')',objectPosition:'50% '+(s.backgroundPosition??50)+'%'}}/>
  <i style={{background:'rgba(0,0,0,'+limit(s.backgroundDim,0,95)/100+')'}}/>
  </>}
 </div>
}
