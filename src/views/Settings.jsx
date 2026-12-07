import { useEffect, useState } from 'preact/hooks';
import { getSettings, setSetting, exportBackup, importBackup } from '../db.js';
import { num } from '../lib/util.js';

export function SettingsTab() {
  const [s, setS] = useState(null);
  const [usage, setUsage] = useState(null);
  const [persisted, setPersisted] = useState(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    getSettings().then(setS);
    navigator.storage?.estimate?.().then(setUsage);
    navigator.storage?.persisted?.().then(setPersisted);
  }, []);
  if (!s) return null;
  const field = (key, label, unit) => (
    <div class="list-item">
      <span class="grow">{label}</span>
      <input class="field" inputMode="numeric" style={{ width: 90, textAlign: 'right' }} value={s[key]}
        onInput={(e) => { const v = num(e.target.value); setS({ ...s, [key]: e.target.value }); setSetting(key, v); }} />
      <span class="muted small" style={{ width: 30 }}>{unit}</span>
    </div>
  );
  const doExport = async () => {
    const data = await exportBackup();
    const file = new File([JSON.stringify(data)], `lift-backup-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Lift backup' }); return; } catch { /* cancelled */ }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  };
  const doImport = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!confirm('Restoring replaces everything currently in the app with the backup. Continue?')) return;
    try { await importBackup(JSON.parse(await f.text())); setMsg('Backup restored.'); getSettings().then(setS); }
    catch (ex) { setMsg('Restore failed: ' + ex.message); }
  };
  return (
    <div class="screen">
      <div class="title">Settings</div>
      <h2>Daily goals</h2>
      <div class="card" style={{ padding: '0 14px' }}>
        {field('kcalGoal', 'Calories', 'kcal')}
        {field('proteinGoal', 'Protein', 'g')}
        {field('carbsGoal', 'Carbs', 'g')}
        {field('fatGoal', 'Fat', 'g')}
      </div>
      <h2>Workout</h2>
      <div class="card" style={{ padding: '0 14px' }}>{field('restSeconds', 'Rest timer (0 = off)', 's')}</div>
      <h2>Your data</h2>
      <div class="card">
        <p class="small" style={{ marginTop: 0 }}>Everything is stored only on this phone, inside the app. There's no account and no server. Export a backup now and then (save it to Files or iCloud Drive) so you can restore it on a new phone.</p>
        {usage && <p class="small muted">Using {(usage.usage / 1e6).toFixed(1)} MB{persisted != null ? ` · ${persisted ? 'Protected from automatic cleanup' : 'Add to Home Screen to protect storage'}` : ''}</p>}
        <button class="btn block" onClick={doExport}>Export backup</button>
        <label class="btn ghost block" style={{ display: 'block', textAlign: 'center', marginTop: 8 }}>
          Restore from backup<input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={doImport} />
        </label>
        {msg && <p class="small">{msg}</p>}
      </div>
      <h2>Install on iPhone</h2>
      <div class="card small">Open this page in Safari, tap the Share button, then <b>Add to Home Screen</b>. It then opens full screen like a normal app and works offline.</div>
    </div>
  );
}
