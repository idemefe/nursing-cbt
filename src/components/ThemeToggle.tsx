'use client';
import { useEffect,useState } from 'react';

export default function ThemeToggle(){
  const [dark,setDark]=useState(false);
  const [mounted,setMounted]=useState(false);

  useEffect(()=>{
    const current=document.documentElement.dataset.theme==='dark';
    setDark(current);
    setMounted(true);
  },[]);

  function toggle(){
    const next=!dark;
    setDark(next);
    const value=next?'dark':'light';
    document.documentElement.dataset.theme=value;
    try{localStorage.setItem('prehall_theme',value);}catch{}
  }

  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={toggle}
      aria-label={mounted?(dark?'Switch to light mode':'Switch to dark mode'):'Toggle colour theme'}
      title={mounted?(dark?'Light mode':'Dark mode'):'Toggle theme'}
    >
      {mounted&&dark?(
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4"/>
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>
        </svg>
      ):(
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
        </svg>
      )}
    </button>
  );
}
