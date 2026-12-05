import 'server-only';
import { database } from './db';
import { requireValue } from './errors';
import { shuffle } from './attempt-core';
import { COURSES,canonicalCourse,courseLabel,type Course } from '../courses';
import type { Letter } from '../types';

export interface DrillCourseSummary {
  course: Course;
  label: string;
  count: number;
}

export interface DrillQuestion {
  id: string;
  text: string;
  options: { label: Letter; text: string }[];
  correct_label: Letter;
  explanation: string;
}

export interface DrillSession {
  course: Course;
  label: string;
  total: number;
  questions: DrillQuestion[];
}

const VALID_COUNTS=new Set([10,25,50]);
const LETTERS:Letter[]=['A','B','C','D'];

export async function listDrillCourses():Promise<DrillCourseSummary[]> {
  const rows=(await database().query(
    `select course, count(*)::int as n
     from private.questions
     where deleted_at is null and review_status in ('verified','ai_generated')
     group by course`
  )).rows;
  const counts=new Map<string,number>();
  for(const r of rows){
    const key=canonicalCourse(String(r.course));
    counts.set(key,(counts.get(key)||0)+Number(r.n));
  }
  return COURSES
    .map(course=>({course,label:courseLabel(course),count:counts.get(course)||0}))
    .filter(c=>c.count>0)
    .sort((a,b)=>a.label.localeCompare(b.label));
}

export async function createDrill(rawCourse:string,rawCount:number):Promise<DrillSession> {
  const course=canonicalCourse(String(rawCourse||'').trim()) as Course;
  requireValue((COURSES as readonly string[]).includes(course),400,'Select a valid nursing course.');
  const count=VALID_COUNTS.has(Number(rawCount))?Number(rawCount):25;
  const matchCourses=course==='reproductive-health'?['reproductive-health','maternal-child']:[course];

  const rows=(await database().query(
    `select id, text, options, correct_answer, explanation
     from private.questions
     where deleted_at is null
       and review_status in ('verified','ai_generated')
       and course = any($1::text[])
     order by random()
     limit $2`,
    [matchCourses,count]
  )).rows;

  requireValue(rows.length>0,404,'No verified questions are available for this course yet.');

  const questions:DrillQuestion[]=rows.map(row=>{
    const opts=row.options as Record<Letter,string>;
    const origKey=row.correct_answer as Letter;
    const shuffledKeys=shuffle([...LETTERS]);
    let correct_label:Letter='A';
    const options=shuffledKeys.map((k,idx)=>{
      const label=LETTERS[idx];
      if(k===origKey)correct_label=label;
      return {label,text:opts[k]};
    });
    return {
      id:String(row.id),
      text:String(row.text),
      options,
      correct_label,
      explanation:String(row.explanation||''),
    };
  });

  return {
    course,
    label:courseLabel(course),
    total:questions.length,
    questions,
  };
}
