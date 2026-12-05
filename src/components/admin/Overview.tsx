'use client';
import { useEffect,useState } from 'react';
import type { AdminStats } from '@/lib/types';
import { ErrorMessage,useAdmin } from './shared';
export default function Overview(){
 const {api}=useAdmin();const [stats,setStats]=useState<AdminStats|null>(null),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
 useEffect(()=>{let active=true;api<AdminStats>('/api/admin/dashboard').then(r=>{if(active){setStats(r);setError('');}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[api,refresh]);
 return <section><div className="admin-section-title"><div><p className="eyebrow">THE BIG PICTURE</p><h1>Practice overview</h1></div><button className="button secondary" onClick={()=>setRefresh(v=>v+1)}>Refresh</button></div><ErrorMessage message={error}/>{!stats?<p role="status">Loading overview…</p>:<>
 <div className="admin-stats">{[['Active questions',stats.totals.questions],['Eligible pool',stats.totals.pool],['Awaiting review',stats.totals.needs_review],['Published tests',stats.totals.published],['Total attempts',stats.totals.attempts],['Completed attempts',stats.totals.completed],['Eligible questions',stats.totals.eligible],['Recoverable deletions',stats.totals.deleted]].map(([label,value])=><div className="admin-stat" key={label}><span>{label}</span><strong>{Number(value).toLocaleString()}</strong></div>)}</div>
 <div className="admin-card"><h2>Attempts by CBT</h2><p className="admin-help">Average scores use submitted attempts only.</p><div className="table-scroll"><table><thead><tr><th>Test</th><th>Attempts</th><th>Completed</th><th>Average score</th></tr></thead><tbody>{stats.per_cbt.map(c=><tr key={c.id}><td>{c.title}</td><td>{c.attempts}</td><td>{c.completed}</td><td>{c.average===null?'—':`${c.average}%`}</td></tr>)}</tbody></table></div></div>
 <div className="admin-card"><h2>Most frequently missed</h2><p className="admin-help">Ranked by missed rate, then attempt count. Skipped questions count as missed.</p>{stats.missed.length?<ol className="missed-list">{stats.missed.map(q=><li key={q.question_id}><p>{q.text}</p><span>{q.missed} / {q.seen} missed · {q.skipped} skipped</span></li>)}</ol>:<p>No missed-question data yet.</p>}</div></>}
 </section>;
}
