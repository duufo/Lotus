import {createContext,useContext} from 'react';
import {formatTime} from '../utils';
import type {Track} from '../types';
import {SourceBadge} from './SourceBadge';
import {Equalizer} from './Equalizer';

export const PlayingId=createContext<string|undefined>(undefined);

export function TrackStatus({track,live}:{track:Track;live?:boolean}){
  const current=useContext(PlayingId);
  return <span className="track-status">
    {(live??(current===track.id))?<Equalizer/>:<>
      <SourceBadge source={track.source} compact/>
      {track.duration?formatTime(track.duration):'—'}
    </>}
  </span>;
}
