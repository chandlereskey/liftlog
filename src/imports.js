import { block, dayKey, uid } from './workouts';

function csvRows(text) {
  const rows = []; let row = [], field = '', quoted = false;
  for (let i=0;i<text.length;i++) {
    const c=text[i];
    if (c === '"') {
      if (quoted && text[i+1] === '"') { field+='"'; i++; } else quoted=!quoted;
    } else if (c === ',' && !quoted) { row.push(field); field=''; }
    else if ((c === '\n' || c === '\r') && !quoted) {
      if(c==='\r' && text[i+1]==='\n') i++;
      row.push(field); if(row.some(Boolean)) rows.push(row); row=[]; field='';
    } else field+=c;
  }
  if (quoted) throw new Error('The CSV contains an unclosed quote.');
  row.push(field); if(row.some(Boolean)) rows.push(row);
  const headers=rows.shift() || [];
  return rows.map(r=>Object.fromEntries(headers.map((h,i)=>[h.trim(),r[i] ?? ''])));
}
// Read the ZIP directory and inflate supported entries locally in the browser.
async function zipFiles(buffer) {
  const view=new DataView(buffer), bytes=new Uint8Array(buffer);
  let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--) {
    if(view.getUint32(i,true)===0x06054b50) { end=i; break; }
  }
  if(end<0) throw new Error('This ZIP archive could not be read.');
  let pos=view.getUint32(end+16,true), total=0; const result=[];
  const decoder=new TextDecoder();
  for(let i=0;i<view.getUint16(end+10,true);i++) {
    if(pos+46>bytes.length || view.getUint32(pos,true)!==0x02014b50) throw new Error('Invalid ZIP directory.');
    const flags=view.getUint16(pos+8,true), method=view.getUint16(pos+10,true);
    const compressed=view.getUint32(pos+20,true), size=view.getUint32(pos+24,true);
    const nameLen=view.getUint16(pos+28,true), extra=view.getUint16(pos+30,true), comment=view.getUint16(pos+32,true);
    const offset=view.getUint32(pos+42,true), name=decoder.decode(bytes.slice(pos+46,pos+46+nameLen));
    pos+=46+nameLen+extra+comment;
    if(!/\.(csv|json)$/i.test(name)) continue;
    if(flags & 1) throw new Error('Encrypted ZIPs are not supported. Extract the archive with the Zepp password and upload the CSV or JSON files.');
    total+=size;
    if(total>40*1024*1024 || offset+30>bytes.length) throw new Error('Archive is too large or invalid.');
    const start=offset+30+view.getUint16(offset+26,true)+view.getUint16(offset+28,true);
    const data=bytes.slice(start,start+compressed);
    let raw;
    if(method===0) raw=data;
    else if(method===8 && typeof DecompressionStream!=='undefined') {
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      raw=new Uint8Array(await new Response(stream).arrayBuffer());
    } else throw new Error('Unsupported ZIP compression. Extract the files first.');
    result.push([name,decoder.decode(raw)]);
  }
  return result;
}
const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g,'');
function recordToWorkout(record, filename) {
  if(!record || typeof record!=='object' || Array.isArray(record)) return null;
  if(Array.isArray(record.blocks) && record.title && record.date && Number(record.minutes)>0) {
    return {...record,id:uid(),minutes:Number(record.minutes),rounds:Number(record.rounds)||1,
      type:['Circuit','Intervals','Strength'].includes(record.type)?record.type:'Strength',
      blocks:record.blocks.filter(b=>b && typeof b.exercise==='string').map(b=>({...block(b.exercise),...b})),
      notes:record.notes||'',source:record.source||'Backup',
      importKey:record.importKey||[record.date,record.title,record.minutes].join('|')};
  }
  const obj=Object.fromEntries(Object.entries(record).map(([k,v])=>[norm(k),v]));
  const pick=(...keys)=>keys.map(k=>obj[k]).find(v=>v!==undefined && v!==null && v!=='');
  const rawDate=pick('starttime','startdate','starttimestamp','timestamp','workoutdate','date');
  let date;
  if(typeof rawDate==='number' || /^\d{10,13}$/.test(String(rawDate))) {
    const n=Number(rawDate); const d=new Date(n<1e12?n*1000:n); if(!isNaN(d)) date=dayKey(d);
  } else if(rawDate) {
    const d=new Date(rawDate);
    if(!isNaN(d)) date=/^\d{4}-\d{2}-\d{2}/.test(String(rawDate))?String(rawDate).slice(0,10):dayKey(d);
  }
  const mins=Number(pick('durationminutes','minutes','durationmin','totalminutes'));
  const secs=Number(pick('durationseconds','durationsec','seconds','elapsedseconds','sporttimes'));
  const minutes=mins>0?mins:secs>0?Math.round(secs/60*100)/100:0;
  if(!date || !minutes) return null;
  const zeppSport=obj.sporttimes!==undefined;
  const rawTitle=pick('title','name','workoutname','sportname','activitytype','sporttype','type');
  const title=String(zeppSport && rawTitle!==undefined?'Zepp sport '+rawTitle:rawTitle || 'Zepp workout');
  const type=/circuit|crossfit/i.test(title)?'Circuit':/interval/i.test(title)?'Intervals':'Strength';
  const distance=Number(obj.distancem), calories=Number(obj.calorieskcal);
  const notes=['Imported from '+filename, distance>0?distance+' m':'', calories>0?calories+' kcal':''].filter(Boolean).join(' · ');
  return {id:uid(),date,title,minutes,rounds:1,type,blocks:[block(title,0)],notes,source:'Zepp', importKey:[zeppSport?String(rawDate):date,title,minutes].join('|')};
}
export async function readImport(file) {
  if(file.size>50*1024*1024) throw new Error('Choose a file smaller than 50 MB.');
  const files=/\.zip$/i.test(file.name)?await zipFiles(await file.arrayBuffer()):[[file.name,await file.text()]];
  const result=[];
  function visit(value, name, depth=0) {
    if(depth>5 || !value || typeof value!=='object') return;
    if(Array.isArray(value)) { value.forEach(v=>visit(v,name,depth+1)); return; }
    const w=recordToWorkout(value,name);
    if(w) { result.push(w); return; }
    Object.values(value).filter(v=>v && typeof v==='object').forEach(v=>visit(v,name,depth+1));
  }
  for(const [name,content] of files) {
    if(/\.csv$/i.test(name)) visit(csvRows(content.replace(/^\uFEFF/,'')),name);
    else if(/\.json$/i.test(name)) visit(JSON.parse(content),name);
  }
  if(!result.length) throw new Error('No workouts found. Use CSV or JSON with a date/start time and duration_minutes or duration_seconds fields.');
  return result.filter((w,i)=>result.findIndex(x=>x.importKey===w.importKey)===i);
}
