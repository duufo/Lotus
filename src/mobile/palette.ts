import type {Settings} from '../types';

export type Palette=NonNullable<Settings['phoneColors']>[number] & {panel?:string};
export const presets:Palette[]=[
 ['Midnight','090F1B','111D30','6EA8FF'],
 ['Amethyst','100D18','1B1527','B58AFF'],
 ['Lavender','171322','29223C','CABBFF'],
 ['Ocean','051621','0B293A','54C9FF'],
 ['Emerald','081510','10251D','52D6A0'],
 ['Forest','101810','1C2A1D','A3D489'],
 ['Cherry','180C12','29131E','FF759F'],
 ['Rose','201319','35212C','FFAACB'],
 ['Sunset','210F0C','361B16','FF8C6C'],
 ['Peach','201610','38251D','FFC09B'],
 ['Ice','0F1922','1D2B37','ACE7FF'],
 ['Arctic','14191E','242F39','C2D6F4'],
 ['Graphite','101113','1F2024','DBDFE7'],
 ['AMOLED','000000','141414','FFFFFF'],
 ['Coffee','19120F','30231B','DFAD87'],
 ['Sand','1C1912','312A1D','F0D699'],
 ['Aurora','041916','0B302B','4CE8D1'],
 ['Indigo','0C0D22','171936','919BFF'],
 ['Crimson','1D090C','330F15','FF6572'],
 ['Mint','0F1D19','1C302B','AAFFDB']
].map(([name,page,panel,accent])=>({name,id:name,page:'#'+page,panel:'#'+panel,accent:'#'+accent,light:false}));

export const valid=(hex?:string):hex is string=>!!hex&&/^#[a-f\d]{6}$/i.test(hex);
export const rgb=(hex:string)=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
function mix(a:string,b:string,f:number){
 const end=rgb(b);
 return '#'+rgb(a).map((v,i)=>Math.round(v+(end[i]-v)*f).toString(16).padStart(2,'0')).join('');
}
function luminance(hex:string){
 const [r,g,b]=rgb(hex).map(v=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4);
 return .2126*r+.7152*g+.0722*b;
}
export function contrast(a:string,b:string){
 const x=luminance(a)+.05,y=luminance(b)+.05;
 return Math.max(x,y)/Math.min(x,y);
}
const white='#ffffff',black='#000000';
function readable(color:string,bg:string,light:boolean){
 const target=light?black:white;
 for(let i=0;i<20;i++){
  const result=mix(color,target,i/20);
  if(contrast(result,bg)>=4.6)return result;
 }
 return target;
}
export function scheme(p:Palette,light:boolean){
 const base=light?white:black;
 // Keep the original custom values for editing, including when a mode switch
 // or an extreme colour choice requires adjusting their rendered brightness.
 let page=p.light===light?p.page:mix(p.accent,base,light?.84:.88);
 if(light?luminance(page)<.52:luminance(page)>.075)page=mix(page,base,.78);
 const panel=light?mix(page,white,.66):p.panel??mix(page,mix(p.accent,white,.5),.09);
 const ink=light?'#12121a':'#fafafa';
 const worst=light?page:panel;
 const accent=readable(p.accent,worst,light);
 const dim=readable(mix(ink,page,.34),worst,light);
 return {page,panel,accent,ink,dim,line:mix(panel,ink,.15),raised:mix(panel,ink,.055),
   onAccent:contrast(accent,white)>contrast(accent,black)?white:black};
}
export function currentPalette(s:Settings):Palette{
 const saved=[...presets,...s.phoneColors??[]].find(p=>p.id===s.phonePalette&&valid(p.page)&&valid(p.accent));
 if(saved)return saved;
 if(!valid(s.backgroundColor)&&s.colorPreset==='amoled')return presets[13];
 if(!valid(s.backgroundColor)&&s.colorPreset==='neutral'&&s.background!=='oled'&&(!valid(s.accentColor)||s.accentColor.toLowerCase()===white))return presets[12];
 return {id:'legacy',name:'Моя тема',page:valid(s.backgroundColor)?s.backgroundColor:s.background==='oled'?black:'#0d0e0d',
 accent:valid(s.accentColor)?s.accentColor:white,light:s.theme==='light'};
}
