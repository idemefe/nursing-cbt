import { COURSES,canonicalCourse } from '../courses';
import { requireValue } from './errors';
export const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
export function integer(value:unknown,min:number,max:number,label:string):number {
  const n=typeof value==='number'?value:typeof value==='string'&&value.trim()?Number(value):NaN;
  requireValue(Number.isSafeInteger(n)&&n>=min&&n<=max,400,`Invalid ${label}.`);return n;
}
export function filters(params:URLSearchParams){
  const search=(params.get('search')||'').trim();requireValue(search.length<=200,400,'Search is too long.');
  const course=canonicalCourse(params.get('course')||''),status=params.get('status')||'',cbt=params.get('cbt')||'';
  requireValue(!course||(COURSES as readonly string[]).includes(course),400,'Unknown course.');
  requireValue(!status||['verified','ai_generated','uncertain','needs_review'].includes(status),400,'Unknown review status.');
  requireValue(!cbt||cbt==='pool'||/^\d+$/.test(cbt)&&Number(cbt)>0&&Number(cbt)<=2147483647,400,'Unknown test.');
  const question=params.get('question')||'';requireValue(!question||uuid(question),400,'Invalid question ID.');
  return {search,course,status,cbt,question,deleted:params.get('deleted')==='true'};
}
export function whereQuestions(filter:ReturnType<typeof filters>){
  const values:unknown[]=[];const clauses=[filter.deleted?'q.deleted_at is not null':'q.deleted_at is null'];
  function add(sql:string,value:unknown){values.push(value);clauses.push(sql.replace('?',`$${values.length}`));}
  if(filter.question)add('q.id=?',filter.question);
  if(filter.search)add("q.text ilike ? escape '\\'",'%'+filter.search.replace(/[\\%_]/g,'\\$&')+'%');
  if(filter.course)add("(case when q.course='maternal-child' then 'reproductive-health' else q.course end)=?",filter.course);
  if(filter.status)add('q.review_status=?',filter.status);
  if(filter.cbt==='pool')clauses.push('q.cbt_id is null');else if(filter.cbt)add('q.cbt_id=?',Number(filter.cbt));
  return {clause:clauses.join(' and '),values};
}
