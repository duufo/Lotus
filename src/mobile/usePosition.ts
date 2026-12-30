import {useSyncExternalStore} from 'react';
import type {PlayerApi} from '../hooks/usePlayer';

const idle=()=>()=>{};
export function usePosition(player?:PlayerApi,suspended=false){
 const clock=player?.nativeClock;
 const snapshot=()=>player?.currentTime??0;
 const currentTime=useSyncExternalStore(!suspended&&clock?clock.subscribe:idle,clock?.get??snapshot,snapshot);
 const duration=player?.duration||player?.current?.duration||0;
 return {currentTime,progress:clock&&duration?Math.min(1,currentTime/duration):player?.progress??0};
}
