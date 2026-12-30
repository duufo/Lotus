// The same thumbnail is often present in the queue, the player and the library.
type Frame={cropped?:Promise<Blob|null>;wash:string};
const frames=new Map<string,Frame>();
const requests=new Map<string,Promise<string|null>>();
export function localThumbnail(url:string){
  const existing=requests.get(url);
  if(existing)return existing;
  if(requests.size>=24)requests.delete(requests.keys().next().value!);
  const request=window.api.cacheCover({url}).catch(()=>null).then(local=>{
    if(!local)requests.delete(url);
    return local;
  });
  requests.set(url,request);
  return request;
}
export const youtubeArtwork=(src?:string)=>!!src&&/^https:\/\/(?:(?:i\d*|img)\.ytimg\.com|img\.youtube\.com|(?:lh\d+|yt\d+)\.googleusercontent\.com|yt\d+\.ggpht\.com)\//i.test(src);

function sample(image:HTMLImageElement):Frame{
  const w=image.naturalWidth,h=image.naturalHeight;
  const scale=Math.min(1,480/Math.max(w,h));
  const canvas=document.createElement('canvas');
  const width=canvas.width=Math.max(1,Math.round(w*scale));
  const height=canvas.height=Math.max(1,Math.round(h*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
  ctx.drawImage(image,0,0,width,height);
  const data=ctx.getImageData(0,0,width,height).data;
  // Only discard paired, uniformly black margins with a clear edge.
  function border(horizontal:boolean,skip=0){
    const size=horizontal?height:width, length=horizontal?width:height;
    const dark=(line:number)=>{
      for(let i=skip;i<length-skip;i++){
        const p=4*(horizontal?line*width+i:i*width+line);
        if(data[p]>19||data[p+1]>19||data[p+2]>19)return false;
      }
      return true;
    };
    let start=0,end=0;
    while(start<size*.31&&dark(start))start++;
    while(end<size*.31&&dark(size-1-end))end++;
    return start>=2&&end>=2&&start<size*.31&&Math.abs(start-end)<=2?Math.min(start,end):0;
  }
  const top=border(true),side=border(false,top);
  const snap=(border:number,standard:number)=>border>0&&Math.abs(border-standard)<=2?standard:border;
  const x=Math.round(snap(side,(width-height+top*2)/2)*w/width);
  const y=Math.round(snap(top,(height-width*9/16)/2)*h/height);
  const cw=w-2*x,ch=h-2*y;
  let cropped:Promise<Blob|null>|undefined;
  if(x||y){
    const raster=document.createElement('canvas');
    const ratio=Math.min(1,1280/Math.max(cw,ch));
    raster.width=Math.round(cw*ratio);
    raster.height=Math.round(ch*ratio);
    raster.getContext('2d')!.drawImage(image,x,y,cw,ch,0,0,raster.width,raster.height);
    cropped=new Promise(resolve=>raster.toBlob(resolve,'image/webp',.96));
  }
  // A tiny blurred colour field fills unused space without a second full-size image.
  canvas.width=canvas.height=32;
  ctx.filter='blur(3px) brightness(74%)';
  ctx.drawImage(image,x,y,cw,ch,-9,-9,50,50);
  return {cropped,wash:'url('+canvas.toDataURL('image/jpeg',.8)+')'};
}

export function fitYoutubeArtwork(image:HTMLImageElement,src:string){
  let frame=frames.get(src);
  if(!frame){
    try{frame=sample(image)}catch{return}
    if(frames.size>=400)frames.delete(frames.keys().next().value!);
    frames.set(src,frame);
  }
  image.style.backgroundImage=frame.wash;
  return frame;
}
