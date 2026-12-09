'use client';
import { useEffect,useRef,useState } from 'react';
import { daysUntilExam,readStudyState,saveExamDate,type StudyState } from '@/lib/study-tracker';

export default function StudyBar(){
  const [state,setState]=useState<StudyState>({examDate:null,streak:0,lastActiveDay:null});
  const [mounted,setMounted]=useState(false);
  const [draftDate,setDraftDate]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);

  useEffect(()=>{
    const sync=()=>{
      const s=readStudyState();
      setState(s);
      setDraftDate(s.examDate||'');
      setMounted(true);
    };
    sync();
    window.addEventListener('focus',sync);
    window.addEventListener('storage',sync);
    return()=>{
      window.removeEventListener('focus',sync);
      window.removeEventListener('storage',sync);
    };
  },[]);

  if(!mounted)return null;

  const days=daysUntilExam(state.examDate);
  const countdownText=
    days===null?'Set exam date'
    :days>1?`${days} days to exam`
    :days===1?'1 day to exam'
    :days===0?'Exam day'
    :'Update exam date';

  function openPicker(){
    setDraftDate(state.examDate||'');
    dialog.current?.showModal();
  }

  function handleSave(e:React.FormEvent){
    e.preventDefault();
    setState(saveExamDate(draftDate||null));
    dialog.current?.close();
  }

  function handleClear(){
    setState(saveExamDate(null));
    setDraftDate('');
    dialog.current?.close();
  }

  return (
    <>
      <div className="study-bar" aria-label="Study tracker">
        <button type="button" className={`study-pill ${days!==null&&days>=0?'active':''}`} onClick={openPicker}>
          <span className={`status-dot ${days!==null&&days>=0&&days<=14?'in-progress':days!==null&&days>=0?'completed':''}`}/>
          <span className="mono">{countdownText}</span>
        </button>
        {state.streak>0&&(
          <span className="study-pill streak mono" title="Consecutive days practiced on this device">
            {state.streak}-day streak
          </span>
        )}
      </div>

      <dialog ref={dialog} className="start-dialog">
        <p className="eyebrow">EXAM COUNTDOWN</p>
        <h2>When is your council exam?</h2>
        <p>Saved privately on this device to keep your revision focused.</p>
        <form onSubmit={handleSave}>
          <label htmlFor="exam-date-input">Exam date</label>
          <input
            id="exam-date-input"
            type="date"
            value={draftDate}
            onChange={e=>setDraftDate(e.target.value)}
          />
          <div className="dialog-actions">
            {state.examDate&&(
              <button type="button" className="text-button" style={{marginRight:'auto'}} onClick={handleClear}>
                Clear date
              </button>
            )}
            <button type="button" className="button secondary" onClick={()=>dialog.current?.close()}>Cancel</button>
            <button type="submit" className="button primary">Save date</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
