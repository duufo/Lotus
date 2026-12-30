export const shortcuts={
 play:['Воспроизведение / пауза','Space'],next:['Следующий трек','BracketRight'],prev:['Предыдущий трек','BracketLeft'],
 back:['Назад на 5 секунд','Shift+ArrowLeft'],forward:['Вперёд на 5 секунд','Shift+ArrowRight'],
 rewind:['Назад на 15 секунд','Ctrl+ArrowLeft'],skip:['Вперёд на 15 секунд','Ctrl+ArrowRight'],
 up:['Увеличить громкость','Ctrl+ArrowUp'],down:['Уменьшить громкость','Ctrl+ArrowDown'],
 mute:['Выключить / включить звук','KeyM'],shuffle:['Перемешать','KeyS'],repeat:['Режим повтора','KeyR'],like:['Добавить в избранное / убрать','KeyL'],
 lyrics:['Текст песни','KeyT'],overlay:['Показать / скрыть оверлей','Ctrl+Shift+KeyO'],lines:['Строки песни в оверлее','Ctrl+Shift+KeyT'],
 search:['Поиск','Ctrl+KeyK'],home:['Главная','Alt+Digit1'],library:['Медиатека','Alt+Digit2'],profile:['Профиль','Alt+Digit3'],player:['Развернуть / свернуть плеер','KeyF'],settings:['Настройки','Ctrl+Comma']
}
export type Action=keyof typeof shortcuts
export const actions=Object.keys(shortcuts) as Action[]
export const combo=(e:Pick<KeyboardEvent,'ctrlKey'|'metaKey'|'altKey'|'shiftKey'|'code'>)=>(e.ctrlKey||e.metaKey?'Ctrl+':'')+(e.altKey?'Alt+':'')+(e.shiftKey?'Shift+':'')+e.code
export function bindings(keys:Partial<Record<Action,string>>={}){
 const used=new Set(Object.values(keys))
 return Object.fromEntries(actions.map(k=>[k,keys[k]??(used.has(shortcuts[k][1])?'':shortcuts[k][1])])) as Record<Action,string>
}
export const defaults={enabled:false,x:1,y:0,snap:true,scale:100,width:312,height:48,radius:15,opacity:94,blur:18,dark:55,background:'#19191e',mode:'art',style:'soft',lyrics:true,progress:true,cover:true,animate:true,hover:true,stay:true,accent:'#beffe5',size:13,delay:240,buttons:['like','prev','play','next'] as Action[],visualizer:true,vertical:true}
export type Floating=typeof defaults
export const clamp=(n:number,a=0,b=1)=>Math.max(a,Math.min(n,b))
export const place=(n:number,snap:boolean)=>snap&&Math.abs(n-.5)<.055?.5:snap&&n<.055?0:snap&&n>.945?1:clamp(n)
export const side=(o:Floating)=>o.vertical&&(o.x<.08||o.x>.92)&&o.y>.095&&o.y<.905
export function geometry(o:Floating,_legacy=false){
 const factor=o.scale/100
 const [w,h]=side(o)?[Math.max(72,o.height),Math.round(o.width*.59)+(o.lyrics?38:0)]:[o.width,o.height+(o.lyrics?28:0)]
 return [Math.round(w*factor),Math.round(h*factor)] as const
}
export function position(o:Floating,x:number,y:number,sw:number,sh:number){
 // Stable anchor while the aspect ratio changes under the pointer.
 const [w,h]=geometry({...o,vertical:false})
 return {x:place((x-w/2)/Math.max(1,sw-w),o.snap),y:place((y-h/2)/Math.max(1,sh-h),o.snap)}
}
export const controls:Action[]=['like','prev','play','next','mute','shuffle','repeat','lines']
export function display(code:string){
 const map:Record<string,string>={Space:'Пробел',Comma:',',BracketLeft:'[',BracketRight:']',ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓'}
 return code.split('+').map(k=>map[k]||k.replace(/^(Key|Digit)/,''))
}
