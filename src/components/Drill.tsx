'use client';
import { useCallback,useEffect,useMemo,useState } from 'react';
import { useSearchParams } from 'next/navigation';
import ArrowIcon from './ArrowIcon';
import {
  addMissedDrill,
  readBookmarks,
  readMissedDrills,
  recordStudyActivity,
  removeBookmark,
  removeMissedDrill,
  toggleBookmark,
  type SavedBookmark,
  type StoredMissedQuestion,
} from '@/lib/study-tracker';
import type { DrillCourseSummary,DrillSession } from '@/lib/server/drills';
import type { Letter } from '@/lib/types';

const COUNTS=[10,25,50] as const;

export default function Drill({courses}:{courses:DrillCourseSummary[]}){
  const params=useSearchParams();
  const initialCourse=params.get('course')||'';

  const [selectedCourse,setSelectedCourse]=useState<string>(initialCourse);
  const [count,setCount]=useState<number>(25);
  const [query,setQuery]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [session,setSession]=useState<DrillSession|null>(null);
  const [index,setIndex]=useState(0);
  const [picks,setPicks]=useState<Record<string,Letter>>({});
  const [done,setDone]=useState(false);
  const [missedQueue,setMissedQueue]=useState<StoredMissedQuestion[]>([]);
  const [bookmarks,setBookmarks]=useState<SavedBookmark[]>([]);
  const [vaultOpen,setVaultOpen]=useState(false);

  useEffect(()=>{
    setMissedQueue(readMissedDrills());
    setBookmarks(readBookmarks());
  },[]);

  useEffect(()=>{
    if(initialCourse&&courses.some(c=>c.course===initialCourse)){
      setSelectedCourse(initialCourse);
    }
  },[initialCourse,courses]);

  const startDrill=useCallback(async(courseSlug:string,qCount:number)=>{
    if(!courseSlug||busy)return;
    setBusy(true);
    setError('');
    try{
      const res=await fetch('/api/drills',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({course:courseSlug,count:qCount}),
        cache:'no-store',
      });
      const data=await res.json();
      if(!res.ok)throw new Error(data.error||'Unable to start drill.');
      setSession(data);
      setIndex(0);
      setPicks({});
      setDone(false);
      window.scrollTo(0,0);
    }catch(e){
      setError(e instanceof Error?e.message:'Unable to start drill. Please try again.');
    }finally{
      setBusy(false);
    }
  },[busy]);

  const current=session&&!done?session.questions[index]:null;
  const picked=current?picks[current.id]:undefined;

  const choose=useCallback((letter:Letter)=>{
    if(!current||picks[current.id])return;
    setPicks(prev=>({...prev,[current.id]:letter}));
    recordStudyActivity();
    if(letter===current.correct_label){
      setMissedQueue(removeMissedDrill(current.id));
    }else{
      setMissedQueue(addMissedDrill(current,session?.label));
    }
  },[current,picks,session]);

  function startMissedReview(){
    const saved=readMissedDrills();
    if(!saved.length)return;
    setSession({
      course:'foundations',
      label:'Missed Questions Review',
      total:saved.length,
      questions:saved,
    });
    setIndex(0);
    setPicks({});
    setDone(false);
    window.scrollTo(0,0);
  }

  function startBookmarkQuiz(){
    const saved=readBookmarks();
    if(!saved.length)return;
    setSession({
      course:'foundations',
      label:'Saved Study Vault',
      total:saved.length,
      questions:saved,
    });
    setIndex(0);
    setPicks({});
    setDone(false);
    window.scrollTo(0,0);
  }

  const bookmarkedIds=useMemo(()=>new Set(bookmarks.map(b=>b.id)),[bookmarks]);

  const handleToggleBookmark=useCallback((q:DrillSession['questions'][number],label?:string)=>{
    const res=toggleBookmark(q,label);
    setBookmarks(res.list);
  },[]);

  const nextQuestion=useCallback(()=>{
    if(!session)return;
    if(index<session.questions.length-1){
      setIndex(i=>i+1);
      window.scrollTo(0,0);
    }else{
      setDone(true);
      window.scrollTo(0,0);
    }
  },[session,index]);

  // Keyboard shortcuts during active drill: A-D to answer, Enter / ArrowRight for next
  useEffect(()=>{
    if(!current)return;
    const onKey=(e:KeyboardEvent)=>{
      if(e.metaKey||e.ctrlKey||e.altKey)return;
      const tag=(e.target as HTMLElement)?.tagName;
      if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT')return;
      const k=e.key.toLowerCase();
      if(!picked&&['a','b','c','d'].includes(k)){
        e.preventDefault();
        choose(k.toUpperCase() as Letter);
      }else if(picked&&(k==='arrowright'||k==='enter')){
        e.preventDefault();
        nextQuestion();
      }
    };
    window.addEventListener('keydown',onKey);
    return()=>window.removeEventListener('keydown',onKey);
  },[current,picked,choose,nextQuestion]);

  const filteredCourses=useMemo(()=>{
    const q=query.trim().toLowerCase();
    if(!q)return courses;
    return courses.filter(c=>c.label.toLowerCase().includes(q));
  },[courses,query]);

  const activeCourseObj=useMemo(()=>courses.find(c=>c.course===selectedCourse)||null,[courses,selectedCourse]);

  // 1. Summary Screen
  if(session&&done){
    const correctCount=session.questions.filter(q=>picks[q.id]===q.correct_label).length;
    const pct=session.total?Math.round((correctCount/session.total)*1000)/10:0;
    const passed=pct>=70;
    const missed=session.questions.filter(q=>picks[q.id]!==q.correct_label);
    return (
      <div className="drill-wrap">
        <section className="result-summary">
          <div>
            <p className="eyebrow">COURSE DRILL COMPLETE</p>
            <h1>{session.label}</h1>
            <p>{correctCount} of {session.total} correct · {pct.toFixed(1)}%</p>
            <div className="result-actions-row">
              <span className={`result-outcome ${passed?'pass':'fail'}`}>
                {passed?'On track (≥ 70%)':'Needs more review'}
              </span>
              <button type="button" className="button primary" disabled={busy} onClick={()=>void startDrill(session.course,count)}>
                {busy?'Loading…':'Drill again'} <ArrowIcon/>
              </button>
              <button type="button" className="button secondary" onClick={()=>{setSession(null);setDone(false);}}>
                All courses
              </button>
            </div>
          </div>
          <div className="score-ring-wrap" aria-label={`${pct.toFixed(1)} percent`}>
            <svg className="score-ring-svg" viewBox="0 0 136 136" aria-hidden="true">
              <circle className="score-ring-track" cx="68" cy="68" r={60}/>
              <circle
                className={`score-ring-fill ${passed?'pass':'fail'}`}
                cx="68" cy="68" r={60}
                strokeDasharray={2*Math.PI*60}
                strokeDashoffset={2*Math.PI*60*(1-pct/100)}
              />
            </svg>
            <div className="score-ring-center">
              <strong>{pct.toFixed(0)}<span>%</span></strong>
              <p>{correctCount}/{session.total}</p>
            </div>
          </div>
        </section>

        {missed.length>0?(
          <section className="results-review" style={{marginTop:28}}>
            <div className="section-heading">
              <div>
                <p className="eyebrow">MISSED IN THIS DRILL</p>
                <h2>Review rationales</h2>
              </div>
              <span className="pill">{missed.length} missed</span>
            </div>
            <div style={{marginTop:14}}>
              {missed.map((q,i)=>(
                <article className="review-card" key={q.id}>
                  <div className="review-card-heading">
                    <span className="eyebrow">MISSED {i+1}</span>
                    <div className="question-meta-actions">
                      <button
                        type="button"
                        className={`flag-button ${bookmarkedIds.has(q.id)?'flagged':''}`}
                        onClick={()=>handleToggleBookmark(q,session.label)}
                        aria-pressed={bookmarkedIds.has(q.id)}
                      >
                        <span aria-hidden="true">{bookmarkedIds.has(q.id)?'★':'☆'}</span> {bookmarkedIds.has(q.id)?'Saved':'Save'}
                      </button>
                      <span className="review-label incorrect">Incorrect</span>
                    </div>
                  </div>
                  <h3>{q.text}</h3>
                  <div className="review-options">
                    {q.options.map(o=>(
                      <div
                        key={o.label}
                        className={`review-option ${o.label===q.correct_label?'correct-option':''} ${o.label===picks[q.id]&&o.label!==q.correct_label?'chosen-option':''}`}
                      >
                        <span className="option-letter">{o.label}</span>
                        <span>{o.text}</span>
                        <small>{o.label===q.correct_label?'Correct':o.label===picks[q.id]?'Yours':''}</small>
                      </div>
                    ))}
                  </div>
                  <div className="explanation">
                    <strong>Rationale</strong>
                    <p>{q.explanation}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ):(
          <div className="review-card" style={{marginTop:20}}>
            <h3>Clean sweep — 100% in {session.label}.</h3>
            <p style={{marginTop:6,fontSize:13,color:'var(--muted)'}}>Ready for another course or a full 250-question mock exam.</p>
          </div>
        )}
      </div>
    );
  }

  // 2. Active Drill Runner (Instant Feedback)
  if(session&&current){
    const answeredSoFar=Object.keys(picks).length;
    const correctSoFar=session.questions.filter(q=>picks[q.id]===q.correct_label).length;
    const isCorrect=picked===current.correct_label;

    return (
      <div className="drill-wrap">
        <div className="drill-topbar">
          <div>
            <p className="eyebrow">{session.label}</p>
            <p className="drill-counter mono">
              Question {String(index+1).padStart(2,'0')} / {session.total}
              {answeredSoFar>0&&` · ${correctSoFar}/${answeredSoFar} correct`}
            </p>
          </div>
          <div className="question-meta-actions">
            <button
              type="button"
              className={`flag-button ${bookmarkedIds.has(current.id)?'flagged':''}`}
              onClick={()=>handleToggleBookmark(current,session.label)}
              aria-pressed={bookmarkedIds.has(current.id)}
            >
              <span aria-hidden="true">{bookmarkedIds.has(current.id)?'★':'☆'}</span> {bookmarkedIds.has(current.id)?'Saved':'Save'}
            </button>
            <button type="button" className="button secondary" style={{minHeight:32,padding:'4px 10px',fontSize:12}} onClick={()=>setSession(null)}>
              Exit drill
            </button>
          </div>
        </div>

        <div className="drill-progress" aria-hidden="true">
          <div style={{width:`${((index+(picked?1:0))/session.total)*100}%`}}/>
        </div>

        <section key={current.id} className="question-panel question-animate">
          <h1 className="question-text">{current.text}</h1>
          <p className="answer-instruction">
            {picked?(isCorrect?'Correct answer.':'Not quite — review the rationale below.'):'Select the single best answer.'}
          </p>

          <div className="options">
            {current.options.map(opt=>{
              const chosen=picked===opt.label;
              const right=Boolean(picked)&&opt.label===current.correct_label;
              const wrong=Boolean(picked)&&chosen&&!right;
              return (
                <button
                  key={opt.label}
                  type="button"
                  disabled={Boolean(picked)}
                  onClick={()=>choose(opt.label)}
                  className={`answer-option drill-option ${right?'drill-correct':''} ${wrong?'drill-wrong':''}`}
                  style={{textAlign:'left',width:'100%',opacity:picked&&!right&&!wrong?0.55:1}}
                >
                  <span className="option-letter">{opt.label}</span>
                  <span className="option-text">{opt.text}</span>
                  <span className="selection-indicator" aria-hidden="true">
                    {right?'✓':wrong?'×':''}
                  </span>
                </button>
              );
            })}
          </div>

          {picked&&(
            <div className="explanation question-animate" role="status">
              <strong>Clinical rationale</strong>
              <p>{current.explanation}</p>
            </div>
          )}

          <div className="question-navigation" style={{marginTop:20}}>
            <span className="mono" style={{fontSize:12,color:'var(--muted)'}}>
              {picked?'Press Enter or Next':'Pick an option (A–D)'}
            </span>
            <button type="button" className="button primary" disabled={!picked} onClick={nextQuestion}>
              {index<session.questions.length-1?'Next question →':'See summary →'}
            </button>
          </div>
        </section>
      </div>
    );
  }

  // 3. Course Picker View
  return (
    <>
      <section className="workspace-header">
        <div className="workspace-title-row">
          <h1>Course drills</h1>
          <span className="workspace-tag mono">Instant rationales · No timer</span>
        </div>
        <p className="workspace-sub">
          Target a specific nursing course with a quick 10, 25, or 50-question practice set and immediate clinical explanations.
        </p>
      </section>

      {error&&<p className="notice error" role="alert">{error}</p>}

      {missedQueue.length>0&&!activeCourseObj&&(
        <section className="up-next-card" aria-label="Review missed questions">
          <div className="up-next-top">
            <span className="up-next-tag">
              <span className="status-dot in-progress"/>
              Spaced review · Saved on this device
            </span>
            <span className="pill">{missedQueue.length} to clear</span>
          </div>
          <div className="up-next-body">
            <div className="up-next-info">
              <h2>Review missed questions</h2>
              <p>Re-drill the exact questions you missed in recent drills. Answering one right clears it from your queue.</p>
            </div>
            <div className="up-next-actions">
              <button type="button" className="button primary" onClick={startMissedReview}>
                Review {missedQueue.length} missed <ArrowIcon/>
              </button>
            </div>
          </div>
        </section>
      )}

      {bookmarks.length>0&&!activeCourseObj&&(
        <section className="up-next-card" aria-label="Saved study vault">
          <div className="up-next-top">
            <span className="up-next-tag">
              <span className="status-dot completed"/>
              Study vault · Bookmarked on this device
            </span>
            <span className="pill">{bookmarks.length} saved</span>
          </div>
          <div className="up-next-body">
            <div className="up-next-info">
              <h2>Saved questions</h2>
              <p>Your personal high-yield rationales from drills and mock exams, ready to skim or re-quiz anytime.</p>
            </div>
            <div className="up-next-actions">
              <button type="button" className="button primary" onClick={startBookmarkQuiz}>
                Quiz saved <ArrowIcon/>
              </button>
              <button type="button" className="button secondary" onClick={()=>setVaultOpen(v=>!v)}>
                {vaultOpen?'Hide list':'Read rationales'}
              </button>
            </div>
          </div>
          {vaultOpen&&(
            <div className="vault-list">
              {bookmarks.map(item=>{
                const rightOpt=item.options.find(o=>o.label===item.correct_label);
                return (
                  <article className="vault-item" key={item.id}>
                    <div className="review-card-heading">
                      <span className="eyebrow">{item.courseLabel||'Saved'}</span>
                      <button
                        type="button"
                        className="text-button"
                        onClick={()=>setBookmarks(removeBookmark(item.id))}
                      >
                        Remove
                      </button>
                    </div>
                    <h3>{item.text}</h3>
                    {rightOpt&&<p className="vault-answer"><strong>{rightOpt.label}.</strong> {rightOpt.text}</p>}
                    <p className="vault-rationale">{item.explanation}</p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {activeCourseObj&&(
        <section className="up-next-card" aria-label="Selected course drill">
          <div className="up-next-top">
            <span className="up-next-tag">
              <span className="status-dot ready"/>
              Selected course
            </span>
            <span className="pill">{activeCourseObj.count.toLocaleString()} questions in bank</span>
          </div>
          <div className="up-next-body">
            <div className="up-next-info">
              <h2>{activeCourseObj.label}</h2>
              <p>Choose your drill length and start immediately with shuffled questions.</p>
            </div>
            <div className="up-next-actions">
              <div className="segmented" role="group" aria-label="Question count">
                {COUNTS.map(n=>(
                  <button
                    key={n}
                    type="button"
                    className={count===n?'active':''}
                    onClick={()=>setCount(n)}
                  >
                    {n} Qs
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="button primary"
                disabled={busy}
                onClick={()=>void startDrill(activeCourseObj.course,count)}
              >
                {busy?'Loading…':'Start drill'} <ArrowIcon/>
              </button>
            </div>
          </div>
        </section>
      )}

      <div className="library-toolbar">
        <div className="segmented" role="group" aria-label="Default drill length">
          {COUNTS.map(n=>(
            <button key={n} type="button" className={count===n?'active':''} onClick={()=>setCount(n)}>
              {n} questions
            </button>
          ))}
        </div>
        <div className="toolbar-right">
          <label className="library-search">
            <span className="sr-only">Filter courses</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
            </svg>
            <input
              type="search"
              placeholder="Filter courses…"
              value={query}
              onChange={e=>setQuery(e.target.value)}
            />
          </label>
        </div>
      </div>

      <div className="cbt-list list-animate">
        {filteredCourses.length===0?(
          <div className="empty-filter">No courses match "{query}".</div>
        ):(
          filteredCourses.map((c,i)=>(
            <button
              key={c.course}
              type="button"
              className="cbt-row"
              disabled={busy}
              onClick={()=>{
                setSelectedCourse(c.course);
                void startDrill(c.course,count);
              }}
            >
              <span className="cbt-row-num">{String(i+1).padStart(2,'0')}</span>
              <span className="cbt-row-main">
                <span className="cbt-row-title">{c.label}</span>
              </span>
              <span className="cbt-row-meta">{c.count.toLocaleString()} Qs</span>
              <span className="cbt-row-chevron" aria-hidden="true"><ArrowIcon/></span>
            </button>
          ))
        )}
      </div>
    </>
  );
}
