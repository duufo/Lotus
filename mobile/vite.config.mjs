import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from 'tailwindcss';
import autoprefixer from 'autoprefixer';
import theme from '../tailwind.config.js';
export default defineConfig({publicDir:'../public',define:{__LOTUS_APK__:"true","import.meta.env.LOTUS_DESKTOP":"true"},plugins:[react(),{
 name:'offline-mobile-fonts',enforce:'pre',
 transform(code,id){
  if(id.endsWith('/src/tauriBridge.ts'))return 'export function installTauriBridge(){}'
  if(id.endsWith('/src/main.tsx'))return code.replace(/import '.\/desktop\/\w+.css'/g,'')
  if(id.endsWith('/src/desktop/Settings.tsx'))return 'export const Hotkeys=()=>null,OverlaySettings=()=>null'
  if(id.endsWith('/src/desktop/Remote.tsx'))return 'export const Remote=()=>null'
  if(id.endsWith('/src/desktop/useDesktop.ts'))return 'export const useDesktop=()=>{}'
  if(id.endsWith('/src/index.css'))return code.split('\n').filter(line=>!line.startsWith("@import url('https://fonts.googleapis.com/")).join('\n');
 }
}],base:'./',resolve:{dedupe:['react','react-dom']},
 css:{postcss:{plugins:[tailwind({...theme,content:['../src/**/*.{ts,tsx}','./index.html']}),autoprefixer()]}},
 build:{target:'chrome89',cssCodeSplit:false}});