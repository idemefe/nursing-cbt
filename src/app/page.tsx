import { Brand,Credit } from '@/components/Brand';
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
            <span className="header-meta mono">{cbts.length} exams · {totalQuestions.toLocaleString()} Qs</span>
            <ThemeToggle/>
          </div>
        </div>
      </header>

      <main className="container home-main">
        <section className="workspace-header">
          <h1>Before the exam hall.</h1>
          <p className="workspace-sub">
            Timed 250-question nursing council mocks with full clinical rationales and automatic device sync.
          </p>
          <div className="workspace-meta-line">
            <span>{cbts.length} full CBTs</span>
            <span>·</span>
            <span>{totalQuestions.toLocaleString()} questions</span>
            <span>·</span>
            <span>120 min · 70% pass</span>
            <span>·</span>
            <span>No account required</span>
          </div>
        </section>

        <Library cbts={cbts} available={available}/>
      </main>

      <Credit feedback/>
    </>
  );
}
