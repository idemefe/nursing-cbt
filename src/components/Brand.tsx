import { FeedbackLinks } from './Feedback';

export function Brand(){
  return (
    <a className="brand" href="/" aria-label="KlinIQ home">
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none">
          <path
            d="M3.5 13h3.6l2.2-5.2 3.1 8.4 2.3-4.6 1.6 1.4h4.2"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="brand-wordmark">
        Klin<span className="brand-iq">IQ</span>
      </span>
    </a>
  );
}

export function Credit({feedback=false,attemptId,cbtName}:{feedback?:boolean;attemptId?:string;cbtName?:string}){
  return (
    <footer className="credit">
      <div className="container credit-inner">
        <span className="credit-copy">
          <strong>KlinIQ</strong> · Built by <a href="https://x.com/eimkio" target="_blank" rel="noopener noreferrer">@eimkio</a>
        </span>
        {feedback&&<FeedbackLinks attemptId={attemptId} cbtName={cbtName}/>}
      </div>
    </footer>
  );
}
