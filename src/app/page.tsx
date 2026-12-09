import Link from 'next/link';
import { Brand,Credit } from '@/components/Brand';
import Library from '@/components/Library';
import StudyBar from '@/components/StudyBar';
import ThemeToggle from '@/components/ThemeToggle';
import { listCbts } from '@/lib/server/attempts';
import { databaseConfigured } from '@/lib/server/db';
import type { CbtSummary } from '@/lib/types';

export const revalidate=60;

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
          <nav className="header-nav" aria-label="Primary navigation">
            <Link className="nav-link active" href="/" aria-current="page">Mock exams</Link>
            <Link className="nav-link" href="/drill">Course drills</Link>
            <ThemeToggle/>
          </nav>
        </div>
      </header>

      <main className="container home-main">
        <section className="workspace-header">
          <div className="workspace-title-row">
            <h1>Mock exams</h1>
            <span className="workspace-tag mono">{cbts.length} mocks · {totalQuestions.toLocaleString()} Qs · 120 min</span>
          </div>
          <p className="workspace-sub">
            Your quiet room before the exam hall. Full 250-question nursing council mocks with clinical rationales.
          </p>
          <StudyBar/>
        </section>

        <Library cbts={cbts} available={available}/>
      </main>

      <Credit feedback/>
    </>
  );
}
