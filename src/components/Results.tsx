'use client';
import { useEffect,useRef,useState } from 'react';
import { Brand,Credit } from './Brand';
import { FeedbackLink } from './Feedback';
import ThemeToggle from './ThemeToggle';
import { rememberResult } from '@/lib/device-status';
import type { ResultsView } from '@/lib/types';

export default function Results({id,expiredAway=false}:{id:string;expiredAway?:boolean}){
  const [data,setData]=useState<ResultsView|null>(null);
  const [page,setPage]=useState(1);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [retry,setRetry]=useState(0);
  const [locked,setLocked]=useState(false);
  const [shareNote,setShareNote]=useState('');
  const [ringReady,setRingReady]=useState(false);
  const reviewHeading=useRef<HTMLHeadingElement>(null);

  useEffect(()=>{window.scrollTo(0,0);},[id]);

  useEffect(()=>{
    let active=true;
    const controller=new AbortController();
    setBusy(true);
    setError('');
    void fetch(`/api/attempts/${id}/results?page=${page}`,{cache:'no-store',signal:controller.signal})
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
  },[id,page,retry]);

  function go(next:number){
    setPage(next);
    requestAnimationFrame(()=>{
      reviewHeading.current?.focus();
      reviewHeading.current?.scrollIntoView({block:'start'});
    });
  }

  async function shareScore(){
    if(!data)return;
    const status=data.passed?'PASSED':'Practicing';
    const text=`I just scored ${data.percentage.toFixed(1)}% (${data.correct}/${data.total} — ${status}) on ${data.title} on KlinIQ! Test yourself: ${window.location.origin}`;
    try{
      if(navigator.share){
        await navigator.share({title:`KlinIQ · ${data.title} Score`,text,url:window.location.origin});
        return;
      }
      await navigator.clipboard.writeText(text);
      setShareNote('Score copied — paste in WhatsApp!');
      setTimeout(()=>setShareNote(''),3200);
    }catch{
      setShareNote('Ready to share your score!');
      setTimeout(()=>setShareNote(''),2500);
    }
  }

  const radius=72;
  const circumference=2*Math.PI*radius;
  const dashOffset=data&&ringReady?circumference*(1-Math.min(100,Math.max(0,data.percentage))/100):circumference;

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Brand/>
          <div className="header-right">
            <span className="header-note">Performance &amp; Clinical Review</span>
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
                  <a className="button primary" href={`/attempt/${id}`}>Return to your test</a>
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
                <p className="eyebrow">KLINIQ SCORE REPORT</p>
                <h1>{data.display_name?`${data.display_name}, here’s your result.`:'Here’s how you did.'}</h1>
                <p>{data.title} · {data.submission_reason==='time_limit'?'Time limit reached':'Attempt completed'}</p>
                <div className="result-actions-row">
                  <span className={`result-outcome ${data.passed?'pass':'fail'}`}>
                    {data.passed?'✓ Passed':'Keep pushing'} · Pass mark {data.pass_mark}%
                  </span>
                  <button type="button" className="button secondary" style={{minHeight:36,padding:'6px 14px',fontSize:13}} onClick={()=>void shareScore()}>
                    {shareNote||'Share score'}
                  </button>
                </div>
              </div>

              <div className="score-ring-wrap" aria-label={`${data.correct} correct out of ${data.total}, ${data.percentage.toFixed(1)} percent`}>
                <svg className="score-ring-svg" viewBox="0 0 168 168" aria-hidden="true">
                  <circle className="score-ring-track" cx="84" cy="84" r={radius}/>
                  <circle
                    className={`score-ring-fill ${data.passed?'pass':'fail'}`}
                    cx="84"
                    cy="84"
                    r={radius}
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <div className="score-ring-center">
                  <strong>{data.percentage.toFixed(1)}<span>%</span></strong>
                  <p>{data.correct} / {data.total}</p>
                </div>
              </div>
            </section>

            <div className="result-metrics">
              <div className="metric-correct"><strong>{data.correct}</strong><span>Correct</span></div>
              <div className="metric-wrong"><strong>{data.wrong}</strong><span>Incorrect</span></div>
              <div className="metric-skipped"><strong>{data.skipped}</strong><span>Skipped</span></div>
            </div>

            <section className="results-review" aria-busy={busy}>
              <div className="section-heading">
                <div>
                  <p className="eyebrow">CLINICAL RATIONALES</p>
                  <h2 ref={reviewHeading} tabIndex={-1}>Missed &amp; skipped review</h2>
                </div>
                <span className="pill">{data.review_total} to revisit</span>
              </div>
              <p className="section-description">Review every incorrect or skipped question with its full clinical rationale.</p>

              {error&&(
                <div className="notice error" role="alert">
                  {error}
                  <button className="text-button" onClick={()=>setRetry(v=>v+1)}>Retry this page</button>
                </div>
              )}
              {busy&&<p role="status" className="review-loading">Loading review…</p>}
              {!busy&&data.review_total===0&&(
                <div className="review-card">
                  <h3>Perfect score — every question correct!</h3>
                  <p style={{marginTop:8,color:'var(--muted)'}}>Outstanding clinical command. Your next CBT is ready whenever you are.</p>
                </div>
              )}
              {!busy&&data.page===page&&data.questions.map(q=>(
                <article className="review-card" key={q.id}>
                  <div className="review-card-heading">
                    <span className="eyebrow">QUESTION {q.position}</span>
                    <span className={`review-label ${q.skipped?'skipped':'incorrect'}`}>
                      {q.skipped?'Skipped':'Incorrect'}
                    </span>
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
                        <small>{o.id===q.correct_option?'✓ Correct':o.id===q.selected?'Your answer':''}</small>
                      </div>
                    ))}
                  </div>
                  {q.skipped&&<p className="skipped-note">Your answer: skipped</p>}
                  <div className="explanation">
                    <strong>Clinical rationale</strong>
                    <p>{q.explanation}</p>
                  </div>
                  <FeedbackLink attemptId={id} cbtName={data.title} itemId={q.id}/>
                </article>
              ))}
              {data.review_total>10&&(
                <nav className="pagination" aria-label="Review pages">
                  <button className="button secondary" disabled={busy||page===1} onClick={()=>go(page-1)}>← Previous</button>
                  <span>Page {page} of {Math.ceil(data.review_total/data.page_size)}</span>
                  <button className="button secondary" disabled={busy||page*data.page_size>=data.review_total} onClick={()=>go(page+1)}>Next →</button>
                </nav>
              )}
            </section>

            <a className="button primary" href="/">Back to KlinIQ library →</a>
          </>
        )}
      </main>

      <Credit feedback={Boolean(data)} attemptId={id} cbtName={data?.title}/>
    </>
  );
}
