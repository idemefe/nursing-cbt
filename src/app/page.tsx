import { Brand,Credit } from '@/components/Brand';
import ArrowIcon from '@/components/ArrowIcon';
import Library from '@/components/Library';
import { listCbts } from '@/lib/server/attempts';
import { databaseConfigured } from '@/lib/server/db';
import type { CbtSummary } from '@/lib/types';
export const dynamic='force-dynamic';
export default async function Home(){
  let available=false;let cbts:CbtSummary[]=Array.from({length:10},(_,i)=>({id:i+1,title:`CBT ${i+1}`,question_count:250,duration_minutes:120}));
  if(databaseConfigured()){try{cbts=await listCbts();available=true;}catch{/* Keep the library visible during temporary connection failures. */}}
  return <><header className="site-header"><div className="container header-inner"><Brand/><span className="header-note"><span className="status-dot"/>Made for your next chapter</span></div></header>
    <main className="container home-main"><section className="hero"><div className="hero-copy"><p className="eyebrow">YOUR COUNCIL EXAM PRACTICE SPACE</p><h1 className="desktop-hero-title">A little practice.<br/><em>A lot more confidence.</em></h1><h1 className="mobile-hero-title">Practice with confidence.</h1><p className="hero-description desktop-hero-description">Make room for focused revision. Choose a test, settle in, and take it one question at a time.</p><p className="mobile-hero-description">Choose a test and begin.</p><a className="button primary" href="#practice-tests">Find your next test <ArrowIcon/></a><div className="hero-points"><span>✓ No account needed</span><span>✓ Progress saved as you go</span></div></div>
    <aside className="practice-note"><div className="note-top"><span className="tiny-label">A MOMENT FOR YOUR FUTURE</span><span aria-hidden="true">✦</span></div><svg className="note-graphic" viewBox="0 0 280 125" fill="none" aria-hidden="true"><path d="M0 90h60l16-22 18 41 24-79 22 59h36l14-17 16 18h74" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/><circle cx="118" cy="30" r="11" stroke="currentColor" opacity=".25"/></svg><p>Show up. Think it through.<br/>Keep moving forward.</p><div className="note-bottom"><span>One question at a time.</span><span>01 — ∞</span></div></aside></section>
    <p className="practice-summary">250 questions, 2 hours. Results show the questions you missed.</p><section className="library-section" id="practice-tests"><div className="section-heading"><div><p className="eyebrow">BUILD YOUR RHYTHM</p><h2>Your practice library</h2></div><span className="pill">{cbts.length} practice tests</span></div><p className="section-description">Mixed-course questions. A fresh order every attempt. Start wherever you like.</p><Library cbts={cbts} available={available}/></section>
    <section className="before-start"><span className="info-icon" aria-hidden="true">i</span><div><h3>Before you begin</h3><p>Allow yourself a quiet space and enough time. You can move between questions and change your answers before submitting.</p></div></section></main><Credit feedback/></>;
}
