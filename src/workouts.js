export const STORAGE = 'liftlog_workouts_v3';
export const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
export const dayKey = (d = new Date()) => {
  const date = new Date(d);
  return date.getFullYear() + '-' + String(date.getMonth()+1).padStart(2,'0') + '-' + String(date.getDate()).padStart(2,'0');
};
export const dateAgo = (days) => { const d = new Date(); d.setDate(d.getDate()-days); return dayKey(d); };
export const prettyDate = (d, opts = { month:'short', day:'numeric' }) => new Date(d + (d.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('en-US', opts);
export const TYPES = ['Circuit', 'Intervals', 'Strength'];
export const block = (exercise = '', minutes = 5, reps = 0, weight = 0) => ({ exercise, minutes, reps, weight, sets: 1 });
export function sampleWorkouts() {
  const rows = [
    [1,'Full-body engine','Circuit',35,7,['Row','Wall balls','Burpees','Box jumps','Kettlebell swings']],
    [3,'Lower body intervals','Intervals',20,1,['Squat','Pull-up','Bench press','Deadlift']],
    [5,'Tempo strength','Strength',42,1,['Back squat','Romanian deadlift','Lunges']],
    [8,'Metcon 5 × 6','Circuit',30,6,['Row','Thrusters','Burpees','Box jumps','Sit-ups']],
    [10,'Upper body density','Intervals',25,1,['Bench press','Pull-up','Shoulder press','Row','Dips']],
    [12,'Strength session','Strength',40,1,['Deadlift','Back squat','Bench press']],
    [15,'Mixed modal circuit','Circuit',28,7,['Bike','Burpees','Kettlebell swings','Row']],
    [18,'Leg day intervals','Intervals',20,1,['Squat','Pull-up','Bench press','Deadlift']],
    [21,'Barbell strength','Strength',38,1,['Back squat','Bench press','Deadlift']],
    [23,'Conditioning rounds','Circuit',30,6,['Row','Wall balls','Burpees','Box jumps','Sit-ups']],
    [26,'Upper body strength','Strength',35,1,['Bench press','Pull-up','Row']],
    [29,'Engine builder','Circuit',25,5,['Bike','Burpees','Row','Lunges','Sit-ups']],
    [33,'Lower body density','Intervals',20,1,['Squat','Pull-up','Bench press','Deadlift']],
    [36,'Full-body strength','Strength',32,1,['Back squat','Bench press','Deadlift']],
    [40,'Aerobic circuit','Circuit',25,5,['Row','Wall balls','Burpees','Box jumps','Sit-ups']],
    [44,'Barbell strength','Strength',30,1,['Back squat','Bench press','Deadlift']],
    [48,'Conditioning rounds','Circuit',20,4,['Bike','Burpees','Row','Lunges','Sit-ups']],
    [54,'Strength session','Strength',28,1,['Deadlift','Back squat','Bench press']],
  ];
  return rows.map(([ago,title,type,minutes,rounds,names], i) => ({
    id:'sample-'+i, date:dateAgo(ago), title, type, minutes, rounds, sample:true,
    blocks:names.map(n => block(n, type === 'Intervals' ? minutes/names.length : 0, type === 'Strength' ? 8 : 0, type === 'Strength' ? 95 : 0)),
    notes:'', source:'Sample'
  }));
}
export function loadWorkouts() {
  try {
    const raw = localStorage.getItem(STORAGE);
    if(raw !== null) return JSON.parse(raw);
    const legacy=JSON.parse(localStorage.getItem('liftlog_v2') || '[]');
    if(legacy.length) {
      const names=JSON.parse(localStorage.getItem('liftlog_exercises_v1') || '[]');
      const migrated=legacy.map(s=>({
        id:'legacy-'+s.id,date:dayKey(s.date),title:names.find(e=>e.id===s.exerciseId)?.name || s.exerciseId.replace(/_/g,' '),
        type:'Strength',minutes:0,rounds:1,blocks:[{exercise:names.find(e=>e.id===s.exerciseId)?.name || s.exerciseId.replace(/_/g,' '),
          minutes:0,reps:Number(s.reps)||0,sets:Number(s.sets)||1,weight:Number(s.weight)||0}],
        notes:[s.notes,'Migrated from the previous log. Duration was not recorded.'].filter(Boolean).join(' '),source:'Previous log'
      }));
      saveWorkouts(migrated);
      return migrated;
    }
    return sampleWorkouts();
  }
  catch { return sampleWorkouts(); }
}
export function saveWorkouts(rows) { localStorage.setItem(STORAGE, JSON.stringify(rows)); }
export function parseDescription(text) {
  const lower = text.toLowerCase();
  const duration = lower.match(/(\d+(?:\.\d+)?)\s*(?:min(?:ute)?s?|m\b)/);
  const roundsMatch = lower.match(/(?:repeat(?:ed)?\s*(?:for\s*)?|)(\d+)\s*(?:rounds?|times)/);
  const blockMatch = lower.match(/(\d+)\s*(?:min(?:ute)?s?|m\b)\s*(?:each|per|on)/);
  const type = /circuit|rounds?|crossfit/.test(lower) ? 'Circuit' : /interval|timer|minutes? (?:of|each)|then/.test(lower) ? 'Intervals' : 'Strength';
  const known = ['romanian deadlift','back squat','front squat','bench press','shoulder press','pull-up','pullups','pull ups','deadlift','squat','burpees','wall balls','box jumps','kettlebell swings','row','bike','thrusters','sit-ups','lunges','dips'];
  const found = [];
  const occupied = [];
  for (const name of known) {
    let index = lower.indexOf(name);
    while (index >= 0 && occupied.some(([a,b]) => index >= a && index < b)) index = lower.indexOf(name,index+1);
    if (index >= 0) { occupied.push([index,index+name.length]); found.push([index,name]); }
  }
  found.sort((a,b) => a[0]-b[0]);
  const names = found.map(([,name]) => name === 'pullups' || name === 'pull ups' ? 'Pull-up' : name.replace(/\b\w/g,c => c.toUpperCase()));
  const rounds=Number(roundsMatch?.[1] || 1);
  const minutes = Number(duration?.[1] || 0) * (type==='Circuit' && /repeat/.test(lower) ? rounds : 1);
  return { id:uid(), date:dayKey(), title:type === 'Circuit' ? 'Training circuit' : type === 'Intervals' ? 'Timed intervals' : 'Strength session',
    type, minutes, rounds, blocks:names.map(n => block(n, Number(blockMatch?.[1] || (type === 'Intervals' && names.length ? Math.round(minutes/names.length) : 0)))), notes:text, source:'Manual' };
}
export function validateWorkout(w) {
  if (!w.title?.trim()) return 'Add a workout name.';
  if (!w.date || !/^\d{4}-\d{2}-\d{2}$/.test(w.date)) return 'Choose a date.';
  if (!(Number(w.minutes) > 0)) return 'Enter a duration greater than zero.';
  if (!(Number(w.rounds) >= 1)) return 'Rounds must be at least one.';
  if (!w.blocks?.length || w.blocks.some(b => !b.exercise.trim())) return 'Name each exercise.';
  if (w.blocks.some(b => [b.minutes,b.reps,b.weight,b.sets].some(v => !Number.isFinite(Number(v)) || Number(v)<0))) return 'Exercise values must be non-negative numbers.';
  return '';
}
export function weekSeries(rows, count = 8) {
  return Array.from({length:count}, (_,i) => {
    const end = dateAgo((count-1-i)*7);
    const start = dateAgo((count-i)*7-1);
    const group = rows.filter(w => w.date >= start && w.date <= end);
    return { label:prettyDate(start), start, end, minutes:group.reduce((s,w)=>s+Number(w.minutes),0), count:group.length };
  });
}
