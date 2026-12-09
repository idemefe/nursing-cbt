'use client';
import Link from 'next/link';
import { useEffect,useMemo,useRef,useState } from 'react';
import { Brand,Credit } from './Brand';
import { FeedbackLink } from './Feedback';
import ThemeToggle from './ThemeToggle';
import { rememberResult } from '@/lib/device-status';
import { generateScoreCardBlob } from '@/lib/score-card';
import { readBookmarks,toggleBookmark,type SavedBookmark } from '@/lib/study-tracker';
import type { Letter,ResultsView,ReviewQuestion } from '@/lib/types';

export default function Results({id,expiredAway=false}:{id:string;expiredAway?:boolean}){
  const [data,setData]=useState<ResultsView|null>(null);
  const [page,setPage]=useState(1);
  const [filterKind,setFilterKind]=useState<'all'|'incorrect'|'skipped'>('all');
  const [filterCourse,setFilterCourse]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [retry,setRetry]=useState(0);
  const [locked,setLocked]=useState(false);
  const [shareNote,setShareNote]=useState('');
  const [ringReady,setRingReady]=useState(false);
  const [showAllCourses,setShowAllCourses]=useState(false);
  const [bookmarks,setBookmarks]=useState<SavedBookmark[]>([]);
  const reviewHeading=useRef<HTMLHeadingElement>(null);

  useEffect(()=>{
    window.scrollTo(0,0);
    setBookmarks(readBookmarks());
  },[id]);

  const bookmarkedIds=useMemo(()=>new Set(bookmarks.map(b=>b.id)),[bookmarks]);

  function handleBookmark(q:ReviewQuestion){
    const correctOpt=q.options.find(o=>o.id===q.correct_option);
    const res=toggleBookmark({
      id:q.id,
      text:q.text,
      options:q.options.map(o=>({label:o.label as Letter,text:o.text})),
      correct_label:(correctOpt?.label||'A') as Letter,
      explanation:q.explanation,
    },q.course_label||data?.title);
    setBookmarks(res.list);
  }

  useEffect(()=>{
    let active=true;
    const controller=new AbortController();
    setBusy(true);
    setError('');
    const qs=new URLSearchParams({page:String(page)});
    if(filterKind!=='all')qs.set('filter',filterKind);
    if(filterCourse)qs.set('course',filterCourse);
    void fetch(`/api/attempts/${id}/results?${qs.toString()}`,{cache:'no-store',signal:controller.signal})
      .then(async response=>{
        const next=await response.json();
        if(!response.ok){
          if(active)setLocked(response.status===409);
          throw new Error(next.error);
        }
        if(active){
          setData(next);
          try{rememberResult(localStorage,next);}catch{}
          setLocked(false);
          requestAnimationFrame(()=>setRingReady(true));
        }
      })
      .catch(e=>{
        if(active&&e.name!=='AbortError')setError(e.message||'Unable to load results.');
      })
      .finally(()=>{if(active)setBusy(false);});
    return()=>{active=false;controller.abort();};
  },[id,page,filterKind,filterCourse,retry]);

  function go(next:number){
    setPage(next);
    requestAnimationFrame(()=>{
      reviewHeading.current?.focus();
      reviewHeading.current?.scrollIntoView({block:'start'});
    });
  }

  async function shareScoreCard(){
    if(!data)return;
    setShareNote('Generating card…');
    try{
      const blob=await generateScoreCardBlob(data,window.location.host);
      const slug=data.title.toLowerCase().replace(/[^a-z0-9]+/g,'-');
      const file=new File([blob],`prehall-${slug}-score.png`,{type:'image/png'});
      const text=`I scored ${data.percentage.toFixed(1)}% (${data.correct}/${data.total}) on ${data.title} on Prehall. Try it: ${window.location.origin}`;
      if(navigator.canShare&&navigator.canShare({files:[file]})){
        await navigator.share({title:`Prehall · ${data.title}`,text,files:[file]});
        setShareNote('');
        return;
      }
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.href=url;
      a.download=`prehall-${slug}-score.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),4000);
      setShareNote('Score card saved!');
      setTimeout(()=>setShareNote(''),3200);
    }catch{
      await copyScoreText();
    }
  }

  async function copyScoreText(){
    if(!data)return;
    const status=data.passed?'PASSED':'Practicing';
    const text=`I scored ${data.percentage.toFixed(1)}% (${data.correct}/${data.total} — ${status}) on ${data.title} on Prehall. Try it: ${window.location.origin}`;
    try{
      await navigator.clipboard.writeText(text);
      setShareNote('Copied text');
      setTimeout(()=>setShareNote(''),2800);
    }catch{
      setShareNote('Ready to share');
      setTimeout(()=>setShareNote(''),2500);
    }
  }

  const radius=60;
  const circumference=2*Math.PI*radius;
  const dashOffset=data&&ringReady?circumference*(1-Math.min(100,Math.max(0,data.percentage))/100):circumference;

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Brand/>
          <div className="header-right">
            <span className="header-meta mono">Score report</span>
            <ThemeToggle/>
          </div>
        </div>
      </header>

      <main className="container results-main">
        {expiredAway&&<p className="notice" role="status">Time ran out while you were away — your saved answers were graded automatically.</p>}

        {!data?(
          <section className="loading-state">
            <span className="spinner"/>
            <h1>Preparing your results</h1>
            {error?(
              <>
                <p role="alert" className="error">{error}</p>
                {locked?(
                  <Link className="button primary" href={`/attempt/${id}`}>Return to your test</Link>
                ):(
                  <button className="button primary" onClick={()=>setRetry(v=>v+1)}>Try again</button>
                )}
              </>
            ):(
              <p role="status">Grading your attempt…</p>
            )}
          </section>
        ):(
          <>
            <section className="result-summary">
              <div>
                <p className="eyebrow">SCORE REPORT</p>
                <h1>{data.display_name?`${data.display_name}, here’s your result.`:'Here’s your result.'}</h1>
                <p>{data.title} · {data.submission_reason==='time_limit'?'Time limit reached':'Submitted'}</p>
                <div className="result-actions-row">
                  <span className={`result-outcome ${data.passed?'pass':'fail'}`}>
                    {data.passed?'Passed':'Not passed'} · {data.pass_mark}% mark
                  </span>
                  <button type="button" className="button primary" style={{minHeight:32,padding:'4px 12px',fontSize:12}} onClick={()=>void shareScoreCard()}>
                    {shareNote||'Share score card'}
                  </button>
                  <button type="button" className="button secondary" style={{minHeight:32,padding:'4px 12px',fontSize:12}} onClick={()=>void copyScoreText()}>
                    Copy text
                  </button>
                </div>
              </div>

              <div className="score-ring-wrap" aria-label={`${data.correct} correct out of ${data.total}, ${data.percentage.toFixed(1)} percent`}>
                <svg className="score-ring-svg" viewBox="0 0 136 136" aria-hidden="true">
                  <circle className="score-ring-track" cx="68" cy="68" r={radius}/>
                  <circle
                    className={`score-ring-fill ${data.passed?'pass':'fail'}`}
                    cx="68"
                    cy="68"
                    r={radius}
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <div className="score-ring-center">
                  <strong>{data.percentage.toFixed(1)}<span>%</span></strong>
                  <p>{data.correct}/{data.total}</p>
                </div>
              </div>
            </section>

            <div className="result-metrics">
              <div><strong>{data.correct}</strong><span>Correct</span></div>
              <div><strong>{data.wrong}</strong><span>Incorrect</span></div>
              <div><strong>{data.skipped}</strong><span>Skipped</span></div>
            </div>

            {data.course_breakdown&&data.course_breakdown.length>0&&(
              <section className="course-breakdown" aria-label="Performance by course">
                <div className="section-heading">
                  <div>
                    <p className="eyebrow">COURSE BREAKDOWN</p>
                    <h2>Focus areas</h2>
                  </div>
                  <Link className="button primary" style={{minHeight:32,padding:'4px 12px',fontSize:12}} href={`/drill?course=${encodeURIComponent(data.course_breakdown[0].course)}`}>
                    Drill weakest ({data.course_breakdown[0].percentage.toFixed(0)}%) →
                  </Link>
                </div>
                <p className="section-description">Sorted from lowest to highest accuracy so you know which courses to revise next.</p>
                <div className="course-list">
                  {(showAllCourses?data.course_breakdown:data.course_breakdown.slice(0,6)).map(c=>{
                    const tone=c.percentage>=data.pass_mark?'pass':c.percentage>=50?'warn':'danger';
                    return (
                      <div className="course-row" key={c.course}>
                        <div className="course-row-top">
                          <span className="course-row-name">{c.label}</span>
                          <span className="course-row-right">
                            <span className={`course-row-score mono ${tone}`}>
                              {c.correct}/{c.total} · {c.percentage.toFixed(0)}%
                            </span>
                            <Link className="course-drill-link" href={`/drill?course=${encodeURIComponent(c.course)}`}>
                              Drill →
                            </Link>
                          </span>
                        </div>
                        <div className="course-bar" aria-hidden="true">
                          <div className={tone} style={{width:`${Math.max(2,Math.min(100,c.percentage))}%`}}/>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {data.course_breakdown.length>6&&(
                  <button
                    type="button"
                    className="button secondary course-toggle"
                    onClick={()=>setShowAllCourses(v=>!v)}
                  >
                    {showAllCourses?'Show top 6 focus areas':`Show all ${data.course_breakdown.length} courses`}
                  </button>
                )}
              </section>
            )}

            <section className="results-review" aria-busy={busy}>
              <div className="section-heading">
                <div>
                  <p className="eyebrow">CLINICAL RATIONALES</p>
                  <h2 ref={reviewHeading} tabIndex={-1}>Missed &amp; skipped</h2>
                </div>
                <span className="pill">{data.review_total} to review</span>
              </div>
              <p className="section-description">Only incorrect and skipped questions appear below. Filter by status or course to revise faster.</p>

              {(data.wrong+data.skipped)>0&&(
                <div className="review-filters">
                  <div className="segmented" role="tablist" aria-label="Filter missed questions">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={filterKind==='all'}
                      className={filterKind==='all'?'active':''}
                      onClick={()=>{setFilterKind('all');setPage(1);}}
                    >
                      All ({data.wrong+data.skipped})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={filterKind==='incorrect'}
                      className={filterKind==='incorrect'?'active':''}
                      onClick={()=>{setFilterKind('incorrect');setPage(1);}}
                    >
                      Incorrect ({data.wrong})
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={filterKind==='skipped'}
                      className={filterKind==='skipped'?'active':''}
                      onClick={()=>{setFilterKind('skipped');setPage(1);}}
                    >
                      Skipped ({data.skipped})
                    </button>
                  </div>
                  {data.course_breakdown&&data.course_breakdown.length>1&&(
                    <select
                      className="review-course-select"
                      aria-label="Filter by course"
                      value={filterCourse}
                      onChange={e=>{setFilterCourse(e.target.value);setPage(1);}}
                    >
                      <option value="">All courses</option>
                      {data.course_breakdown.filter(c=>c.correct<c.total).map(c=>(
                        <option key={c.course} value={c.course}>
                          {c.label} ({c.total-c.correct} missed)
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {error&&(
                <div className="notice error" role="alert">
                  {error}
                  <button className="text-button" onClick={()=>setRetry(v=>v+1)}>Retry this page</button>
                </div>
              )}
              {busy&&<p role="status" className="review-loading">Loading review…</p>}
              {!busy&&data.review_total===0&&(
                <div className="review-card">
                  <h3>{filterKind==='all'&&!filterCourse?'Every question correct.':'No questions match this filter.'}</h3>
                  <p style={{marginTop:6,color:'var(--muted)',fontSize:13}}>
                    {filterKind==='all'&&!filterCourse
                      ?'Your next mock exam is ready in the library.'
                      :'Try switching back to All or choosing another course.'}
                  </p>
                </div>
              )}
              {!busy&&data.page===page&&data.questions.map(q=>(
                <article className="review-card" key={q.id}>
                  <div className="review-card-heading">
                    <span className="eyebrow">Q{q.position}{q.course_label?` · ${q.course_label}`:''}</span>
                    <div className="question-meta-actions">
                      <button
                        type="button"
                        className={`flag-button ${bookmarkedIds.has(q.id)?'flagged':''}`}
                        onClick={()=>handleBookmark(q)}
                        aria-pressed={bookmarkedIds.has(q.id)}
                      >
                        <span aria-hidden="true">{bookmarkedIds.has(q.id)?'★':'☆'}</span> {bookmarkedIds.has(q.id)?'Saved':'Save'}
                      </button>
                      <span className={`review-label ${q.skipped?'skipped':'incorrect'}`}>
                        {q.skipped?'Skipped':'Incorrect'}
                      </span>
                    </div>
                  </div>
                  <h3>{q.text}</h3>
                  <div className="review-options">
                    {q.options.map(o=>(
                      <div
                        key={o.id}
                        className={`review-option ${o.id===q.correct_option?'correct-option':''} ${o.id===q.selected?'chosen-option':''}`}
                      >
                        <span className="option-letter">{o.label}</span>
                        <span>{o.text}</span>
                        <small>{o.id===q.correct_option?'Correct':o.id===q.selected?'Yours':''}</small>
                      </div>
                    ))}
                  </div>
                  {q.skipped&&<p className="skipped-note">Your answer: skipped</p>}
                  <div className="explanation">
                    <strong>Rationale</strong>
                    <p>{q.explanation}</p>
                  </div>
                  <FeedbackLink attemptId={id} cbtName={data.title} itemId={q.id}/>
                </article>
              ))}
              {data.review_total>10&&(
                <nav className="pagination" aria-label="Review pages">
                  <button className="button secondary" disabled={busy||page===1} onClick={()=>go(page-1)}>← Previous</button>
                  <span>Page {page} / {Math.ceil(data.review_total/data.page_size)}</span>
                  <button className="button secondary" disabled={busy||page*data.page_size>=data.review_total} onClick={()=>go(page+1)}>Next →</button>
                </nav>
              )}
            </section>

            <Link className="button primary" href="/">Back to Prehall →</Link>
          </>
        )}
      </main>

      <Credit feedback={Boolean(data)} attemptId={id} cbtName={data?.title}/>
    </>
  );
}
