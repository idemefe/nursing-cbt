'use client';
import { useEffect,useMemo,useRef,useState } from 'react';
import { devicePresentation,readDeviceStatuses,rememberAttempt,type DeviceStatus } from '@/lib/device-status';
import ArrowIcon from './ArrowIcon';
import type { CbtSummary } from '@/lib/types';

type Filter='all'|'in_progress'|'completed'|'not_started';

export default function Library({cbts,available}:{cbts:CbtSummary[];available:boolean}){
  const [selected,setSelected]=useState<CbtSummary|null>(null);
  const [name,setName]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [resume,setResume]=useState<{id:string;title:string}|null>(null);
  const [statuses,setStatuses]=useState<Record<string,DeviceStatus>>({});
  const [now,setNow]=useState(0);
  const [mode,setMode]=useState<'start'|'choices'|'confirm'>('start');
  const [filter,setFilter]=useState<Filter>('all');
  const [query,setQuery]=useState('');
  const key=useRef('');
  const dialog=useRef<HTMLDialogElement>(null);

  useEffect(()=>{
    try{
      const value=JSON.parse(localStorage.getItem('cbt_active')||'null');
      if(value?.id&&value?.title)setResume(value);
    }catch{}
  },[]);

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
    const clock=setInterval(()=>setNow(Date.now()),1000);
    window.addEventListener('storage',update);
    window.addEventListener('focus',update);
    return()=>{
      clearInterval(clock);
      window.removeEventListener('storage',update);
      window.removeEventListener('focus',update);
    };
  },[]);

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
      try{localStorage.setItem('cbt_active',JSON.stringify({id:data.id,title:selected.title}));}catch{}
      window.location.assign(`/attempt/${data.id}`);
    }catch(e){
      setError(e instanceof Error?e.message:'Unable to start. Please retry.');
      setBusy(false);
    }
  }

  function select(cbt:CbtSummary){
    setMode('start');
    key.current=crypto.randomUUID();
    setSelected(cbt);
    setError('');
  }

  function mobileSelect(cbt:CbtSummary){
    if(devicePresentation(statuses[cbt.title],Date.now()).href){
      setMode('choices');
      setSelected(cbt);
      setError('');
    }else{
      select(cbt);
    }
  }

  const enriched=useMemo(()=>cbts.map(cbt=>{
    const saved=statuses[cbt.title];
    const pres=devicePresentation(saved,now);
    const kind:'in_progress'|'completed'|'not_started'=
      saved?.state==='in_progress'&&pres.action==='Continue practice'?'in_progress'
      :saved?.state==='submitted'?'completed'
      :'not_started';
    return {cbt,saved,pres,kind};
  }),[cbts,statuses,now]);

  const counts=useMemo(()=>{
    let inProg=0,comp=0,best:number|null=null;
    for(const item of enriched){
      if(item.kind==='in_progress')inProg++;
      if(item.kind==='completed'){
        comp++;
        if(typeof item.saved?.percentage==='number'&&(best===null||item.saved.percentage>best)){
          best=item.saved.percentage;
        }
      }
    }
    return {inProg,comp,notStarted:enriched.length-inProg-comp,best};
  },[enriched]);

  const filtered=useMemo(()=>{
    const q=query.trim().toLowerCase();
    return enriched.filter(({cbt,kind})=>{
      if(filter!=='all'&&kind!==filter)return false;
      if(q&&!cbt.title.toLowerCase().includes(q))return false;
      return true;
    });
  },[enriched,filter,query]);

  const chosenStatus=devicePresentation(selected?statuses[selected.title]:undefined,now);
  const inProgress=chosenStatus.action==='Continue practice';
  const continuing=enriched.filter(e=>e.kind==='in_progress'&&e.pres.href);

  return (
    <>
      <div className="mobile-continue">
        {continuing.map(({cbt,pres})=>(
          <button className="continue-card" key={cbt.id} onClick={()=>mobileSelect(cbt)}>
            <span>
              <strong>Continue · {cbt.title}</strong>
              <span>{pres.label}</span>
            </span>
            <ArrowIcon/>
          </button>
        ))}
      </div>

      {resume&&(
        <a className="resume-banner desktop-resume" href={`/attempt/${resume.id}`}>
          <div>
            <strong>Pick up where you left off</strong>
            <span>{resume.title} · Your saved attempt is ready</span>
          </div>
          <span className="inline-arrow">Continue <ArrowIcon/></span>
        </a>
      )}

      {(counts.comp>0||counts.inProg>0)&&(
        <div className="mastery-strip" aria-label="Your progress on this device">
          <div className="mastery-stats">
            <span><strong>{counts.comp}</strong> / {cbts.length} completed</span>
            {counts.inProg>0&&<span><strong>{counts.inProg}</strong> in progress</span>}
            {counts.best!==null&&<span>Best score: <strong>{counts.best.toFixed(1)}%</strong></span>}
          </div>
        </div>
      )}

      <div className="library-controls">
        <div className="filter-tabs" role="tablist" aria-label="Filter practice tests">
          <button type="button" role="tab" aria-selected={filter==='all'} className={`filter-tab ${filter==='all'?'active':''}`} onClick={()=>setFilter('all')}>
            All ({cbts.length})
          </button>
          <button type="button" role="tab" aria-selected={filter==='in_progress'} className={`filter-tab ${filter==='in_progress'?'active':''}`} onClick={()=>setFilter('in_progress')}>
            In progress ({counts.inProg})
          </button>
          <button type="button" role="tab" aria-selected={filter==='completed'} className={`filter-tab ${filter==='completed'?'active':''}`} onClick={()=>setFilter('completed')}>
            Completed ({counts.comp})
          </button>
          <button type="button" role="tab" aria-selected={filter==='not_started'} className={`filter-tab ${filter==='not_started'?'active':''}`} onClick={()=>setFilter('not_started')}>
            New ({counts.notStarted})
          </button>
        </div>

        <label className="library-search">
          <span className="sr-only">Search CBTs</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
          </svg>
          <input
            type="search"
            placeholder="Find a CBT (e.g. CBT 12)…"
            value={query}
            onChange={e=>setQuery(e.target.value)}
          />
        </label>
      </div>

      {!available&&<p className="notice" role="status">Tests are temporarily unavailable. Please try again later.</p>}

      {filtered.length===0?(
        <div className="empty-filter">
          No tests match your current filter. <button type="button" className="text-button" style={{display:'inline',marginLeft:6}} onClick={()=>{setFilter('all');setQuery('');}}>Show all {cbts.length} tests</button>
        </div>
      ):(
        <div className="test-grid">
          {filtered.map(({cbt,pres,kind})=>{
            const badgeClass=kind==='in_progress'?'in-progress':kind==='completed'?'completed':'';
            return (
              <article className="test-card" key={cbt.id}>
                <button
                  className="mobile-card-action"
                  disabled={!pres.href&&!available}
                  onClick={()=>mobileSelect(cbt)}
                  aria-label={`${cbt.title}: ${pres.label}. ${pres.href?'Show attempt options':'Start practice'}`}
                >
                  <span className="compact-card-heading">
                    <strong>{cbt.title}</strong>
                    <span className={`compact-status-pill ${badgeClass}`}>{pres.label}</span>
                  </span>
                  <span className="compact-card-footer">
                    <span>{cbt.question_count} Qs · {cbt.duration_minutes===null?'Untimed':`${cbt.duration_minutes}m`}</span>
                    <ArrowIcon/>
                  </span>
                </button>

                <div className="desktop-card-content">
                  <div className="test-card-top">
                    <span className="card-tag">MOCK CBT</span>
                    <span className={`card-status-badge ${badgeClass}`}>
                      {kind==='in_progress'?'In progress':kind==='completed'?'Completed':'Ready'}
                    </span>
                  </div>
                  <h3>{cbt.title}</h3>
                  <p className="device-status">{pres.label}</p>
                  <div className="test-facts">
                    <span>
                      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                        <rect x="4" y="3" width="12" height="14" rx="2"/><path d="M7 7h6M7 10h6M7 13h3"/>
                      </svg>
                      {cbt.question_count} questions
                    </span>
                    <span>
                      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                        <circle cx="10" cy="10" r="7"/><path d="M10 6v4l3 2"/>
                      </svg>
                      {cbt.duration_minutes===null?'Untimed':`${cbt.duration_minutes} mins`}
                    </span>
                  </div>
                  <div className="card-actions">
                    {pres.href&&(
                      <a className="card-continue" href={pres.href}>
                        <span>{pres.action}</span>
                        <ArrowIcon/>
                      </a>
                    )}
                    <button className="start-button" disabled={!available} onClick={()=>select(cbt)}>
                      <span>{pres.href?'Start new attempt':'Start practice'}</span>
                      <ArrowIcon/>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <dialog
        ref={dialog}
        className="start-dialog"
        onCancel={event=>{if(busy)event.preventDefault();else setSelected(null);}}
        aria-labelledby="library-dialog-title"
      >
        <p className="eyebrow">KLINIQ EXAM SESSION</p>
        <h2 id="library-dialog-title">{selected?.title}</h2>
        {mode==='choices'?(
          <>
            <p>{chosenStatus.label}</p>
            <div className="attempt-choice-actions">
              <a className="button primary" href={chosenStatus.href||'#'}>
                {inProgress?'Continue attempt':'View results'}
              </a>
              <button
                className="button secondary"
                disabled={!available}
                onClick={()=>{if(inProgress)setMode('confirm');else if(selected)select(selected);}}
              >
                {inProgress?'Start over':'Start new attempt'}
              </button>
            </div>
            <button className="text-button" onClick={()=>setSelected(null)}>Close</button>
          </>
        ):mode==='confirm'?(
          <>
            <p className="notice">
              Starting over means your current progress will be lost for this attempt. You will begin a new attempt with a fresh shuffle and a new timer. Earlier results stay available.
            </p>
            <div className="dialog-actions">
              <button className="button secondary" onClick={()=>setMode('choices')}>Keep current attempt</button>
              <button className="button primary" disabled={!available} onClick={()=>{if(selected)select(selected);}}>Start over</button>
            </div>
          </>
        ):(
          <>
            <p>{selected?.question_count} questions · {selected?.duration_minutes===null?'No time limit':`${selected?.duration_minutes} minutes`}</p>
            <label htmlFor="display-name">Your name <span className="muted">(optional)</span></label>
            <input
              id="display-name"
              maxLength={80}
              autoComplete="given-name"
              placeholder="e.g. Amaka"
              value={name}
              onChange={e=>setName(e.target.value)}
            />
            <p className="dialog-help">Your timer starts when you begin. Refreshing keeps your exact attempt and remaining time.</p>
            {error&&<p role="alert" className="error">{error}</p>}
            <div className="dialog-actions">
              <button className="button secondary" disabled={busy} onClick={()=>setSelected(null)}>Not yet</button>
              <button className="button primary" disabled={busy} onClick={start}>
                {busy?'Starting…':<>Begin test <ArrowIcon/></>}
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
