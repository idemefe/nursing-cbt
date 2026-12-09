'use client';
import Link from 'next/link';
import { memo,useCallback,useEffect,useMemo,useRef,useState } from 'react';
import { Brand } from './Brand';
import Results from './Results';
import ThemeToggle from './ThemeToggle';
import type { Answers,AttemptView } from '@/lib/types';
import { rememberAttempt } from '@/lib/device-status';
import { mergeAttemptState } from '@/lib/attempt-state';
import { recordStudyActivity } from '@/lib/study-tracker';

type Stored={view:AttemptView;answers:Answers;pending:Answers;index:number;savedAt:number;remainingMs:number|null};
type StoredState={revision?:number;answers:Answers;pending:Answers;index:number;savedAt:number;remainingMs:number|null};
type TimerAnchor={remaining:number;at:number}|null;

const ExamTimer=memo(function ExamTimer({anchor,onExpire}:{anchor:TimerAnchor;onExpire:()=>void}){
  const [remaining,setRemaining]=useState<number|null>(()=>(
    anchor?Math.max(0,Math.ceil((anchor.remaining-(performance.now()-anchor.at))/1000)):null
  ));
  const fired=useRef(false);

  useEffect(()=>{
    if(!anchor){setRemaining(null);fired.current=false;return;}
    const calc=()=>Math.max(0,Math.ceil((anchor.remaining-(performance.now()-anchor.at))/1000));
    const initial=calc();
    setRemaining(initial);
    fired.current=initial===0;
    if(initial===0){onExpire();return;}
    const clock=setInterval(()=>{
      const left=calc();
      setRemaining(left);
      if(left===0&&!fired.current){
        fired.current=true;
        onExpire();
      }
    },1000);
    return()=>clearInterval(clock);
  },[anchor,onExpire]);

  const time=remaining===null
    ?'Untimed'
    :`${Math.floor(remaining/3600)>0?`${Math.floor(remaining/3600)}:`:''}${String(Math.floor(remaining/60)%60).padStart(2,'0')}:${String(remaining%60).padStart(2,'0')}`;
  const timerTone=remaining!==null&&remaining<300?'timer-low':remaining!==null&&remaining<900?'timer-warn':'';

  return (
    <div className={`timer ${timerTone}`} aria-label={`Time remaining ${time}`}>
      <span aria-hidden="true">◷</span>{time}
    </div>
  );
});

const QuestionGrid=memo(function QuestionGrid({
  questions,
  answers,
  flagged,
  index,
  filter,
  onSelect,
}:{
  questions:AttemptView['questions'];
  answers:Answers;
  flagged:Record<string,boolean>;
  index:number;
  filter:'all'|'unanswered'|'flagged';
  onSelect:(i:number)=>void;
}){
  const items=useMemo(()=>{
    const out:{q:AttemptView['questions'][number];i:number}[]=[];
    for(let i=0;i<questions.length;i++){
      const q=questions[i];
      if(filter==='unanswered'&&answers[q.id])continue;
      if(filter==='flagged'&&!flagged[q.id])continue;
      out.push({q,i});
    }
    return out;
  },[questions,answers,flagged,filter]);

  if(items.length===0){
    return (
      <p className="nav-empty">
        {filter==='unanswered'?'All questions answered!':'No flagged questions yet.'}
      </p>
    );
  }

  return (
    <div className="question-grid">
      {items.map(({q,i})=>(
        <button
          type="button"
          key={q.id}
          aria-label={`Question ${i+1}, ${answers[q.id]?'answered':'unanswered'}${flagged[q.id]?', flagged':''}`}
          aria-current={index===i?'step':undefined}
          className={`${answers[q.id]?'answered':''} ${flagged[q.id]?'flagged':''} ${index===i?'current':''}`}
          onClick={()=>onSelect(i)}
        >
          {i+1}
        </button>
      ))}
    </div>
  );
});

export default function Attempt({id}:{id:string}){
  const [view,setView]=useState<AttemptView|null>(null);
  const [answers,setAnswers]=useState<Answers>({});
  const [flagged,setFlagged]=useState<Record<string,boolean>>({});
  const [index,setIndex]=useState(0);
  const [timerAnchor,setTimerAnchor]=useState<TimerAnchor>(null);
  const [expired,setExpired]=useState(false);
  const [message,setMessage]=useState('Loading your attempt…');
  const [error,setError]=useState('');
  const [conflict,setConflict]=useState(false);
  const [navigatorOpen,setNavigatorOpen]=useState(false);
  const [navFilter,setNavFilter]=useState<'all'|'unanswered'|'flagged'>('all');
  const [storageError,setStorageError]=useState(false);
  const [saving,setSaving]=useState(false);
  const [submitting,setSubmitting]=useState(false);
  const [expiredAway,setExpiredAway]=useState(false);

  const viewRef=useRef<AttemptView|null>(null);
  const answersRef=useRef<Answers>({});
  const pending=useRef<Answers>({});
  const indexRef=useRef(0);
  const busy=useRef(false);
  const blocked=useRef(false);
  const anchor=useRef<TimerAnchor>(null);
  const viewPersisted=useRef(false);
  const submitDialog=useRef<HTMLDialogElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const firstRefresh=useRef(true);

  const legacyKey=`cbt_attempt_${id}`;
  const viewKey=`cbt_attempt_view_${id}`;
  const stateKey=`cbt_attempt_state_${id}`;
  const flagKey=`prehall_flags_${id}`;

  useEffect(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem(flagKey)||'{}');
      if(saved&&typeof saved==='object')setFlagged(saved);
    }catch{}
  },[flagKey]);

  const toggleFlag=useCallback((questionId:string)=>{
    setFlagged(prev=>{
      const next={...prev};
      if(next[questionId])delete next[questionId];
      else next[questionId]=true;
      try{localStorage.setItem(flagKey,JSON.stringify(next));}catch{}
      return next;
    });
  },[flagKey]);

  const persist=useCallback((includeView=false)=>{
    if(!viewRef.current)return;
    const remainingMs=anchor.current?Math.max(0,anchor.current.remaining-(performance.now()-anchor.current.at)):null;
    try{rememberAttempt(localStorage,viewRef.current,remainingMs);}catch{}
    try{
      if(includeView||!viewPersisted.current){
        localStorage.setItem(viewKey,JSON.stringify(viewRef.current));
        viewPersisted.current=true;
      }
      localStorage.setItem(stateKey,JSON.stringify({
        revision:viewRef.current.revision,
        answers:answersRef.current,
        pending:pending.current,
        index:indexRef.current,
        savedAt:Date.now(),
        remainingMs,
      } satisfies StoredState));
    }catch{
      setStorageError(true);
    }
  },[viewKey,stateKey]);

  const install=useCallback((next:AttemptView)=>{
    viewRef.current=next;
    setView(next);
    const remainingMs=next.deadline_at?Math.max(0,new Date(next.deadline_at).getTime()-new Date(next.server_now).getTime()):null;
    try{rememberAttempt(localStorage,next,remainingMs);}catch{}
    if(remainingMs!==null){
      const nextAnchor={remaining:remainingMs,at:performance.now()};
      anchor.current=nextAnchor;
      setTimerAnchor(nextAnchor);
      setExpired(remainingMs===0);
    }else{
      anchor.current=null;
      setTimerAnchor(null);
      setExpired(false);
    }
    if(next.status==='submitted'){
      pending.current={};
      setMessage('Attempt submitted');
      try{
        localStorage.removeItem(legacyKey);
        localStorage.removeItem(viewKey);
        localStorage.removeItem(stateKey);
        localStorage.removeItem(flagKey);
        const active=JSON.parse(localStorage.getItem('cbt_active')||'null');
        if(active?.id===id)localStorage.removeItem('cbt_active');
      }catch{}
    }
  },[id,legacyKey,viewKey,stateKey,flagKey]);

  const refresh=useCallback(async(discardPending=false)=>{
    if(busy.current)return;
    try{
      const cached=viewRef.current;
      let response=await fetch(`/api/attempts/${id}${cached?.questions.length===250?`?state=1&revision=${cached.revision}`:''}`,{cache:'no-store'});
      let wire=await response.json();
      if(!response.ok)throw new Error(wire.error);
      if(wire.questions_unchanged&&(!cached||wire.selections_complete&&(Object.keys(wire.selections||{}).length!==250||cached.questions.some(q=>!Object.hasOwn(wire.selections||{},q.id))))){
        response=await fetch(`/api/attempts/${id}`,{cache:'no-store'});
        wire=await response.json();
        if(!response.ok)throw new Error(wire.error);
      }
      if(viewRef.current&&viewRef.current.revision>wire.revision)return;
      const next=mergeAttemptState(viewRef.current,wire);
      const previous=viewRef.current;
      if(firstRefresh.current&&next.status==='submitted'&&next.submission_reason==='time_limit')setExpiredAway(true);
      firstRefresh.current=false;
      const needsConflict=next.status==='in_progress'&&!discardPending&&previous&&previous.revision!==next.revision&&Object.keys(pending.current).length>0;
      if(discardPending)pending.current={};
      if(needsConflict){
        blocked.current=true;
        setConflict(true);
        setError('Saved answers changed in another tab. Reload the server copy to continue.');
        return;
      }
      const valid=new Map<string,Set<string>>(next.questions.map((q:AttemptView['questions'][number])=>[q.id,new Set(q.options.map(o=>o.id))]));
      pending.current=Object.fromEntries(Object.entries(pending.current).filter(([qid,t])=>valid.has(qid)&&(t===null||valid.get(qid)!.has(t))));
      const merged={...Object.fromEntries(next.questions.map((q:AttemptView['questions'][number])=>[q.id,q.selected])),...pending.current};
      answersRef.current=merged;
      setAnswers(merged);
      blocked.current=false;
      setConflict(false);
      setError('');
      install(next);
      if(next.status==='in_progress'){
        setMessage(Object.keys(pending.current).length?'Saved on this device · waiting to sync':'All answers saved');
        persist(true);
      }
    }catch(e){
      setError(e instanceof Error?e.message:'Unable to reconnect.');
      if(viewRef.current)setMessage('Offline · saved on this device');
    }
  },[id,install,persist]);

  const sync=useCallback(async(action:'save'|'submit'='save')=>{
    const current=viewRef.current;
    if(!current||current.status==='submitted'||busy.current||blocked.current)return;
    if(action==='save'&&!Object.keys(pending.current).length){await refresh();return;}
    busy.current=true;
    setSaving(true);
    setSubmitting(action==='submit');
    const sent={...pending.current};
    try{
      const response=await fetch(`/api/attempts/${id}${action==='submit'?'/submit':'?state=1'}`,{
        method:action==='submit'?'POST':'PATCH',
        headers:{'Content-Type':'application/json'},
        cache:'no-store',
        body:JSON.stringify({revision:current.revision,answers:sent}),
      });
      const wire=await response.json();
      if(response.status===409){blocked.current=true;setConflict(true);throw new Error(wire.error);}
      if(!response.ok)throw new Error(wire.error);
      const next=mergeAttemptState(current,wire);
      for(const [qid,t] of Object.entries(sent))if(pending.current[qid]===t)delete pending.current[qid];
      install(next);
      setError('');
      if(next.status==='in_progress'){
        setMessage(Object.keys(pending.current).length?'Saved on this device · syncing…':'All answers saved');
        persist();
      }
    }catch(e){
      setError(e instanceof Error?e.message:'Connection interrupted.');
      setMessage('Saved on this device · waiting to sync');
      persist();
    }finally{
      busy.current=false;
      setSaving(false);
      setSubmitting(false);
    }
  },[id,install,persist,refresh]);

  useEffect(()=>{
    let freshSeed=false;
    try{
      const savedView=JSON.parse(localStorage.getItem(viewKey)||'null') as AttemptView|null;
      const savedState=JSON.parse(localStorage.getItem(stateKey)||'null') as StoredState|null;
      let loadedView:AttemptView|null=null;
      let loadedState:StoredState|null=null;
      if(savedView?.id===id&&savedView.status==='in_progress'&&Array.isArray(savedView.questions)){
        loadedView=savedState?.revision!==undefined?{...savedView,revision:savedState.revision}:savedView;
        loadedState=savedState;
        viewPersisted.current=true;
      }else{
        const local=JSON.parse(localStorage.getItem(legacyKey)||'null') as Stored|null;
        if(local?.view?.id===id&&local.view.status==='in_progress'&&Array.isArray(local.view.questions)){
          loadedView=local.view;
          loadedState={revision:local.view.revision,answers:local.answers||{},pending:local.pending||{},index:local.index||0,savedAt:local.savedAt,remainingMs:local.remainingMs};
        }
      }
      if(loadedView){
        viewRef.current=loadedView;
        answersRef.current=loadedState?.answers||{};
        pending.current=loadedState?.pending||{};
        indexRef.current=Math.max(0,Math.min(loadedState?.index||0,249));
        setView(loadedView);
        setAnswers(answersRef.current);
        setIndex(indexRef.current);
        freshSeed=Boolean(loadedState?.savedAt&&Date.now()-loadedState.savedAt<5000);
        setMessage(freshSeed?'All answers saved':'Saved on this device · reconnecting…');
        if(loadedView.deadline_at){
          const baseRem=loadedState?.remainingMs??new Date(loadedView.deadline_at).getTime()-new Date(loadedView.server_now).getTime();
          const elapsed=loadedState?.savedAt?Math.max(0,Date.now()-loadedState.savedAt):0;
          const nextAnchor={remaining:Math.max(0,baseRem-elapsed),at:performance.now()};
          anchor.current=nextAnchor;
          setTimerAnchor(nextAnchor);
          setExpired(nextAnchor.remaining===0);
        }
      }
    }catch{}
    if(!freshSeed)void refresh();
    const reconnect=()=>void sync();
    const interval=setInterval(()=>void sync(),15000);
    window.addEventListener('online',reconnect);
    const unload=(event:BeforeUnloadEvent)=>{if(Object.keys(pending.current).length){persist();event.preventDefault();}};
    window.addEventListener('beforeunload',unload);
    return()=>{
      clearInterval(interval);
      window.removeEventListener('online',reconnect);
      window.removeEventListener('beforeunload',unload);
    };
  },[id,refresh,legacyKey,viewKey,stateKey,sync,persist]);

  const handleExpire=useCallback(()=>{
    setExpired(true);
    void sync('submit');
  },[sync]);

  useEffect(()=>{
    if(!Object.keys(pending.current).length)return;
    const debounce=setTimeout(()=>void sync(),800);
    return()=>clearTimeout(debounce);
  },[answers,sync]);

  const choose=useCallback((questionId:string,token:string|null)=>{
    answersRef.current={...answersRef.current,[questionId]:token};
    pending.current[questionId]=token;
    setAnswers(answersRef.current);
    setMessage('Saved on this device · syncing…');
    if(token)recordStudyActivity();
    persist();
  },[persist]);

  const go=useCallback((next:number)=>{
    indexRef.current=next;
    setIndex(next);
    setNavigatorOpen(false);
    persist();
    window.scrollTo(0,0);
    requestAnimationFrame(()=>heading.current?.focus({preventScroll:true}));
  },[persist]);

  // Desktop keyboard shortcuts: A-D to pick option, Left/Right arrows to move, F to flag
  useEffect(()=>{
    if(!view||view.status==='submitted')return;
    const onKey=(e:KeyboardEvent)=>{
      if(e.metaKey||e.ctrlKey||e.altKey)return;
      const tag=(e.target as HTMLElement)?.tagName;
      if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||submitDialog.current?.open)return;
      const cur=view.questions[indexRef.current];
      if(!cur)return;
      const k=e.key.toLowerCase();
      if(k==='arrowright'&&indexRef.current<view.questions.length-1){e.preventDefault();go(indexRef.current+1);}
      else if(k==='arrowleft'&&indexRef.current>0){e.preventDefault();go(indexRef.current-1);}
      else if(k==='f'){e.preventDefault();toggleFlag(cur.id);}
      else if(['a','b','c','d'].includes(k)&&!expired&&!submitting&&!conflict){
        const idx='abcd'.indexOf(k);
        if(cur.options[idx]){e.preventDefault();choose(cur.id,cur.options[idx].id);}
      }
    };
    window.addEventListener('keydown',onKey);
    return()=>window.removeEventListener('keydown',onKey);
  },[view,expired,submitting,conflict,go,choose,toggleFlag]);

  const answered=useMemo(()=>view?view.questions.filter(q=>answers[q.id]).length:0,[view,answers]);
  const flaggedCount=useMemo(()=>view?view.questions.filter(q=>flagged[q.id]).length:0,[view,flagged]);

  const jumpNextUnanswered=useCallback(()=>{
    const cur=viewRef.current;
    if(!cur)return;
    const len=cur.questions.length;
    for(let offset=1;offset<=len;offset++){
      const i=(indexRef.current+offset)%len;
      if(!answersRef.current[cur.questions[i].id]){
        go(i);
        return;
      }
    }
  },[go]);

  if(!view){
    return (
      <main className="loading-state">
        <Brand/>
        <span className="spinner"/>
        <h1>Preparing your exam hall</h1>
        <p role="status">{error||message}</p>
        <button className="button primary" onClick={()=>void refresh()}>Retry connection</button>
        <Link href="/">Back to library</Link>
      </main>
    );
  }
  if(view.status==='submitted')return <Results id={id} expiredAway={expiredAway}/>;
  const current=view.questions[index];
  if(!current)return null;

  const disabled=expired||submitting||conflict;
  const isFlagged=Boolean(flagged[current.id]);

  return (
    <div className="exam-shell">
      <header className="exam-header">
        <Brand/>
        <div className="exam-title">
          {view.title}
          <span>{answered} of {view.questions.length} answered</span>
        </div>
        <div className="exam-header-right">
          <ExamTimer anchor={timerAnchor} onExpire={handleExpire}/>
          <ThemeToggle/>
        </div>
      </header>

      <div className="exam-progress" aria-hidden="true">
        <div style={{width:`${(answered/view.questions.length)*100}%`}}/>
      </div>

      <main className="exam-layout">
        <section className="question-panel">
          <div className="question-meta">
            <span className="eyebrow">
              QUESTION {String(index+1).padStart(2,'0')} <span className="muted">/ {view.questions.length}</span>
            </span>
            <div className="question-meta-actions">
              <button
                type="button"
                className={`flag-button ${isFlagged?'flagged':''}`}
                onClick={()=>toggleFlag(current.id)}
                aria-pressed={isFlagged}
              >
                <span aria-hidden="true">⚑</span> {isFlagged?'Flagged':'Flag'}
              </button>
              <button
                type="button"
                className="navigator-toggle"
                onClick={()=>setNavigatorOpen(!navigatorOpen)}
              >
                Grid ({answered}/{view.questions.length})
              </button>
            </div>
          </div>

          <div key={current.id} className="question-animate">
            <h1 ref={heading} tabIndex={-1} className="question-text">{current.text}</h1>
            <p className="answer-instruction">Select the single best answer.</p>
            <fieldset className="options" disabled={disabled}>
              <legend className="sr-only">Answer options</legend>
              {current.options.map((opt,i)=>(
                <label
                  className={`answer-option ${answers[current.id]===opt.id?'selected':''}`}
                  key={opt.id}
                >
                  <input
                    type="radio"
                    name={current.id}
                    value={opt.id}
                    checked={answers[current.id]===opt.id}
                    onChange={()=>choose(current.id,opt.id)}
                  />
                  <span className="option-letter" aria-hidden="true">{'ABCD'[i]}</span>
                  <span className="option-text">{opt.text}</span>
                  <span className="selection-indicator" aria-hidden="true">
                    {answers[current.id]===opt.id?'✓':''}
                  </span>
                </label>
              ))}
            </fieldset>
          </div>

          <div className="answer-tools">
            <button type="button" disabled={disabled||!answers[current.id]} onClick={()=>choose(current.id,null)}>
              Clear answer
            </button>
            <span className="save-state" role="status">{saving?'Saving…':message}</span>
          </div>

          {storageError&&(
            <p className="notice" role="alert">
              Device storage is unavailable. Keep this tab open and stay connected to save answers online.
            </p>
          )}
          {error&&(
            <div className="notice error" role="alert">
              {error}
              {conflict?(
                <button className="text-button" onClick={()=>void refresh(true)}>Reload saved answers</button>
              ):(
                <button className="text-button" onClick={()=>void sync(expired?'submit':'save')}>Retry connection</button>
              )}
            </div>
          )}
          {expired&&(
            <p className="notice" role="status">
              Time is up. Submitting the answers received before your deadline…
            </p>
          )}

          <div className="question-navigation">
            <button type="button" className="button secondary" disabled={index===0} onClick={()=>go(index-1)}>
              ← Previous
            </button>
            {index<view.questions.length-1?(
              <button type="button" className="button primary" onClick={()=>go(index+1)}>
                Next question →
              </button>
            ):(
              <button type="button" className="button primary" disabled={disabled} onClick={()=>submitDialog.current?.showModal()}>
                Review &amp; submit
              </button>
            )}
          </div>
          <p className="exam-hint">Shortcuts: A–D to answer · ← / → to navigate · F to flag for review</p>
        </section>

        {navigatorOpen&&(
          <div className="sidebar-backdrop" aria-hidden="true" onClick={()=>setNavigatorOpen(false)}/>
        )}

        <aside className={`question-sidebar ${navigatorOpen?'open':''}`} aria-label="Question navigator">
          <div className="sidebar-heading">
            <h2>Question navigator</h2>
            <button type="button" className="navigator-toggle" onClick={()=>setNavigatorOpen(false)}>Close ×</button>
          </div>
          <p>
            <strong>{answered}</strong> of {view.questions.length} answered
            {flaggedCount>0&&<> · <strong>{flaggedCount}</strong> flagged</>}
          </p>
          <div className="nav-filter-row" role="tablist" aria-label="Filter navigator">
            <button
              type="button"
              role="tab"
              aria-selected={navFilter==='all'}
              className={navFilter==='all'?'active':''}
              onClick={()=>setNavFilter('all')}
            >
              All
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={navFilter==='unanswered'}
              className={navFilter==='unanswered'?'active':''}
              onClick={()=>setNavFilter('unanswered')}
            >
              Left ({view.questions.length-answered})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={navFilter==='flagged'}
              className={navFilter==='flagged'?'active':''}
              onClick={()=>setNavFilter('flagged')}
            >
              Flagged ({flaggedCount})
            </button>
          </div>
          {answered<view.questions.length&&(
            <button type="button" className="nav-jump-btn" onClick={jumpNextUnanswered}>
              Jump to next unanswered →
            </button>
          )}
          <div className="navigator-legend">
            <span><i className="legend-answered"/>Answered</span>
            <span><i className="legend-flagged"/>Flagged</span>
            <span><i/>Unanswered</span>
          </div>
          <QuestionGrid
            questions={view.questions}
            answers={answers}
            flagged={flagged}
            index={index}
            filter={navFilter}
            onSelect={go}
          />
          <button
            type="button"
            className="button primary submit-test"
            disabled={disabled}
            onClick={()=>submitDialog.current?.showModal()}
          >
            Submit test →
          </button>
        </aside>
      </main>

      <dialog ref={submitDialog} className="start-dialog">
        <p className="eyebrow">READY TO FINISH?</p>
        <h2>Submit your attempt?</h2>
        <p>
          You have answered <strong>{answered}</strong> of {view.questions.length} questions
          {flaggedCount>0&&<> ({flaggedCount} flagged for review)</>}.
        </p>
        <p className={answered<view.questions.length?'notice':'dialog-help'}>
          {view.questions.length-answered} unanswered. Skipped questions receive no marks. You cannot change answers after submission.
        </p>
        <div className="dialog-actions">
          <button type="button" className="button secondary" onClick={()=>submitDialog.current?.close()}>Keep reviewing</button>
          <button
            type="button"
            className="button primary"
            disabled={saving||conflict}
            onClick={()=>{submitDialog.current?.close();void sync('submit');}}
          >
            Submit answers
          </button>
        </div>
      </dialog>
    </div>
  );
}
