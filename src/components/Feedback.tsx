'use client';
import {useEffect,useRef,useState} from 'react';
import {feedbackTypes,reportReasons,feedbackLabel} from '@/lib/feedback';
type Context={attemptId?:string;cbtName?:string;itemId?:string};
function FeedbackForm({attemptId,cbtName,itemId,onClose}:Context&{onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);const [type,setType]=useState(itemId?'wrong_question':'bug'),[reason,setReason]=useState('wrong_answer_key'),[message,setMessage]=useState(''),[contact,setContact]=useState(''),[name,setName]=useState(''),[website,setWebsite]=useState(''),[busy,setBusy]=useState(false),[sent,setSent]=useState(false),[error,setError]=useState('');
 useEffect(()=>{dialog.current?.showModal();},[]);
 async function send(e:React.FormEvent){e.preventDefault();if(busy)return;setBusy(true);setError('');try{
  const ua=navigator.userAgent;const device=/ipad|tablet/i.test(ua)||navigator.maxTouchPoints>1&&/Macintosh/i.test(ua)?'tablet':/mobi|iphone|android/i.test(ua)?'phone':'desktop';
  const response=await fetch('/api/feedback',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({type,message,contact,name,website,page:window.location.pathname,device_type:device,browser:ua.slice(0,300),attempt_id:attemptId||null,attempt_item_id:itemId||null,reason:itemId?reason:null})});
  const result=await response.json();if(!response.ok)throw new Error(result.error||'Unable to send feedback.');setSent(true);
 }catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 return <dialog ref={dialog} className="start-dialog feedback-dialog" aria-labelledby="feedback-heading" onCancel={e=>{if(busy)e.preventDefault();else onClose();}}><h2 id="feedback-heading">{itemId?'Report this question':'Feedback'}</h2>{sent?<><p role="status">Thanks! Your feedback has been sent.</p><button className="button primary" onClick={onClose}>Close</button></>:<form onSubmit={send}>
 {cbtName&&<p className="feedback-context">{cbtName}</p>}
 {itemId?<label>Reason<select value={reason} onChange={e=>setReason(e.target.value)}>{reportReasons.map(r=><option key={r} value={r}>{feedbackLabel(r)}</option>)}</select></label>:<label>Type<select value={type} onChange={e=>setType(e.target.value)}>{feedbackTypes.map(t=><option key={t} value={t}>{feedbackLabel(t)}</option>)}</select></label>}
 <label>Message<textarea required maxLength={1000} rows={4} value={message} onChange={e=>setMessage(e.target.value)}/></label><p className="feedback-count">{message.length}/1000</p>
 <label>Contact (optional)<input maxLength={200} value={contact} onChange={e=>setContact(e.target.value)} placeholder="Email or phone"/></label><label>Name (optional)<input maxLength={80} autoComplete="name" value={name} onChange={e=>setName(e.target.value)}/></label>
 <div className="feedback-honeypot" aria-hidden="true"><label>Leave this field empty<input name="website" tabIndex={-1} autoComplete="off" maxLength={200} value={website} onChange={e=>setWebsite(e.target.value)}/></label></div>
 <p className="feedback-context">Page, test name, device type and browser are included automatically.</p>{error&&<p className="notice error" role="alert">{error}</p>}
 <div className="dialog-actions"><button className="button secondary" type="button" disabled={busy} onClick={onClose}>Cancel</button><button className="button primary" disabled={busy}>{busy?'Sending…':'Send feedback'}</button></div></form>}</dialog>;
}
export function FeedbackLink(props:Context){const [open,setOpen]=useState(false);return <><button className={props.itemId?'question-report':'footer-feedback'} onClick={()=>setOpen(true)}>{props.itemId?'Report this question':'Feedback'}</button>{open&&<FeedbackForm {...props} onClose={()=>setOpen(false)}/>}</>;}
const WHATSAPP_URL=process.env.NEXT_PUBLIC_WHATSAPP_URL?.trim();
export function FeedbackLinks(props:Context){return <span className="footer-links"><FeedbackLink {...props}/>{WHATSAPP_URL?<a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer">Chat on WhatsApp</a>:null}</span>;}
