import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import {installTauriBridge} from './tauriBridge';
import './index.css';
import './v2.css';
import './deck.css';
import './mobile/phone.css';

import './stage.css';
import './press/press.css';
import './press/windows.css';
import './press/cassette.css';
import './controls.css';
import './mobile/studio.css';
import './mobile/phone-theme.css';
import './mobile/now-playing.css';
import './mobile/library.css';
import './components/WakeSlider.css';
import './components/GooeyNav.css';
import './components/beta-ui/beta.css';
import './components/beta-ui/studio.css';
import './press/surfaces.css';
import './components/media-menu.css';
import './desktop-polish.css';
import './desktop-stage.css';
import './film.css';
import './profile/profile.css';
import './studio-refresh.css';

import {Remote} from './desktop/Remote'
installTauriBridge();
const remote=!window.lotusNative&&['#overlay','#tray'].includes(location.hash)
if(remote)document.documentElement.classList.add('om-root')
if (!window.lotusNative) {
  document.documentElement.classList.add('desktop-ui');
  document.addEventListener('copy', event => {
    if (!(event.target instanceof Element && event.target.closest('input,textarea,[contenteditable=true]'))) event.preventDefault();
  });
}

declare global {
  interface Window { lotusError?: (error:unknown)=>void }
}
class ErrorBoundary extends Component<{children:ReactNode}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(error:Error){window.lotusError?.(error)}
  render(){return this.state.failed ? <p role="alert">Ошибка запуска Lotus</p> : this.props.children}
}
if(window.lotusError && (!window.api || !window.lotusNative))throw Error('Мобильный адаптер Lotus не загружен');
createRoot(document.getElementById('root')!).render(
  remote?<Remote tray={location.hash==='#tray'}/>:window.lotusNative ? <ErrorBoundary><App /></ErrorBoundary> : <StrictMode><App /></StrictMode>
);
import './mobile/dock.css';
import './mobile/player-design.css';
import {animateReaction} from './components/reactions';
document.addEventListener('click',animateReaction,true);
if(import.meta.hot)import.meta.hot.dispose(()=>document.removeEventListener('click',animateReaction,true));

import './desktop/settings.css'
import './desktop/remote.css'

import './desktop/finish.css'

import './views/listening.css'
import './mobile/portrait.css'
