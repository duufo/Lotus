import { useRef, type CSSProperties } from 'react';

type Props = {
  label:string; display:string; value:number; min:number; max:number; step?:number;
  reset?:number; vertical?:boolean; onChange:(value:number)=>void;
};

export function Fader({label,display,value,min,max,step=1,reset,vertical,onChange}:Props) {
  const initial = useRef(value);
  const restore = () => onChange(Math.max(min, Math.min(max, reset ?? initial.current)));
  return <label className="bits-fader" data-vertical={vertical||undefined}
    style={{'--level':100*(value-min)/(max-min)+'%'} as CSSProperties}>
    {!vertical && <span>{label}<output>{display}</output></span>}
    <span className="bits-scale">
      <input type="range" min={min} max={max} step={step} value={value}
        aria-label={label} aria-valuetext={display} aria-orientation={vertical?'vertical':'horizontal'}
        onChange={event=>onChange(event.currentTarget.valueAsNumber)}
        onDoubleClick={restore} onKeyDown={event=>{if(event.key==='Delete')restore()}}/>
    </span>
  </label>;
}
