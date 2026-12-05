import { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { houseSoundsOn, setHouseSounds } from '../lib/house-sounds';

/** The one switch for every small sound the house makes. */
export function HouseSoundToggle({ className }: { className?: string }) {
  const [on, setOn] = useState(houseSoundsOn);
  useEffect(() => { const sync = () => setOn(houseSoundsOn()); window.addEventListener('bytelight:house-sounds', sync); return () => window.removeEventListener('bytelight:house-sounds', sync); }, []);
  return <button type="button" className={className} aria-pressed={on} aria-label={on ? 'Turn house sounds off' : 'Turn house sounds on'} title={on ? 'Sounds on' : 'Sounds off'} onClick={() => setHouseSounds(!on)}>
    {on ? <Volume2 size={18} /> : <VolumeX size={18} />}
  </button>;
}
