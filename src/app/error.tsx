'use client';
export default function ErrorPage({reset}:{reset:()=>void}){return <main className="loading-state"><h1>Let’s try that again.</h1><p>Your saved progress stays on this device.</p><button className="button primary" onClick={reset}>Try again</button></main>;}
