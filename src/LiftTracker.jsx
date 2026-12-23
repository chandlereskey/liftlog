import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './icons';
import { block, dateAgo, dayKey, loadWorkouts, parseDescription, prettyDate, saveWorkouts, TYPES, uid, validateWorkout, weekSeries } from './workouts';
import { readImport } from './imports';
import './styles.css';

const nav = [
  ['overview','grid','Overview'], ['workouts','list','Workout log'],
  ['progress','chart','Progress'], ['sync','link','Data & sync']
];
const sorted = rows => [...rows].sort((a,b)=>b.date.localeCompare(a.date));
const emptyWorkout = () => ({id:uid(),date:dayKey(),title:'',type:'Circuit',minutes:35,rounds:7,
  blocks:[block('',5)],notes:'',source:'Manual'});

function CapacityArt() {
  return <svg className="capacity-art" viewBox="0 0 390 230" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="glow"><stop stopColor="#ff7653" stopOpacity=".2"/><stop offset="1" stopColor="#ff7653" stopOpacity="0"/></radialGradient>
      <linearGradient id="ring" x1="90" y1="200" x2="280" y2="25" gradientUnits="userSpaceOnUse"><stop stopColor="#a34432"/><stop offset=".52" stopColor="#fa694a"/><stop offset="1" stopColor="#ffb092"/></linearGradient>
      <pattern id="dots" width="13" height="13" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".9" fill="#d4d9d9" opacity=".22"/></pattern>
    </defs>
    <rect width="390" height="230" fill="url(#dots)"/>
    <ellipse cx="220" cy="116" rx="155" ry="112" fill="url(#glow)"/>
    <g transform="translate(220 115) rotate(-20)">
      {[92,83,74,65,56].map((r,i)=><circle key={r} r={r} stroke="url(#ring)" strokeWidth={i===0?3:2.5} strokeDasharray={i%2 ? '120 10 75 12 190 15' : '210 12 100 9 180 16'} opacity={1-i*.085}/>)}
      <circle r="45" stroke="#fb795b" strokeOpacity=".35"/>
    </g>
    <path d="M172 117h19l8-16 12 34 13-44 11 35 8-13h20" stroke="#ff9b78" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M79 40h20m-10-10v20M340 182h14m-7-7v14" stroke="#ff8667" strokeOpacity=".65"/>
  </svg>;
}
function TypeIcon({type}) {
  return <span className={'type-icon '+type.toLowerCase()}><Icon name={type==='Circuit'?'bolt':type==='Intervals'?'clock':'dumbbell'} size={19}/></span>;
}
function StatCard({icon,label,value,unit,detail,tone}) {
  return <div className="stat-card"><div className="stat-top"><span className={'stat-icon '+tone}><Icon name={icon} size={19}/></span><span>{label}</span></div>
    <div className="stat-value">{value}<span>{unit}</span></div><div className="stat-detail">{detail}</div></div>;
}
function VolumeChart({rows, count=8}) {
  const series=weekSeries(rows,count);
  const max=Math.max(60,Math.ceil(Math.max(...series.map(s=>s.minutes))/60)*60);
  return <div className="chart-wrap">
    <div className="chart-y">{[1,.75,.5,.25,0].map(n=><span key={n}>{Math.round(max*n)}</span>)}</div>
    <div className="chart-area"><div className="chart-grid">{[0,1,2,3,4].map(n=><i key={n}/>)}</div>
      <div className="bars">{series.map((s,i)=><div className="bar-column" key={s.start}>
        <div className="bar-track"><div className={'bar '+(i===series.length-1?'current':'')} style={{height:(s.minutes/max*100)+'%'}} title={s.minutes+' min · week of '+s.label}/></div>
        <span>{s.label}</span></div>)}</div>
    </div>
  </div>;
}
function Recent({rows,onSelect,limit=4}) {
  if(!rows.length) return <div className="empty">No workouts yet. Log a session to see it here.</div>;
  return <div className="recent-list">{sorted(rows).slice(0,limit).map(w=><button className="recent-row" key={w.id} onClick={()=>onSelect(w)}>
    <TypeIcon type={w.type}/><span className="recent-info"><strong>{w.title}</strong><small>{prettyDate(w.date)} · {w.type}</small></span>
    <span className="recent-time">{w.minutes} <small>min</small></span><Icon name="chevron" size={15} className="muted"/>
  </button>)}</div>;
}
function Dashboard({rows,go,onSelect}) {
  const recent=rows.filter(w=>w.date>=dateAgo(6) && w.date<=dayKey());
  const prior=rows.filter(w=>w.date>=dateAgo(13) && w.date<dateAgo(6));
  const minutes=recent.reduce((a,w)=>a+Number(w.minutes),0);
  const old=prior.reduce((a,w)=>a+Number(w.minutes),0);
  const change=old ? Math.round((minutes-old)/old*100) : null;
  const days=new Set(rows.map(w=>w.date)); let streak=0;
  let offset=days.has(dayKey())?0:1;
  while(days.has(dateAgo(offset))) {streak++;offset++;}
  const rounds=recent.reduce((a,w)=>a+(w.type==='Circuit'?Number(w.rounds):0),0);
  const [period,setPeriod]=useState('8 weeks');
  return <>
    <div className="capacity-hero">
      <CapacityArt/>
      <div className="hero-content"><div className="hero-label"><span/> WORK CAPACITY</div>
        <div className="hero-value">{Math.round(minutes)} <span>min</span></div>
        <div className="hero-caption"><span className="change"><Icon name="activity" size={14}/>{change===null?'New baseline':(change>0?'+':'')+change+'%'}</span>
          <span>training time in the last 7 days</span></div>
      </div>
    </div>
    <div className="stats-grid">
      <StatCard icon="list" label="Workouts" value={recent.length} unit="sessions" detail="In the last 7 days" tone="peach"/>
      <StatCard icon="layers" label="Circuit rounds" value={rounds} unit="rounds" detail="In the last 7 days" tone="blue"/>
      <StatCard icon="flame" label="Training streak" value={streak} unit={streak===1?'day':'days'} detail="Consecutive training days" tone="gold"/>
    </div>
    <div className="dashboard-grid">
      <section className="panel chart-panel"><div className="panel-head"><div><h2>Training volume</h2><p>Minutes trained per week</p></div>
        <select aria-label="Chart period" value={period} onChange={e=>setPeriod(e.target.value)}><option>8 weeks</option><option>4 weeks</option></select></div>
        <VolumeChart rows={rows} count={period==='8 weeks'?8:4}/>
      </section>
      <section className="panel recent-panel"><div className="panel-head"><div><h2>Recent workouts</h2><p>Your latest sessions</p></div></div>
        <Recent rows={rows} onSelect={onSelect}/>
        <button className="text-link" onClick={()=>go('workouts')}>View workout log <Icon name="arrow" size={16}/></button>
      </section>
    </div>
  </>;
}
function Modal({title,subtitle,onClose,children,wide=false}) {
  useEffect(()=>{
    const handler=e=>{if(e.key==='Escape') onClose();};
    window.addEventListener('keydown',handler); return ()=>window.removeEventListener('keydown',handler);
  },[onClose]);
  return <div className="overlay" onMouseDown={e=>{if(e.target===e.currentTarget) onClose();}}>
    <section className="modal" role="dialog" aria-modal="true" aria-label={title} style={{maxWidth:wide?720:510}}>
      <div className="modal-head"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x"/></button></div>
      {children}
    </section>
  </div>;
}
function WorkoutEditor({initial,onClose,onSave}) {
  const [w,setW]=useState(()=>initial?structuredClone(initial):emptyWorkout());
  const [description,setDescription]=useState('');
  const [error,setError]=useState('');
  const [listening,setListening]=useState(false);
  const recognition=useRef(null);
  useEffect(()=>()=>recognition.current?.stop(),[]);
  const update=(key,value)=>setW(old=>({...old,[key]:value}));
  const updateBlock=(i,key,value)=>setW(old=>({...old,blocks:old.blocks.map((b,j)=>i===j?{...b,[key]:value}:b)}));
  function dictate() {
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!Speech) {setError('Voice input is unavailable in this browser. Type your description instead.');return;}
    if(listening) {recognition.current?.stop();return;}
    const r=new Speech(); recognition.current=r; r.lang='en-US'; r.interimResults=false;
    r.onresult=e=>setDescription(old=>(old+' '+e.results[0][0].transcript).trim());
    r.onend=()=>setListening(false); r.onerror=()=>{setListening(false);setError('Voice input could not start. Check microphone permission or type instead.');};
    try {r.start();setListening(true);} catch {setError('Voice input could not start.');}
  }
  async function translate() {
    if(!description.trim()) return;
    const parsed=parseDescription(description);
    // The optional local service validates and normalizes the same schema with Pydantic.
    try {
      const res=await fetch('/api/parse',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:description}),signal:AbortSignal.timeout(1800)});
      if(res.ok && res.headers.get('content-type')?.includes('application/json')) {
        const result=await res.json();
        if(result.blocks?.length) Object.assign(parsed,result);
      }
    } catch { /* Browser parsing remains available without the local service. */ }
    setW(old=>({...old,...parsed,id:old.id,date:old.date,source:old.source})); setError(''); setDescription('');
  }
  function submit(e) {
    e.preventDefault(); const normalized={...w,title:w.title.trim(),minutes:Number(w.minutes),rounds:Number(w.rounds),
      blocks:w.blocks.map(b=>({...b,exercise:b.exercise.trim(),minutes:Number(b.minutes),reps:Number(b.reps),weight:Number(b.weight),sets:Number(b.sets)}))};
    const problem=validateWorkout(normalized); if(problem){setError(problem);return;} onSave(normalized);
  }
  return <Modal title={initial?'Edit workout':'Log a workout'} subtitle="Capture your session and its timed blocks." onClose={onClose} wide>
    <form onSubmit={submit} className="editor">
      <div className="voice-box"><div className="voice-title"><Icon name="mic" size={18}/><strong>Describe your workout</strong></div>
        <textarea placeholder="5 exercises in 5 minutes, repeat for 7 rounds. Row, wall balls, burpees…" value={description} onChange={e=>setDescription(e.target.value)} rows={2}/>
        <div className="voice-actions"><button type="button" className="secondary small" onClick={dictate}><Icon name="mic" size={15}/>{listening?'Stop listening':'Dictate'}</button>
          <button type="button" className="secondary small" disabled={!description.trim()} onClick={translate}>Convert to fields <Icon name="arrow" size={15}/></button></div>
      </div>
      <div className="form-grid"><label>Workout name<input value={w.title} onChange={e=>update('title',e.target.value)} placeholder="e.g. Full-body engine"/></label>
        <label>Date<input type="date" value={w.date} onChange={e=>update('date',e.target.value)}/></label></div>
      <div className="form-grid three"><label>Workout type<select value={w.type} onChange={e=>update('type',e.target.value)}>{TYPES.map(t=><option key={t}>{t}</option>)}</select></label>
        <label>Total minutes<input type="number" min=".01" step="any" value={w.minutes} onChange={e=>update('minutes',e.target.value)}/></label>
        <label>Rounds<input type="number" min="1" step="1" value={w.rounds} onChange={e=>update('rounds',e.target.value)}/></label></div>
      <div className="block-head"><strong>Exercise blocks</strong><button type="button" className="text-link" onClick={()=>update('blocks',[...w.blocks,block()])}><Icon name="plus" size={16}/> Add block</button></div>
      {w.blocks.map((b,i)=><div className="block-row" key={i}>
        <label>Exercise<input value={b.exercise} placeholder="Exercise name" onChange={e=>updateBlock(i,'exercise',e.target.value)}/></label>
        {['minutes','reps','weight','sets'].map(k=><label key={k}>{k==='weight'?'Weight (lb)':k}<input type="number" min="0" step="any" value={b[k]} onChange={e=>updateBlock(i,k,e.target.value)}/></label>)}
        <button type="button" className="icon-btn" aria-label="Remove block" disabled={w.blocks.length===1} onClick={()=>update('blocks',w.blocks.filter((_,j)=>i!==j))}><Icon name="x" size={16}/></button>
      </div>)}
      <label>Notes<textarea rows={2} value={w.notes} onChange={e=>update('notes',e.target.value)} placeholder="How did it feel?"/></label>
      {error&&<div className="error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" type="submit"><Icon name="check" size={18}/> Save workout</button></div>
    </form>
  </Modal>;
}

function SyncPage({rows,onImport,onExport,onClearSamples,notify}) {
  const input=useRef(null);
  const [busy,setBusy]=useState(false);
  const [service,setService]=useState(null);
  async function checkInbox() {
    setBusy(true);
    try {
      const res=await fetch('/api/inbox',{signal:AbortSignal.timeout(3000)});
      if(!res.ok || !res.headers.get('content-type')?.includes('application/json')) throw new Error();
      const data=await res.json(); setService(true);
      if(data.workouts?.length) onImport(data.workouts,data.receipt);
      else notify('Import inbox is empty.');
    } catch {setService(false);notify('Local import service is unavailable. You can still upload a file.');}
    finally {setBusy(false);}
  }
  async function upload(e) {
    const file=e.target.files?.[0]; e.target.value=''; if(!file) return;
    setBusy(true);
    try {onImport(await readImport(file));} catch(err) {notify(err.message||'Could not read file.');}
    finally {setBusy(false);}
  }
  return <div className="sync-grid">
    <section className="panel sync-card"><span className="stat-icon peach"><Icon name="upload"/></span>
      <h2>Import Zepp data</h2><p>Upload a Zepp export ZIP, CSV, or JSON file. Review detected workouts before adding them to your log.</p>
      <input ref={input} type="file" accept=".zip,.csv,.json" hidden onChange={upload}/>
      <button className="primary" disabled={busy} onClick={()=>input.current?.click()}><Icon name="upload" size={17}/> Choose file</button>
      <div className="help-text">In Zepp, look under Profile → Settings → Personal information security and privacy → Export data. Extract password-protected archives first.</div>
    </section>
    <section className="panel sync-card"><span className="stat-icon blue"><Icon name="link"/></span>
      <h2>Automatic imports</h2><p>Check the local import inbox on demand. The optional Python service also checks its configured folder daily.</p>
      <div className="status-pill"><span/> {service===true?'Local service connected':service===false?'Local service offline':'Local service optional'}</div>
      <button className="secondary" disabled={busy} onClick={checkInbox}><Icon name="activity" size={17}/> Check inbox</button>
      <div className="help-text">Direct Zepp sync requires approved partner access. <a href="https://devopen.zepp.com/docs/getting-started/partner-onboarding" target="_blank" rel="noreferrer">Read partner requirements ↗</a></div>
    </section>
    <section className="panel sync-card"><span className="stat-icon gold"><Icon name="download"/></span><h2>Workout backup</h2>
      <p>Download your workout history as JSON to keep a copy of your local data.</p><button className="secondary" onClick={onExport}>Download backup</button>
      {rows.some(w=>w.sample)&&<button className="text-link" onClick={onClearSamples}>Clear sample workouts</button>}
    </section>
  </div>;
}
function Progress({rows}) {
  const exercises=useMemo(()=>{
    const map=new Map();
    for(const w of rows) for(const b of w.blocks) if(Number(b.weight)>0) {
      const key=b.exercise.toLowerCase();
      if(!map.has(key)) map.set(key,{name:b.exercise,entries:[]});
      map.get(key).entries.push({date:w.date,weight:Number(b.weight)});
    }
    return [...map.values()].map(x=>({...x,entries:x.entries.sort((a,b)=>a.date.localeCompare(b.date))}));
  },[rows]);
  return <div className="progress-page"><section className="panel chart-panel"><div className="panel-head"><div><h2>Training volume</h2><p>Minutes trained over the last 8 weeks</p></div></div><VolumeChart rows={rows}/></section>
    <section className="panel"><div className="panel-head"><div><h2>Strength records</h2><p>Heaviest logged weight by exercise</p></div></div>
      {exercises.length?exercises.map(x=><div className="record-row" key={x.name}><TypeIcon type="Strength"/><strong>{x.name}</strong><span>{Math.max(...x.entries.map(e=>e.weight))} lb PR</span></div>):<div className="empty">Log weights to track strength records.</div>}
    </section></div>;
}
export default function LiftTracker() {
  const [rows,setRows]=useState(loadWorkouts);
  const [page,setPage]=useState('overview');
  const [editor,setEditor]=useState(null);
  const [pending,setPending]=useState(null);
  const [detail,setDetail]=useState(null);
  const [toast,setToast]=useState('');
  const timer=useRef(null);
  const [filter,setFilter]=useState('All types');
  function notify(message) {setToast(message);clearTimeout(timer.current);timer.current=setTimeout(()=>setToast(''),4000);}
  useEffect(()=>()=>clearTimeout(timer.current),[]);
  function persist(next) {saveWorkouts(next);setRows(next);}
  function save(w) {
    const exists=rows.some(r=>r.id===w.id);
    persist(exists?rows.map(r=>r.id===w.id?w:r):[w,...rows]);
    setEditor(null);setDetail(null);notify(exists?'Workout updated.':'Workout saved.');
  }
  function clearSamples() {persist(rows.filter(w=>!w.sample));notify('Sample workouts cleared.');}
  function exportBackup() {
    const url=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='liftlog-'+dayKey()+'.json';a.click();URL.revokeObjectURL(url);
  }
  function importRows(incoming,receipt) {
    const existing=new Set(rows.map(w=>w.importKey||[w.date,w.title,w.minutes].join('|')));
    const unique=incoming.filter(w=>!existing.has(w.importKey||[w.date,w.title,w.minutes].join('|')));
    setPending({rows:unique,receipt,excluded:[]});
  }
  async function confirmImport() {
    if(!pending) return;
    const selected=pending.rows.filter(w=>!pending.excluded.includes(w.id));
    persist([...selected,...rows]);
    if(pending.receipt) {
      try {await fetch('/api/inbox/ack',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({receipt:selected.map(w=>w.importKey).filter(Boolean)})});} catch {}
    }
    notify(selected.length+' workouts imported.');setPending(null);
  }
  const title=nav.find(n=>n[0]===page)?.[2];
  const subtitles={overview:'Your training at a glance.',workouts:'Review and manage your training sessions.',progress:'See how your training is developing.',sync:'Bring your workout data together.'};
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Icon name="activity" size={25}/></div><span>LiftLog<span className="brand-dot">.</span></span></div>
      <div className="nav-label">WORKSPACE</div>
      <nav>{nav.map(([key,icon,label])=><button key={key} className={'nav-item '+(page===key?'selected':'')} onClick={()=>setPage(key)}><Icon name={icon} size={20}/><span>{label}</span></button>)}</nav>
      <div className="sidebar-bottom">
        {rows.some(w=>w.sample)&&<div className="sample-note"><span>Sample data is visible</span><button onClick={clearSamples}>Clear samples</button></div>}
        <div className="profile"><div className="avatar">LL</div><div><strong>Personal workspace</strong><small>Training journal</small></div></div>
      </div>
    </aside>
    <main className="main">
      <header className="topbar"><div className="crumb">Workspace <Icon name="chevron" size={14}/> <strong>{title}</strong></div>
        <div className="top-date"><Icon name="calendar" size={16}/>{prettyDate(dayKey(),{weekday:'short',month:'short',day:'numeric'})}</div></header>
      <div className="content">
        <div className="page-head"><div><div className="eyebrow"><span/> TRAINING JOURNAL</div>
          <h1>{page==='overview'?'Training dashboard':title}</h1><p>{subtitles[page]}</p></div>
          <button className="primary" onClick={()=>setEditor({})}><Icon name="plus" size={19}/> Log workout</button></div>
        {page==='overview'&&<Dashboard rows={rows} go={setPage} onSelect={setDetail}/>}
        {page==='workouts'&&<section className="panel"><div className="panel-head"><div><h2>All workouts</h2><p>{rows.length} sessions</p></div>
          <select aria-label="Filter workout type" value={filter} onChange={e=>setFilter(e.target.value)}>{['All types',...TYPES].map(t=><option key={t}>{t}</option>)}</select></div>
          <Recent rows={rows.filter(w=>filter==='All types'||w.type===filter)} onSelect={setDetail} limit={rows.length}/>
        </section>}
        {page==='progress'&&<Progress rows={rows}/>}
        {page==='sync'&&<SyncPage rows={rows} onImport={importRows} onExport={exportBackup} onClearSamples={clearSamples} notify={notify}/>}
      </div>
    </main>
    {editor&&<WorkoutEditor initial={editor.id?editor:null} onClose={()=>setEditor(null)} onSave={save}/>}
    {detail&&<Modal title={detail.title} subtitle={prettyDate(detail.date)+' · '+detail.type} onClose={()=>setDetail(null)}>
      <div className="detail-summary"><span><Icon name="clock" size={17}/> {detail.minutes} min</span><span><Icon name="layers" size={17}/> {detail.rounds} rounds</span></div>
      <div className="detail-blocks">{detail.blocks.map((b,i)=><div className="record-row" key={i}><strong>{b.exercise}</strong><span>{[b.minutes?b.minutes+' min':'',b.sets&&b.reps?b.sets+' × '+b.reps:'',b.weight?b.weight+' lb':''].filter(Boolean).join(' · ')}</span></div>)}</div>
      {detail.notes&&<p className="help-text">{detail.notes}</p>}
      <div className="modal-actions"><button className="secondary danger" onClick={()=>{if(window.confirm('Delete this workout?')){persist(rows.filter(w=>w.id!==detail.id));setDetail(null);notify('Workout deleted.');}}}>Delete</button>
        <button className="primary" onClick={()=>{setEditor(detail);setDetail(null);}}>Edit workout</button></div>
    </Modal>}
    {pending&&<Modal title="Review imported workouts" subtitle="Only new workouts will be added." onClose={()=>setPending(null)} wide>
      <div className="import-list">{pending.rows.length?pending.rows.map(w=><label className="import-row" key={w.id}><input type="checkbox" checked={!pending.excluded.includes(w.id)} onChange={()=>setPending(p=>({...p,excluded:p.excluded.includes(w.id)?p.excluded.filter(id=>id!==w.id):[...p.excluded,w.id]}))}/>
        <span><strong>{w.title}</strong><small>{prettyDate(w.date)} · {w.minutes} min</small></span></label>):<div className="empty">No new workouts to import.</div>}</div>
      <div className="modal-actions"><button className="secondary" onClick={()=>setPending(null)}>Cancel</button><button className="primary" disabled={pending.rows.length===pending.excluded.length} onClick={confirmImport}>Import {pending.rows.length-pending.excluded.length} workouts</button></div>
    </Modal>}
    {toast&&<div className="toast" role="status">{toast}</div>}
  </div>;
}
