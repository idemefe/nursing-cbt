'use client';
import { createContext,useContext,useEffect,useRef } from 'react';
import { COURSES } from '@/lib/courses';
export class AdminRequestError extends Error {constructor(message:string,public status:number){super(message);}}
export type AdminApi=<T>(path:string,options?:RequestInit)=>Promise<T>;
export const AdminContext=createContext<{api:AdminApi;notify:(message:string)=>void}|null>(null);
export function useAdmin(){const context=useContext(AdminContext);if(!context)throw new Error('Admin context required');return context;}
export function courseName(slug:string){return (slug==='maternal-child'?'reproductive-health':slug).split('-').map(s=>s[0].toUpperCase()+s.slice(1)).join(' ');}
export function Modal({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{ref.current?.showModal();},[]);
 return <dialog ref={ref} className="admin-dialog" onCancel={onClose}><div className="modal-heading"><h2>{title}</h2><button type="button" aria-label="Close dialog" onClick={onClose}>×</button></div>{children}</dialog>;
}
export function ErrorMessage({message}:{message:string}){return message?<p className="notice error" role="alert">{message}</p>:null;}
export const statusName=(s:string)=>({ai_generated:'AI-generated',needs_review:'Needs review',uncertain:'Uncertain',verified:'Verified'}[s]||s);
export interface QuestionFilter {search:string;course:string;status:string;cbt:string;deleted:boolean;}
export const emptyFilter:QuestionFilter={search:'',course:'',status:'',cbt:'',deleted:false};
export function filterParams(f:QuestionFilter){const p=new URLSearchParams();if(f.search)p.set('search',f.search);if(f.course)p.set('course',f.course);if(f.status)p.set('status',f.status);if(f.cbt)p.set('cbt',f.cbt);if(f.deleted)p.set('deleted','true');return p;}
export function Filters({value,onChange,onApply,cbts}:{value:QuestionFilter;onChange:(v:QuestionFilter)=>void;onApply?:()=>void;cbts:{id:number;title:string;deleted_at:string|null}[]}){
 return <form className="admin-filters" onSubmit={e=>{e.preventDefault();onApply?.();}}><label>Search questions<input value={value.search} maxLength={200} onChange={e=>onChange({...value,search:e.target.value})} placeholder="Search wording"/></label><label>Course<select value={value.course} onChange={e=>onChange({...value,course:e.target.value})}><option value="">All courses</option>{COURSES.map(c=><option key={c} value={c}>{courseName(c)}</option>)}</select></label><label>Review status<select value={value.status} onChange={e=>onChange({...value,status:e.target.value})}><option value="">All statuses</option>{['verified','ai_generated','uncertain','needs_review'].map(s=><option key={s} value={s}>{statusName(s)}</option>)}</select></label><label>Test<select value={value.cbt} onChange={e=>onChange({...value,cbt:e.target.value})}><option value="">All questions</option><option value="pool">Unallocated pool</option>{cbts.filter(c=>!c.deleted_at).map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select></label><label className="check-label"><input type="checkbox" checked={value.deleted} onChange={e=>onChange({...value,deleted:e.target.checked})}/>Deleted only</label>{onApply&&<button className="button primary" type="submit">Apply filters</button>}</form>;
}
export function Pagination({page,total,size,busy,onPage}:{page:number;total:number;size:number;busy:boolean;onPage:(n:number)=>void}){return <nav className="pagination" aria-label="Admin pages"><button className="button secondary" disabled={busy||page===1} onClick={()=>onPage(page-1)}>← Previous</button><span>Page {page} of {Math.max(1,Math.ceil(total/size))} · {total} items</span><button className="button secondary" disabled={busy||page*size>=total} onClick={()=>onPage(page+1)}>Next →</button></nav>;}
