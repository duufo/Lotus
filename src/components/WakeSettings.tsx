import { PreviewDots } from '../components/PreviewDots'
import {RubberSegment} from './beta-ui/RubberSegment'
import { Fader } from './beta-ui/Fader';
import { ConsoleMode } from './beta-ui/ConsoleMode';
import { useContext, useState } from 'react';
import type { Settings } from '../types';
import { Rail } from './Rail';
import { VolumeSlider, wakeDefaults } from './VolumeSlider';

export function WakeSettings({ settings, change }: {
  settings: Settings;
  change: (patch: Partial<Settings>) => void;
}) {
  const studio = useContext(ConsoleMode)!=='off';
  const [sample, setSample] = useState(0.65);
  const en = settings.language === 'en';
  const preview = en ? 'Preview' : 'Предпросмотр';
  const controls = [
    ['wakeBars', en ? 'Bars' : 'Количество полосок', 12, 40, 1, ''],
    ['wakeHeight', en ? 'Height' : 'Высота', 12, 32, 1, ' px'],
    ['wakeSensitivity', en ? 'Wave sensitivity' : 'Чувствительность волны', 0, 200, 5, '%']
  ] as const;

  return (
    <div className="wake-settings">
      <div className="wake-sample"><PreviewDots secondary/>
        <VolumeSlider settings={settings} value={sample} onChange={setSample} label={preview} />
        <output>{Math.round(sample * 100)}%</output>
      </div>
      {controls.map(([key, title, min, max, step, unit]) => {
        const value = settings[key] ?? wakeDefaults[key];
        if (studio) return <Fader key={key} label={title} display={value+unit} value={value}
          min={min} max={max} step={step} reset={wakeDefaults[key]} onChange={v=>change({[key]:v})}/>;
        return (
          <label key={key} className="wake-control">
            {title}<span>{value}{unit}</span>
            <Rail aria-label={title} min={min} max={max} step={step} value={value}
              onChange={e => change({ [key]: Number(e.target.value) })} />
          </label>
        );
      })}
      <RubberSegment actions className="wake-options">
        <label>
          <input type="color" value={settings.wakeColor || settings.accentColor}
            onChange={e => change({ wakeColor: e.target.value })} />
          {en ? 'Color' : 'Цвет'}
        </label>
        {settings.wakeColor && <button type="button" onClick={() => change({ wakeColor: '' })}>
          {en ? 'Use theme color' : 'Цвет темы'}
        </button>}
        <button type="button" onClick={() => change({ ...wakeDefaults })}>{en ? 'Reset' : 'Сбросить'}</button>
      </RubberSegment>
    </div>
  );
}
