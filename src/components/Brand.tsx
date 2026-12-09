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
          <span>Prehall</span>
          <span className="footer-version mono">v1.2</span>
          <a
            className="footer-x"
            href="https://x.com/eimkio"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Prehall builder on X"
            title="@eimkio on X"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
            </svg>
          </a>
        </span>
        <span className="footer-links">
          <InstallApp/>
          {feedback&&<FeedbackLinks attemptId={attemptId} cbtName={cbtName}/>}
        </span>
      </div>
    </footer>
  );
}
