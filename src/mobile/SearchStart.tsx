import type {Track} from '../types'
import {ArtistAvatar} from '../components/ArtistAvatar'

const genres=[
 ['Поп','Pop','#fa669c'],['Рок','Rock','#e14a38'],['Хип-хоп','Hip hop','#eda758'],
 ['Электроника','Electronic','#51c9f8'],['Инди','Indie','#7a9b70'],['R&B','R&B','#c17ce3'],
 ['Метал','Metal','#8395ac'],['Джаз','Jazz','#f3c069'],['Дэнс','Dance','#4bc9b2'],['Блюз','Blues','#5198e1']
]
export function SearchStart({tracks,choose}:{tracks:Track[];choose:(q:string)=>void}){
 const names=[...new Set(tracks.map(t=>t.artist).filter(Boolean))].slice(0,6)
 return <div className="search-start">
  {!!names.length&&<><h2>Недавние артисты</h2><div className="recent-tags">
   {names.map(name=><button key={name} onClick={()=>choose(name)}><ArtistAvatar name={name} src={tracks.find(t=>t.artist===name)?.artistPhoto} size={30}/><span>{name}</span></button>)}
  </div></>}
  <h2>Жанры</h2><div className="genre-grid">
   {genres.map(([name,query,color],i)=><button key={name} onClick={()=>choose(query)}>
    <svg aria-hidden viewBox="0 0 52 52" style={{color}}>
     {Array.from({length:13},(_,n)=>{
      const h=7+36*Math.abs(Math.sin((n+1)*(i+1)*.19)*Math.cos(n*.22+i))
      return <path key={n} stroke="currentColor" opacity={.55+.45*Math.sin(n*.21+i)**2} strokeDasharray="1 3" strokeWidth="2.6" strokeLinecap="round" d={'M'+(n*4+2)+' '+(26-h/2)+'v'+h}/>
     })}
    </svg><b>{name}</b>
   </button>)}
  </div>
 </div>
}
