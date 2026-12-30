import { memo } from 'react';
import type { Settings } from '../types';
import WakeSlider from './WakeSlider';

export const wakeDefaults = { wakeBars: 24, wakeHeight: 24, wakeSensitivity: 100, wakeColor: '' };
const percent = (value: number) => Math.round(value * 100) + '%';

interface Props {
  settings: Settings;
  value: number;
  onChange?: (value: number) => void;
  label?: string;
  vertical?: boolean;
}

export const VolumeSlider = memo(function VolumeSlider({ settings, value, onChange, label, vertical }: Props) {
  const {
    wakeBars = wakeDefaults.wakeBars,
    wakeHeight = wakeDefaults.wakeHeight,
    wakeSensitivity = wakeDefaults.wakeSensitivity,
    wakeColor
  } = settings;
  return (
    <WakeSlider
      className="volume-wake" vertical={vertical}
      ariaLabel={label ?? (settings.language === 'en' ? 'Volume' : 'Громкость')}
      value={value}
      max={1}
      step={0.01}
      formatValue={percent}
      disabled={!onChange}
      onChange={onChange}
      bars={wakeBars}
      height={wakeHeight}
      restHeight={Math.round(wakeHeight * 0.21)}
      gap={0}
      sensitivity={settings.animations === 'none' ? 0 : wakeSensitivity / 100}
      fillColor={wakeColor || 'rgb(var(--c-accent))'}
      trackColor="rgb(var(--c-white) / 0.26)"
    />
  );
});
