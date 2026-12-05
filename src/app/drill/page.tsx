import { Suspense } from 'react';
import { Brand,Credit } from '@/components/Brand';
import Drill from '@/components/Drill';
import ThemeToggle from '@/components/ThemeToggle';
import { listDrillCourses,type DrillCourseSummary } from '@/lib/server/drills';
import { databaseConfigured } from '@/lib/server/db';

export const revalidate=60;

export default async function DrillPage(){
  let courses:DrillCourseSummary[]=[];
  if(databaseConfigured()){
    try{courses=await listDrillCourses();}catch{}
  }
  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Brand/>
          <nav className="header-nav" aria-label="Primary navigation">
            <a className="nav-link" href="/">Mock exams</a>
            <a className="nav-link active" href="/drill" aria-current="page">Course drills</a>
            <ThemeToggle/>
          </nav>
        </div>
      </header>
      <main className="container home-main">
        <Suspense fallback={<div className="loading-state"><span className="spinner"/>Loading courses…</div>}>
          <Drill courses={courses}/>
        </Suspense>
      </main>
      <Credit feedback/>
    </>
  );
}
