import { useEffect, useState } from 'preact/hooks';
import { getSettings, setSetting, exportBackup, importBackup } from '../db.js';
import { num } from '../lib/util.js';
import { db } from '../db.js';
import { ACTIVITY, GOALS, recommend } from '../lib/goals.js';
import { t, lang, setLang } from '../i18n.js';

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
      try { await navigator.share({ files: [file], title: t('Lift backup') }); return; } catch { /* cancelled */ }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  };
  const doImport = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!confirm(t('Restoring replaces everything currently in the app with the backup. Continue?'))) return;
    try { await importBackup(JSON.parse(await f.text())); setMsg(t('Backup restored.')); getSettings().then(setS); }
    catch (ex) { setMsg(t('Restore failed:') + ' ' + ex.message); }
  };
  return (
    <div class="screen">
      <div class="title">{t('Settings')}</div>
      <LanguageSwitch />
      <GoalCalculator s={s} onApply={(r) => {
        const next = { ...s, kcalGoal: r.kcal, proteinGoal: r.protein, carbsGoal: r.carbs, fatGoal: r.fat };
        setS(next);
        ['kcalGoal', 'proteinGoal', 'carbsGoal', 'fatGoal'].forEach((k) => setSetting(k, next[k]));
      }} />
      <h2>{t('Daily goals')}</h2>
      <div class="card" style={{ padding: '0 14px' }}>
        {field('kcalGoal', t('Calories'), 'kcal')}
        {field('proteinGoal', t('Protein'), 'g')}
        {field('carbsGoal', t('Carbs'), 'g')}
        {field('fatGoal', t('Fat'), 'g')}
      </div>
      <h2>{t('Workout')}</h2>
      <div class="card" style={{ padding: '0 14px' }}>{field('restSeconds', t('Rest timer (0 = off)'), 's')}</div>
      <h2>{t('Your data')}</h2>
      <div class="card">
        <p class="small" style={{ marginTop: 0 }}>{t("Everything is stored only on this phone, inside the app. There's no account and no server. Export a backup now and then (save it to Files or iCloud Drive) so you can restore it on a new phone.")}</p>
        {usage && <p class="small muted">{t('Using {mb} MB', { mb: (usage.usage / 1e6).toFixed(1) })}{persisted != null ? ` · ${persisted ? t('Protected from automatic cleanup') : t('Add to Home Screen to protect storage')}` : ''}</p>}
        <button class="btn block" onClick={doExport}>{t('Export backup')}</button>
        <label class="btn ghost block" style={{ display: 'block', textAlign: 'center', marginTop: 8 }}>
          {t('Restore from backup')}<input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={doImport} />
        </label>
        {msg && <p class="small">{msg}</p>}
      </div>
      <h2>{t('Install on iPhone')}</h2>
      <div class="card small">{t('Open this page in Safari, tap the Share button, then Add to Home Screen. It then opens full screen like a normal app and works offline.')}</div>
    </div>
  );
}

function GoalCalculator({ s, onApply }) {
  const [p, setP] = useState({ sex: s.sex || 'male', age: s.age || '', heightCm: s.heightCm || '', activity: s.activity || '1.55', goal: s.goal || 'maintain' });
  const [weight, setWeight] = useState(null);
  const [applied, setApplied] = useState(false);
  useEffect(() => { db.bodyweight.orderBy('date').last().then((w) => setWeight(w?.kg ?? null)); }, []);
  const [manualKg, setManualKg] = useState('');
  const weightKg = weight ?? num(manualKg);
  const u = (k, v) => { setP({ ...p, [k]: v }); setSetting(k, v); setApplied(false); };
  const r = recommend({ ...p, age: num(p.age), heightCm: num(p.heightCm), weightKg });
  const same = r && r.kcal === s.kcalGoal && r.protein === s.proteinGoal && r.carbs === s.carbsGoal && r.fat === s.fatGoal;
  return (
    <>
      <h2>{t('Recommended goals')}</h2>
      <div class="card">
        <div class="seg">
          {Object.entries(GOALS).map(([k, g]) => <button class={p.goal === k ? 'on' : ''} onClick={() => u('goal', k)}>{t(g.label)}</button>)}
        </div>
        <p class="small muted" style={{ margin: '8px 0 12px' }}>{t(GOALS[p.goal].blurb)}</p>
        <div class="seg" style={{ marginBottom: 10 }}>
          {[['male', t('Male')], ['female', t('Female')]].map(([k, l]) => <button class={p.sex === k ? 'on' : ''} onClick={() => u('sex', k)}>{l}</button>)}
        </div>
        <div class="row">
          <label class="grow small muted">{t('Age')}<input class="field" inputMode="numeric" value={p.age} onInput={(e) => u('age', e.target.value)} placeholder="25" /></label>
          <label class="grow small muted">{t('Height (cm)')}<input class="field" inputMode="numeric" value={p.heightCm} onInput={(e) => u('heightCm', e.target.value)} placeholder="180" /></label>
          <label class="grow small muted">{t('Weight (kg)')}
            {weight != null ? <div class="field" style={{ opacity: 0.8 }}>{weight}</div> : <input class="field" inputMode="decimal" value={manualKg} onInput={(e) => setManualKg(e.target.value)} placeholder="80" />}
          </label>
        </div>
        {weight != null && <p class="small muted" style={{ margin: '4px 0 0' }}>{t('Weight is your latest entry in the Body tab.')}</p>}
        <div class="small muted" style={{ margin: '12px 0 6px' }}>{t('Activity')}</div>
        {ACTIVITY.map(([v, l, d]) => (
          <button class={'option ' + (p.activity === v ? 'on' : '')} onClick={() => u('activity', v)}><b>{t(l)}</b><span class="small muted">{t(d)}</span></button>
        ))}
        {r ? (
          <div class="reco">
            <div class="reco-kcal"><b>{r.kcal}</b><span>{t('kcal a day')}</span></div>
            <div class="reco-macros">
              <div><b style={{ color: 'var(--p)' }}>{r.protein} g</b><span>{t('protein')}</span></div>
              <div><b style={{ color: 'var(--c)' }}>{r.carbs} g</b><span>{t('carbs')}</span></div>
              <div><b style={{ color: 'var(--f)' }}>{r.fat} g</b><span>{t('fat')}</span></div>
            </div>
            <p class="small muted" style={{ margin: '8px 0' }}>{t("Maintenance is about {kcal} kcal. These are starting points: if your weight isn't moving as planned after 2 to 3 weeks, change calories by 100 to 200.", { kcal: r.tdee })}</p>
            <button class="btn block" disabled={same} onClick={() => { onApply(r); setApplied(true); }}>{same ? '✓ ' + t('These are your goals') : t('Use these as my daily goals')}</button>
            {applied && <p class="small" style={{ color: 'var(--good)', textAlign: 'center', margin: '6px 0 0' }}>{t('Saved. The Food tab now uses these goals.')}</p>}
          </div>
        ) : <p class="small muted">{t('Enter your age, height and weight to see recommendations.')}</p>}
      </div>
    </>
  );
}

// One button to switch the whole app between English and Estonian.
function LanguageSwitch() {
  return (
    <div class="card row between">
      <span>🌐 {t('Language')}</span>
      <div class="seg" style={{ width: 'auto', minWidth: 170 }}>
        <button class={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>English</button>
        <button class={lang === 'et' ? 'on' : ''} onClick={() => setLang('et')}>Eesti</button>
      </div>
    </div>
  );
}
