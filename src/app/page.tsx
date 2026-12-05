import { Brand,Credit } from '@/components/Brand';
import ArrowIcon from '@/components/ArrowIcon';
import Library from '@/components/Library';
import ThemeToggle from '@/components/ThemeToggle';
import { listCbts } from '@/lib/server/attempts';
import { databaseConfigured } from '@/lib/server/db';
import type { CbtSummary } from '@/lib/types';

export const dynamic='force-dynamic';

export default async function Home(){
  let available=false;
  let cbts:CbtSummary[]=Array.from({length:10},(_,i)=>({id:i+1,title:`CBT ${i+1}`,question_count:250,duration_minutes:120}));
  if(databaseConfigured()){
    try{
      cbts=await listCbts();
      available=true;
    }catch{
      /* Keep the library visible during temporary connection failures. */
    }
  }
  const totalQuestions=cbts.reduce((sum,c)=>sum+c.question_count,0);

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Brand/>
          <div className="header-right">
            <span className="header-note">
              <span className="status-dot"/>
              Clinical Licensing CBT
            </span>
            <ThemeToggle/>
          </div>
        </div>
      </header>

      <main className="container home-main">
        <section className="hero">
          <div className="hero-copy">
            <span className="hero-badge">
              <span className="status-dot"/>
              NMCN &amp; Nursing Council Exam Simulator
            </span>
            <h1>
              Master your <em>clinical licensing</em> exams.
            </h1>
            <p className="hero-description">
              Train under real 250-question timed CBT conditions with instant clinical rationales, offline resilience, and zero distractions.
            </p>
            <div className="hero-cta-row">
              <a className="button primary" href="#practice-tests">
                Start practicing <ArrowIcon/>
              </a>
            </div>
            <div className="hero-stats">
              <span className="hero-stat-pill"><strong>{cbts.length}</strong> Full CBTs</span>
              <span className="hero-stat-pill"><strong>{totalQuestions.toLocaleString()}</strong> Questions</span>
              <span className="hero-stat-pill">Offline-ready</span>
              <span className="hero-stat-pill">No account needed</span>
            </div>
          </div>

          <aside className="practice-note" aria-label="Exam simulator overview">
            <div className="note-top">
              <span className="tiny-label">REAL EXAM SIMULATION</span>
              <span className="note-chip">70% Pass Mark</span>
            </div>
            <svg className="note-graphic" viewBox="0 0 280 110" fill="none" aria-hidden="true">
              <path
                className="ecg-path"
                d="M0 74h52l14-18 16 36 22-72 20 54h38l14-15 16 15h88"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <p className="practice-note-headline">Built for high-stakes clinical clarity.</p>
            <p className="practice-note-sub">Shuffled stems, server-side timer, and full post-exam rationale review.</p>
            <div className="note-bottom">
              <span>250 Qs · 120 Mins</span>
              <span>KlinIQ Engine</span>
            </div>
          </aside>
        </section>

        <section className="library-section" id="practice-tests">
          <div className="section-heading">
            <div>
              <p className="eyebrow">PRACTICE LIBRARY</p>
              <h2>Choose your mock CBT</h2>
            </div>
            <span className="pill">{cbts.length} published tests</span>
          </div>
          <p className="section-description">
            Mixed-course licensing exams. Fresh question order on every attempt. Your progress saves automatically on this device.
          </p>
          <Library cbts={cbts} available={available}/>
        </section>

        <section className="before-start">
          <span className="info-icon" aria-hidden="true">i</span>
          <div>
            <h3>Exam tip</h3>
            <p>
              Treat each CBT like the real hall: 250 questions in 2 hours. You can flag tricky questions for review, switch between light and dark mode anytime, and review every missed question with full rationales after submitting.
            </p>
          </div>
        </section>
      </main>

      <Credit feedback/>
    </>
  );
}
