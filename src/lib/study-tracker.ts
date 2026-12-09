import type { DrillQuestion } from './server/drills';

const STUDY_KEY='prehall_study_v1';
const MISSED_KEY='prehall_missed_drills_v1';
const BOOKMARKS_KEY='prehall_bookmarks_v1';
const MAX_MISSED=100;
const MAX_BOOKMARKS=150;

export interface StudyState {
  examDate: string | null; // YYYY-MM-DD
  streak: number;
  lastActiveDay: string | null; // YYYY-MM-DD
}

export interface StoredMissedQuestion extends DrillQuestion {
  courseLabel?: string;
}

export interface SavedBookmark extends DrillQuestion {
  courseLabel?: string;
  savedAt: number;
}

function localDayKey(date=new Date()):string{
  const y=date.getFullYear();
  const m=String(date.getMonth()+1).padStart(2,'0');
  const d=String(date.getDate()).padStart(2,'0');
  return `${y}-${m}-${d}`;
}

function dayDiff(fromKey:string,toKey:string):number{
  const [fy,fm,fd]=fromKey.split('-').map(Number);
  const [ty,tm,td]=toKey.split('-').map(Number);
  if(!fy||!ty)return 999;
  const a=Date.UTC(fy,fm-1,fd);
  const b=Date.UTC(ty,tm-1,td);
  return Math.round((b-a)/86400000);
}

export function readStudyState():StudyState{
  try{
    const raw=JSON.parse(localStorage.getItem(STUDY_KEY)||'null');
    if(!raw||typeof raw!=='object')return {examDate:null,streak:0,lastActiveDay:null};
    const today=localDayKey();
    const last=typeof raw.lastActiveDay==='string'?raw.lastActiveDay:null;
    const rawStreak=Number.isFinite(raw.streak)?Math.max(0,Math.floor(raw.streak)):0;
    const activeStreak=last&&dayDiff(last,today)<=1?rawStreak:0;
    return {
      examDate:typeof raw.examDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(raw.examDate)?raw.examDate:null,
      streak:activeStreak,
      lastActiveDay:last,
    };
  }catch{
    return {examDate:null,streak:0,lastActiveDay:null};
  }
}

export function saveExamDate(examDate:string|null):StudyState{
  const cur=readStudyState();
  const next:StudyState={...cur,examDate:examDate&&/^\d{4}-\d{2}-\d{2}$/.test(examDate)?examDate:null};
  try{localStorage.setItem(STUDY_KEY,JSON.stringify(next));}catch{}
  return next;
}

export function recordStudyActivity():StudyState{
  const cur=readStudyState();
  const today=localDayKey();
  if(cur.lastActiveDay===today)return cur;
  const diff=cur.lastActiveDay?dayDiff(cur.lastActiveDay,today):999;
  const nextStreak=diff===1?Math.max(1,cur.streak+1):1;
  const next:StudyState={...cur,streak:nextStreak,lastActiveDay:today};
  try{localStorage.setItem(STUDY_KEY,JSON.stringify(next));}catch{}
  return next;
}

export function daysUntilExam(examDate:string|null):number|null{
  if(!examDate)return null;
  const today=localDayKey();
  return dayDiff(today,examDate);
}

export function readMissedDrills():StoredMissedQuestion[]{
  try{
    const raw=JSON.parse(localStorage.getItem(MISSED_KEY)||'[]');
    if(!Array.isArray(raw))return [];
    return raw.filter((q):q is StoredMissedQuestion=>Boolean(q&&typeof q.id==='string'&&typeof q.text==='string'&&Array.isArray(q.options)));
  }catch{
    return [];
  }
}

export function addMissedDrill(q:DrillQuestion,courseLabel?:string):StoredMissedQuestion[]{
  const list=readMissedDrills().filter(item=>item.id!==q.id);
  const next=[{...q,courseLabel},...list].slice(0,MAX_MISSED);
  try{localStorage.setItem(MISSED_KEY,JSON.stringify(next));}catch{}
  return next;
}

export function removeMissedDrill(id:string):StoredMissedQuestion[]{
  const next=readMissedDrills().filter(item=>item.id!==id);
  try{localStorage.setItem(MISSED_KEY,JSON.stringify(next));}catch{}
  return next;
}

export function readBookmarks():SavedBookmark[]{
  try{
    const raw=JSON.parse(localStorage.getItem(BOOKMARKS_KEY)||'[]');
    if(!Array.isArray(raw))return [];
    return raw.filter((q):q is SavedBookmark=>Boolean(q&&typeof q.id==='string'&&typeof q.text==='string'&&Array.isArray(q.options)));
  }catch{
    return [];
  }
}

export function toggleBookmark(q:DrillQuestion,courseLabel?:string):{list:SavedBookmark[];saved:boolean}{
  const existing=readBookmarks();
  const has=existing.some(item=>item.id===q.id);
  const next:SavedBookmark[]=has
    ?existing.filter(item=>item.id!==q.id)
    :[{...q,courseLabel,savedAt:Date.now()},...existing].slice(0,MAX_BOOKMARKS);
  try{localStorage.setItem(BOOKMARKS_KEY,JSON.stringify(next));}catch{}
  return {list:next,saved:!has};
}

export function removeBookmark(id:string):SavedBookmark[]{
  const next=readBookmarks().filter(item=>item.id!==id);
  try{localStorage.setItem(BOOKMARKS_KEY,JSON.stringify(next));}catch{}
  return next;
}
