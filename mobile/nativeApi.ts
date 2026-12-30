// Capacitor's Android bridge is injected by BridgeActivity before the first module.
export interface PluginListenerHandle {remove:()=>Promise<void>}
type State={isActive:boolean};
interface Native{
 nativePromise:(id:string,method:string,options:object)=>Promise<unknown>;
 addListener:(id:string,event:string,fn:Function)=>PluginListenerHandle;
}
export function registerPlugin<T>(name:string):T{
 const bridge=(window as any).Capacitor as Native;
 return new Proxy({}, {get(_,method:string){
   if(method==='addListener')return (key:string,fn:Function)=>Promise.resolve(bridge.addListener(name,key,fn));
   return (opts:object={})=>bridge.nativePromise(name,method,opts);
 }}) as T;
}
export const App=registerPlugin<{minimizeApp:()=>Promise<void>,addListener:(event:string,fn:(event:State)=>void)=>Promise<PluginListenerHandle>}>('App');
export const Preferences=registerPlugin<{get:(opts:object)=>Promise<{value:string|null}>,set:(opts:object)=>Promise<void>}>('Preferences');
export const Directory={Data:'DATA',Cache:'CACHE'};
type FileInfo={name:string,size:number,uri:string};
export const Filesystem=registerPlugin<Record<'writeFile'|'appendFile'|'deleteFile'|'rename'|'copy'|'mkdir',(opts:object)=>Promise<void>>&{stat:(opts:object)=>Promise<FileInfo>,readdir:(opts:object)=>Promise<{files:FileInfo[]}>}>('Filesystem');
