'use client';
import { useCallback,useEffect,useState } from 'react';
import { Brand } from '@/components/Brand';
import { AdminContext,AdminRequestError,ErrorMessage,type AdminApi } from './shared';
import Overview from './Overview';
import Questions from './Questions';
import Cbts from './Cbts';
import ImportExport from './ImportExport';
import FeedbackInbox from './FeedbackInbox';
import Activity from './Activity';
type Tab='Overview'|'Questions'|'CBTs'|'Import & export'|'Import reviews'|'Activity'|'Feedback';
export default function Admin(){
 const [authenticated,setAuthenticated]=useState<boolean|null>(null),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[tab,setTab]=useState<Tab>('Overview'),[notice,setNotice]=useState(''),[check,setCheck]=useState(0);
 useEffect(()=>{if(new URLSearchParams(window.location.search).has('question'))setTab('Questions');},[]);
 const api=useCallback<AdminApi>(async(path,options)=>{
  const response=await fetch(path,{...options,headers:{...(options?.body?{'Content-Type':'application/json'}:{}),...options?.headers},cache:'no-store'});
  const data=await response.json();
  if(!response.ok){if(response.status===401)setAuthenticated(false);throw new AdminRequestError(data.error||'Request failed.',response.status);}return data;
 },[]);
 useEffect(()=>{let active=true;api<{authenticated:boolean}>('/api/admin/session').then(()=>{if(active)setAuthenticated(true);}).catch(e=>{if(active){setAuthenticated(false);if(e.status!==401)setError(e.message);}});return()=>{active=false;};},[api,check]);
 async function signIn(e:React.FormEvent){e.preventDefault();setBusy(true);setError('');try{await api('/api/admin/login',{method:'POST',body:JSON.stringify({password})});setPassword('');setAuthenticated(true);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 async function signOut(){setBusy(true);try{await api('/api/admin/logout',{method:'POST'});setAuthenticated(false);setNotice('');setTab('Overview');}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 if(authenticated===null)return <main className="loading-state"><Brand/><p role="status">Checking your admin session…</p><button className="button secondary" onClick={()=>setCheck(v=>v+1)}>Retry</button></main>;
 if(!authenticated)return <main className="admin-login"><Brand/><section><p className="eyebrow">YOUR STUDY BANK, IN YOUR HANDS</p><h1>Admin sign in</h1><p>Manage questions, review answers and prepare your next CBT.</p><form onSubmit={signIn}><ErrorMessage message={error}/><label htmlFor="admin-password">Admin password<input id="admin-password" type="password" autoComplete="current-password" required maxLength={256} value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="button primary" disabled={busy}>{busy?'Signing in…':'Sign in →'}</button></form><a href="/">Back to practice</a></section></main>;
 return <AdminContext.Provider value={{api,notify:setNotice}}><div className="admin-shell"><header className="admin-header"><Brand/><span>Administration</span><button className="button secondary" disabled={busy} onClick={signOut}>Sign out</button></header><div className="admin-layout"><nav className="admin-nav" aria-label="Administration">{(['Overview','Questions','CBTs','Import & export','Import reviews','Activity','Feedback'] as Tab[]).map(t=><button key={t} className={tab===t?'active':''} aria-current={tab===t?'page':undefined} onClick={()=>{setTab(t);setError('');setNotice('');}}>{t}</button>)}</nav><main className="admin-main">{notice&&<div className="admin-notice" role="status"><p>{notice}</p><button aria-label="Dismiss notice" onClick={()=>setNotice('')}>×</button></div>}<ErrorMessage message={error}/>{tab==='Feedback'&&<FeedbackInbox/>}{tab==='Overview'&&<Overview/>}{tab==='Questions'&&<Questions/>}{tab==='CBTs'&&<Cbts/>}{tab==='Import & export'&&<ImportExport/>}{tab==='Import reviews'&&<Activity key="reviews" reviews/>}{tab==='Activity'&&<Activity key="audit"/>}</main></div></div></AdminContext.Provider>;
}
