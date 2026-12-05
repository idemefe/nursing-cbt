'use client';
import { useEffect,useState } from 'react';
import { parseCsv } from '@/lib/csv';
import type { AdminCbt,QuestionImport } from '@/lib/types';
import { useAdmin,Filters,emptyFilter,filterParams,ErrorMessage,type QuestionFilter } from './shared';
interface Counts {received:number;imported:number;duplicates:number;flagged:number;conflicts:number;}
export default function ImportExport(){
 const {api,notify}=useAdmin();const [cbts,setCbts]=useState<AdminCbt[]>([]),[filter,setFilter]=useState<QuestionFilter>({...emptyFilter}),[fileName,setFileName]=useState(''),[records,setRecords]=useState<unknown[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false),[progress,setProgress]=useState(''),[counts,setCounts]=useState<Counts|null>(null);
 useEffect(()=>{api<{cbts:AdminCbt[]}>('/api/admin/cbts').then(r=>setCbts(r.cbts)).catch(e=>setError(e.message));},[api]);
 async function loadFile(file:File|undefined){setRecords([]);setCounts(null);setError('');setFileName(file?.name||'');if(!file)return;try{
   if(file.size>25*1024*1024)throw new Error('Use files smaller than 25 MB.');const text=await file.text();
   const data=file.name.toLowerCase().endsWith('.csv')?parseCsv(text).map(r=>({...r,options:r.options?JSON.parse(r.options):{A:r.A,B:r.B,C:r.C,D:r.D},cbt_id:r.cbt_id?Number(r.cbt_id):null})):JSON.parse(text);
   if(!Array.isArray(data)||!data.length)throw new Error('Use a non-empty question array or a CSV with one question per row.');setRecords(data);
  }catch(e){setError((e as Error).message);}}
 async function importFile(){setBusy(true);setError('');const total:Counts={received:0,imported:0,duplicates:0,flagged:0,conflicts:0};try{
   for(let offset=0;offset<records.length;offset+=100){setProgress(`Importing ${offset+1}–${Math.min(offset+100,records.length)} of ${records.length}…`);const result=await api<Counts>('/api/admin/import',{method:'POST',body:JSON.stringify({format:'json',data:records.slice(offset,offset+100)})});for(const key of Object.keys(total) as (keyof Counts)[])total[key]+=result[key];setCounts({...total});}
   notify('Import complete. New items await explicit verification.');setProgress('Import complete.');
  }catch(e){setError(`${(e as Error).message} ${total.received} items were already processed; retrying the file will skip exact duplicates.`);setProgress('Import paused.');}finally{setBusy(false);}}
 async function exportFile(){setBusy(true);setError('');try{
   const all:QuestionImport[]=[];let total=Infinity;const params=filterParams(filter);
   for(let page=1;all.length<total;page++){setProgress(`Exporting page ${page}…`);params.set('page',String(page));const result=await api<{questions:QuestionImport[];total:number}>(`/api/admin/export?${params}`);if(total!==Infinity&&total!==result.total)throw new Error('The bank changed during export. Please retry.');total=result.total;all.push(...result.questions);if(!result.questions.length&&all.length<total)throw new Error('The bank changed during export. Please retry.');}
   if(new Set(all.map(q=>q.id)).size!==all.length)throw new Error('The bank changed during export. Please retry.');
   const url=URL.createObjectURL(new Blob([JSON.stringify(all)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`nursing-questions-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);setProgress(`${all.length} questions exported.`);notify(`${all.length} questions exported.`);
  }catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <section><div className="admin-section-title"><div><p className="eyebrow">GROW YOUR STUDY BANK</p><h1>Import & export</h1></div></div><ErrorMessage message={error}/><div className="admin-card"><h2>Bulk import questions</h2><p className="admin-help">Choose a JSON question export or CSV. Existing questions are not overwritten. New items enter the review pool; uploaded verification labels are not trusted.</p><details className="format-help"><summary>Accepted fields</summary><p>id, text, options, correct_answer, explanation, course, source_type, review_status, cbt_id.</p><p>CSV options can be a quoted JSON object or separate A, B, C, D columns. Use the canonical course names from a question export. Each explanation must be one sentence of at most 25 words.</p></details><label>Question file<input type="file" accept=".json,.csv,application/json,text/csv" disabled={busy} onChange={e=>void loadFile(e.target.files?.[0])}/></label>{records.length>0&&<p>{fileName} · {records.length.toLocaleString()} items ready for validation</p>}<button className="button primary" disabled={busy||!records.length} onClick={importFile}>{busy?'Working…':'Import into review pool'}</button>{counts&&<div className="import-counts">{Object.entries(counts).map(([label,count])=><div key={label}><strong>{count}</strong><span>{label}</span></div>)}</div>}<p className="admin-help" role="status">{progress}</p></div>
 <div className="admin-card"><h2>Export questions</h2><p className="admin-help">Download matching questions, including their answers, in the same JSON format accepted by import. Deleted questions can be exported separately.</p><Filters value={filter} onChange={setFilter} cbts={cbts}/><button className="button secondary" disabled={busy} onClick={exportFile}>{busy?'Working…':'Download matching questions'}</button></div></section>;
}
