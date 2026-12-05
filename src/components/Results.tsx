'use client';
import { useEffect,useRef,useState } from 'react';
import { Brand,Credit } from './Brand';
import {FeedbackLink} from './Feedback';
import { rememberResult } from '@/lib/device-status';
import type { ResultsView } from '@/lib/types';
export default function Results({id,expiredAway=false}:{id:string;expiredAway?:boolean}){
  const [data,setData]=useState<ResultsView|null>(null),[page,setPage]=useState(1),[error,setError]=useState(''),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0),[locked,setLocked]=useState(false);
  const reviewHeading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{window.scrollTo(0,0);},[id]);
  useEffect(()=>{let active=true;const controller=new AbortController();setBusy(true);setError('');
    void fetch(`/api/attempts/${id}/results?page=${page}`,{cache:'no-store',signal:controller.signal}).then(async response=>{const next=await response.json();if(!response.ok){if(active)setLocked(response.status===409);throw new Error(next.error);}if(active){setData(next);try{rememberResult(localStorage,next);}catch{}setLocked(false);}}).catch(e=>{if(active&&e.name!=='AbortError')setError(e.message||'Unable to load results.');}).finally(()=>{if(active)setBusy(false);});
    return()=>{active=false;controller.abort();};
  },[id,page,retry]);
  function go(next:number){setPage(next);requestAnimationFrame(()=>{reviewHeading.current?.focus();reviewHeading.current?.scrollIntoView({block:'start'});});}
  return <><header className="site-header"><div className="container header-inner"><Brand/><span className="header-note">A moment to reflect. A chance to improve.</span></div></header><main className="container results-main">
    {expiredAway&&<p className="notice" role="status">Time ran out while you were away</p>}
    {!data?<section className="loading-state"><h1>Your results</h1>{error?<><p role="alert">{error}</p>{locked?<a className="button primary" href={`/attempt/${id}`}>Return to your test</a>:<button className="button primary" onClick={()=>setRetry(v=>v+1)}>Try again</button>}</>:<p role="status">Preparing your results…</p>}</section>:<>
    <section className="result-summary"><div><p className="eyebrow">PRACTICE. REFLECT. GROW.</p><h1>{data.display_name?`${data.display_name}, here’s how you did.`:'Here’s how you did.'}</h1><p>{data.title} · {data.submission_reason==='time_limit'?'Time limit reached':'Attempt completed'}</p><span className={`result-outcome ${data.passed?'pass':'fail'}`}>{data.passed?'Pass':'Fail'} · Pass mark {data.pass_mark}%</span></div><div className="score-ring" aria-label={`${data.correct} correct out of ${data.total}, ${data.percentage.toFixed(1)} percent`}><strong>{data.percentage.toFixed(1)}<span>%</span></strong><p>{data.correct} / {data.total} correct</p></div></section>
    <div className="result-metrics"><div><strong>{data.correct}</strong><span>Correct</span></div><div><strong>{data.wrong}</strong><span>Incorrect</span></div><div><strong>{data.skipped}</strong><span>Skipped</span></div></div>
    <section className="results-review" aria-busy={busy}><div className="section-heading"><div><p className="eyebrow">TURN PRACTICE INTO PROGRESS</p><h2 ref={reviewHeading} tabIndex={-1}>Your review</h2></div><span className="pill">{data.review_total} to revisit</span></div><p className="section-description">Only incorrect and skipped questions appear here.</p>
    {error&&<div className="notice" role="alert">{error}<button className="text-button" onClick={()=>setRetry(v=>v+1)}>Retry this page</button></div>}
    {busy&&<p role="status" className="review-loading">Loading review…</p>}
    {!busy&&data.review_total===0&&<div className="review-card"><h3>Every question correct.</h3><p>Well done. Your next test is ready when you are.</p></div>}
    {!busy&&data.page===page&&data.questions.map(q=><article className="review-card" key={q.id}><div className="review-card-heading"><span className="eyebrow">QUESTION {q.position}</span><span className={`review-label ${q.skipped?'skipped':'incorrect'}`}>{q.skipped?'Skipped':'Incorrect'}</span></div><h3>{q.text}</h3><div className="review-options">{q.options.map(o=><div key={o.id} className={`review-option ${o.id===q.correct_option?'correct-option':''} ${o.id===q.selected?'chosen-option':''}`}><span className="option-letter">{o.label}</span><span>{o.text}</span><small>{o.id===q.correct_option?'Correct answer':o.id===q.selected?'Your answer':''}</small></div>)}</div>{q.skipped&&<p className="skipped-note">Your answer: skipped</p>}<div className="explanation"><strong>Why this is correct</strong><p>{q.explanation}</p></div><FeedbackLink attemptId={id} cbtName={data.title} itemId={q.id}/></article>)}
    {data.review_total>10&&<nav className="pagination" aria-label="Review pages"><button className="button secondary" disabled={busy||page===1} onClick={()=>go(page-1)}>← Previous</button><span>Page {page} of {Math.ceil(data.review_total/data.page_size)}</span><button className="button secondary" disabled={busy||page*data.page_size>=data.review_total} onClick={()=>go(page+1)}>Next →</button></nav>}</section><a className="button primary" href="/">Back to practice →</a></>}
  </main><Credit feedback={Boolean(data)} attemptId={id} cbtName={data?.title}/></>;
}
