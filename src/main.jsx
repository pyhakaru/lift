import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import './style.css';
import { Icon } from './ui.jsx';
import { WorkoutTab } from './views/Workout.jsx';
import { FoodTab } from './views/Food.jsx';
import { BodyTab } from './views/Body.jsx';
import { SettingsTab } from './views/Settings.jsx';
import { StatsTab } from './views/Stats.jsx';

const TABS = [
  { id: 'workout', label: 'Workout', C: WorkoutTab },
  { id: 'food', label: 'Food', C: FoodTab },
  { id: 'stats', label: 'Analytics', C: StatsTab },
  { id: 'body', label: 'Body', C: BodyTab },
  { id: 'more', label: 'Settings', C: SettingsTab },
];

function App() {
  const [tab, setTab] = useState(() => localStorage.getItem('lift.tab') || 'workout');
  const go = (t) => { setTab(t); localStorage.setItem('lift.tab', t); window.scrollTo(0, 0); };
  useEffect(() => {
    const h = (e) => go(e.detail);
    window.addEventListener('lift:tab', h);
    return () => window.removeEventListener('lift:tab', h);
  }, []);
  const Active = TABS.find((t) => t.id === tab)?.C || WorkoutTab;
  return (
    <>
      <div key={tab} class="tab-anim"><Active /></div>
      <nav class="tabbar">
        {TABS.map((t) => (
          <button class={tab === t.id ? 'on' : ''} onClick={() => go(t.id)}><span class="tab-icon"><Icon name={t.id} /></span>{t.label}</button>
        ))}
      </nav>
    </>
  );
}

render(<App />, document.getElementById('app'));

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('./sw.js');
}
// Ask Safari to keep our data even when storage is low.
navigator.storage?.persist?.();
