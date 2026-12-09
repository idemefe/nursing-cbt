import Link from 'next/link';
import { FeedbackLinks } from './Feedback';
import InstallApp from './InstallApp';

export function Brand(){
  return (
    <Link className="brand" href="/" aria-label="Prehall home">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 20 20" fill="none">
          <rect x="3" y="2.5" width="14" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.6"/>
          <path d="M9.5 2.5v15M12.5 10h1.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/>
        </svg>
      </span>
      <span className="brand-wordmark">Prehall</span>
    </Link>
  );
}

export function Credit({feedback=false,attemptId,cbtName}:{feedback?:boolean;attemptId?:string;cbtName?:string}){
  return (
    <footer className="credit">
      <div className="container credit-inner">
        <span className="credit-copy">
          Prehall · Built by <a href="https://x.com/eimkio" target="_blank" rel="noopener noreferrer">@eimkio</a>
        </span>
        <span className="footer-links">
          <InstallApp/>
          {feedback&&<FeedbackLinks attemptId={attemptId} cbtName={cbtName}/>}
        </span>
      </div>
    </footer>
  );
}
