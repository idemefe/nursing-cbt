'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect,useMemo,useRef,useState } from 'react';
import { devicePresentation,readDeviceStatuses,rememberAttempt,type DeviceStatus } from '@/lib/device-status';
import ArrowIcon from './ArrowIcon';
import type { CbtSummary } from '@/lib/types';

type TabKey=string;

export default function Library({cbts,available}:{cbts:CbtSummary[];available:boolean}){
  const router=useRouter();
  const [selected,setSelected]=useState<CbtSummary|null>(null);
  const [name,setName]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [statuses,setStatuses]=useState<Record<string,DeviceStatus>>({});
  const [now,setNow]=useState(0);
  const [mode,setMode]=useState<'start'|'choices'|'confirm'>('start');
  const [activeTab,setActiveTab]=useState<TabKey>('set-0');
  const [query,setQuery]=useState('');
  const key=useRef('');
  const dialog=useRef<HTMLDialogElement>(null);

  useEffect(()=>{
    const update=()=>{
      try{
        // Migrate existing cached attempts without any server request.
        for(let i=0;i<localStorage.length;i++){
          const k=localStorage.key(i);
          if(!k?.startsWith('cbt_attempt_'))continue;
          try{
            const saved=JSON.parse(localStorage.getItem(k)||'null');
            if(saved?.view?.title&&!readDeviceStatuses(localStorage)[saved.view.title]){
              rememberAttempt(localStorage,saved.view,saved.remainingMs??null,saved.savedAt);
            }
          }catch{}
        }
        setStatuses(readDeviceStatuses(localStorage));
        setNow(Date.now());
      }catch{}
    };
    update();
    window.addEventListener('storage',update);
    window.addEventListener('focus',update);
    return()=>{
      window.removeEventListener('storage',update);
      window.removeEventListener('focus',update);
    };
  },[]);

  const hasActiveTimed=useMemo(
    ()=>Object.values(statuses).some(s=>s.state==='in_progress'&&s.remainingMs!==null),
    [statuses]
  );

  useEffect(()=>{
    if(!hasActiveTimed)return;
    const clock=setInterval(()=>setNow(Date.now()),15000);
    return()=>clearInterval(clock);
  },[hasActiveTimed]);

  useEffect(()=>{
    if(selected){dialog.current?.showModal();}
    else dialog.current?.close();
  },[selected]);

  async function start(){
    if(!selected||busy)return;
    setBusy(true);
    setError('');
    try{
      const response=await fetch('/api/attempts',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({cbt_id:selected.id,start_key:key.current,name}),
        cache:'no-store',
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.error);
      try{
        localStorage.setItem('cbt_active',JSON.stringify({id:data.id,title:selected.title}));
        if(data.view&&Array.isArray(data.view.questions)){
          const remainingMs=data.view.deadline_at?Math.max(0,new Date(data.view.deadline_at).getTime()-new Date(data.view.server_now).getTime()):null;
          rememberAttempt(localStorage,data.view,remainingMs);
          localStorage.setItem(`cbt_attempt_view_${data.id}`,JSON.stringify(data.view));
          localStorage.setItem(`cbt_attempt_state_${data.id}`,JSON.stringify({
            revision:data.view.revision,
            answers:{},
            pending:{},
            index:0,
            savedAt:Date.now(),
            remainingMs,
          }));
        }
      }catch{}
      router.push(`/attempt/${data.id}`);
    }catch(e){
      setError(e instanceof Error?e.message:'Unable to start. Please retry.');
      setBusy(false);
    }
  }

  function openStart(cbt:CbtSummary){
    setMode('start');
    key.current=crypto.randomUUID();
    setSelected(cbt);
    setError('');
  }

  function openRow(cbt:CbtSummary){
    if(devicePresentation(statuses[cbt.title],Date.now()).href){
      setMode('choices');
      setSelected(cbt);
      setError('');
    }else{
      openStart(cbt);
    }
  }

  const enriched=useMemo(()=>cbts.map((cbt,idx)=>{
    const saved=statuses[cbt.title];
    const pres=devicePresentation(saved,now);
    const kind:'in_progress'|'completed'|'not_started'=
      saved?.state==='in_progress'&&pres.action==='Continue practice'?'in_progress'
      :saved?.state==='submitted'?'completed'
      :'not_started';
    return {cbt,index:idx+1,saved,pres,kind};
  }),[cbts,statuses,now]);

  // Group into balanced sets of 10 (merge a tiny remainder <= 3 into the last set so no awkward 1-item set exists)
  const sets=useMemo(()=>{
    const result:{key:string;label:string;items:typeof enriched}[]=[];
    const chunkSize=10;
    for(let i=0;i<enriched.length;i+=chunkSize){
      const remaining=enriched.length-i;
      const take=remaining<=chunkSize+3?remaining:chunkSize;
      const slice=enriched.slice(i,i+take);
      result.push({
        key:`set-${result.length}`,
        label:`Set ${result.length+1} (${i+1}–${i+slice.length})`,
        items:slice,
      });
      if(take===remaining)break;
    }
    return result;
  },[enriched]);

  const stats=useMemo(()=>{
    let completed=0,inProg=0,best:number|null=null;
    for(const item of enriched){
      if(item.kind==='in_progress')inProg++;
      if(item.kind==='completed'){
        completed++;
        if(typeof item.saved?.percentage==='number'&&(best===null||item.saved.percentage>best)){
          best=item.saved.percentage;
        }
      }
    }
    return {completed,inProg,best};
  },[enriched]);

  // Smart "Up Next" recommendation: active in-progress first, then first uncompleted CBT, else CBT 1
  const upNext=useMemo(()=>{
    const active=enriched.find(e=>e.kind==='in_progress'&&e.pres.href);
    if(active)return active;
    const nextNew=enriched.find(e=>e.kind==='not_started');
    if(nextNew)return nextNew;
    return enriched[0]||null;
  },[enriched]);

  const visibleItems=useMemo(()=>{
    const q=query.trim().toLowerCase();
    if(q){
      return enriched.filter(e=>e.cbt.title.toLowerCase().includes(q)||String(e.index)===q);
    }
    if(activeTab==='all')return enriched;
    if(activeTab==='completed')return enriched.filter(e=>e.kind==='completed');
    const found=sets.find(s=>s.key===activeTab);
    return found?found.items:enriched;
  },[enriched,sets,activeTab,query]);

  const chosenStatus=devicePresentation(selected?statuses[selected.title]:undefined,now);
  const inProgress=chosenStatus.action==='Continue practice';

  return (
    <>
      {!available&&<p className="notice" role="status">Tests are temporarily unavailable. Please try again later.</p>}

      {upNext&&(
        <section className="up-next-card" aria-label="Recommended next exam">
          <div className="up-next-top">
            <span className="up-next-tag">
              <span className={`status-dot ${upNext.kind==='in_progress'?'in-progress':upNext.kind==='completed'?'completed':'ready'}`}/>
              {upNext.kind==='in_progress'?'In progress · Resume':'Up next · Recommended'}
            </span>
            <span className="pill">
              {upNext.cbt.question_count} Qs · {upNext.cbt.duration_minutes===null?'Untimed':`${upNext.cbt.duration_minutes}m`}
            </span>
          </div>

          <div className="up-next-body">
            <div className="up-next-info">
              <h2>{upNext.cbt.title}</h2>
              <p>
                {upNext.kind==='in_progress'
                  ?upNext.pres.label
                  :stats.completed>0
                    ?'Your next uncompleted mock exam in sequence.'
                    :'Start with a full timed 250-question sitting. Progress saves automatically.'}
              </p>
            </div>

            <div className="up-next-actions">
              {upNext.kind==='in_progress'&&upNext.pres.href?(
                <>
                  <Link className="button primary" href={upNext.pres.href}>
                    Continue <ArrowIcon/>
                  </Link>
                  <button type="button" className="button secondary" disabled={!available} onClick={()=>openRow(upNext.cbt)}>
                    Options
                  </button>
                </>
              ):(
                <button type="button" className="button primary" disabled={!available} onClick={()=>openStart(upNext.cbt)}>
                  Start {upNext.cbt.title} <ArrowIcon/>
                </button>
              )}
            </div>
          </div>

          <div className="up-next-progress">
            <span className="mono">
              {stats.completed} / {cbts.length} completed
              {stats.best!==null&&` · Best ${stats.best.toFixed(1)}%`}
            </span>
            <div className="up-next-progress-bar" aria-hidden="true">
              <div style={{width:`${cbts.length?(stats.completed/cbts.length)*100:0}%`}}/>
            </div>
          </div>
        </section>
      )}

      <section aria-label="All mock exams">
        <div className="library-toolbar">
          <div className="segmented" role="tablist" aria-label="Exam sets">
            {sets.map(s=>(
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={!query&&activeTab===s.key}
                className={!query&&activeTab===s.key?'active':''}
                onClick={()=>{setQuery('');setActiveTab(s.key);}}
              >
                {s.label}
              </button>
            ))}
            <button
              type="button"
              role="tab"
              aria-selected={!query&&activeTab==='all'}
              className={!query&&activeTab==='all'?'active':''}
              onClick={()=>{setQuery('');setActiveTab('all');}}
            >
              All ({cbts.length})
            </button>
            {stats.completed>0&&(
              <button
                type="button"
                role="tab"
                aria-selected={!query&&activeTab==='completed'}
                className={!query&&activeTab==='completed'?'active':''}
                onClick={()=>{setQuery('');setActiveTab('completed');}}
              >
                Done ({stats.completed})
              </button>
            )}
          </div>

          <div className="toolbar-right">
            <label className="library-search">
              <span className="sr-only">Search exams</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
              </svg>
              <input
                type="search"
                placeholder="Jump to CBT…"
                value={query}
                onChange={e=>setQuery(e.target.value)}
              />
            </label>
          </div>
        </div>

        <div key={query?'search':activeTab} className="cbt-list list-animate">
          {visibleItems.length===0?(
            <div className="empty-filter">
              No exams match "{query}".{' '}
              <button type="button" className="text-button" style={{display:'inline'}} onClick={()=>{setQuery('');setActiveTab('set-0');}}>
                Reset
              </button>
            </div>
          ):(
            visibleItems.map(({cbt,index,pres,kind})=>{
              const tone=kind==='in_progress'?'in-progress':kind==='completed'?'completed':'';
              return (
                <button
                  key={cbt.id}
                  type="button"
                  className="cbt-row"
                  disabled={!pres.href&&!available}
                  onClick={()=>openRow(cbt)}
                  aria-label={`${cbt.title}: ${pres.label}`}
                >
                  <span className="cbt-row-num">{String(index).padStart(2,'0')}</span>
                  <span className="cbt-row-main">
                    <span className="cbt-row-title">{cbt.title}</span>
                    <span className={`cbt-row-status ${tone}`}>
                      <span className={`status-dot ${tone}`}/>
                      {pres.label}
                    </span>
                  </span>
                  <span className="cbt-row-meta">
                    {cbt.question_count} Qs · {cbt.duration_minutes===null?'Untimed':`${cbt.duration_minutes}m`}
                  </span>
                  <span className="cbt-row-chevron" aria-hidden="true">
                    <ArrowIcon/>
                  </span>
                </button>
              );
            })
          )}
        </div>
      </section>

      <dialog
        ref={dialog}
        className="start-dialog"
        onCancel={event=>{if(busy)event.preventDefault();else setSelected(null);}}
        aria-labelledby="library-dialog-title"
      >
        <p className="eyebrow">PREHALL SESSION</p>
        <h2 id="library-dialog-title">{selected?.title}</h2>
        {mode==='choices'?(
          <>
            <p>{chosenStatus.label}</p>
            <div className="attempt-choice-actions">
              <Link className="button primary" href={chosenStatus.href||'#'}>
                {inProgress?'Continue attempt':'View results'}
              </Link>
              <button
                type="button"
                className="button secondary"
                disabled={!available}
                onClick={()=>{if(inProgress)setMode('confirm');else if(selected)openStart(selected);}}
              >
                {inProgress?'Start over':'Start new attempt'}
              </button>
            </div>
            <button type="button" className="text-button" onClick={()=>setSelected(null)}>Close</button>
          </>
        ):mode==='confirm'?(
          <>
            <p className="notice">
              Starting over discards your current in-progress attempt and begins a fresh shuffle with a new timer. Earlier submitted results remain saved.
            </p>
            <div className="dialog-actions">
              <button type="button" className="button secondary" onClick={()=>setMode('choices')}>Keep current</button>
              <button type="button" className="button primary" disabled={!available} onClick={()=>{if(selected)openStart(selected);}}>Start over</button>
            </div>
          </>
        ):(
          <>
            <p className="mono">{selected?.question_count} questions · {selected?.duration_minutes===null?'Untimed':`${selected?.duration_minutes} minutes`}</p>
            <label htmlFor="display-name">Your name <span className="muted">(optional)</span></label>
            <input
              id="display-name"
              maxLength={80}
              autoComplete="given-name"
              placeholder="Optional"
              value={name}
              onChange={e=>setName(e.target.value)}
            />
            <p className="dialog-help">Your timer starts when you begin. Refreshing keeps your exact attempt and remaining time.</p>
            {error&&<p role="alert" className="error">{error}</p>}
            <div className="dialog-actions">
              <button type="button" className="button secondary" disabled={busy} onClick={()=>setSelected(null)}>Cancel</button>
              <button type="button" className="button primary" disabled={busy} onClick={start}>
                {busy?'Starting…':<>Begin exam <ArrowIcon/></>}
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
