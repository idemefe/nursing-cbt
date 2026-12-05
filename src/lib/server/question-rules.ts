import { createHash } from 'node:crypto';
import { COURSES,canonicalCourse } from '../courses';
import type { QuestionImport } from '../types';
export function normalise(text:string) {
  return text.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[^\p{L}\p{N}+%µμ°<>/=.-]+/gu,' ').replace(/\s+/g,' ').trim().replace(/[.?!]+$/,'');
}
export function stemHash(q:Pick<QuestionImport,'text'>) {return createHash('sha256').update(normalise(q.text)).digest('hex');}
export function contentHash(q:QuestionImport) {
  return createHash('sha256').update(JSON.stringify([normalise(q.text),Object.values(q.options).map(normalise).sort(),normalise(q.options[q.correct_answer])])).digest('hex');
}
export function validateQuestion(input:unknown):QuestionImport {
  if(!input||typeof input!=='object')throw new Error('Question must be an object');
  const q=input as QuestionImport;
  if(!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(q.id??''))throw new Error('Invalid question ID');
  if(typeof q.text!=='string'||q.text.trim().length<5||q.text.length>5000)throw new Error('Invalid question text');
  if(!q.options||Object.keys(q.options).sort().join('')!=='ABCD'||Object.values(q.options).some(v=>typeof v!=='string'||!v.trim()||v.length>2000))throw new Error('Exactly four non-empty options are required');
  if(new Set(Object.values(q.options).map(normalise)).size!==4)throw new Error('Options must be distinct');
  if(Object.values(q.options).some(v=>/\b(?:all|none) of (?:the )?(above|these)\b/i.test(v)))throw new Error('All/none-of-the-above options require review');
  if(!['A','B','C','D'].includes(q.correct_answer))throw new Error('Invalid answer');
  if(typeof q.explanation!=='string'||!q.explanation.trim()||q.explanation.trim().split(/\s+/).length>25||!/[.!?]$/.test(q.explanation.trim())||/(?<=[.!?])\s+[A-Z]/.test(q.explanation.trim()))throw new Error('Explanation must be one sentence of at most25words');
  if(!(COURSES as readonly string[]).includes(canonicalCourse(q.course)))throw new Error('Unknown course');
  if(!['mcq','short','calc','essay','unanswered'].includes(q.source_type))throw new Error('Invalid source type');
  if(!['verified','ai_generated','uncertain','needs_review'].includes(q.review_status))throw new Error('Invalid review status');
  if(q.cbt_id!==null&&(!Number.isSafeInteger(q.cbt_id)||q.cbt_id<1))throw new Error('Invalid CBT ID');
  return {id:q.id,text:q.text.trim(),options:{A:q.options.A.trim(),B:q.options.B.trim(),C:q.options.C.trim(),D:q.options.D.trim()},correct_answer:q.correct_answer,explanation:q.explanation.trim(),course:canonicalCourse(q.course) as QuestionImport['course'],source_type:q.source_type,review_status:q.review_status,cbt_id:q.cbt_id};
}
// Imports never silently elevate an item to verified; the authenticated verification action does that.
export function importStatus(q:QuestionImport) {return q.review_status==='verified'?'needs_review':q.review_status;}
