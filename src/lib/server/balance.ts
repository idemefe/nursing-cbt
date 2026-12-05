import { COURSES, canonicalCourse, type Course } from '../courses';
export type Candidate={id:string;course:Course};
// Constrained largest-remainder quotas. Never fill a missing course quota with unrelated questions.
export function planCbt(pool:Candidate[],bank:Candidate[],size=250) {
  const available=Object.fromEntries(COURSES.map(c=>[c,pool.filter(q=>canonicalCourse(q.course)===c).length])) as Record<Course,number>;
  const missing=COURSES.filter(c=>available[c]===0);
  const total=bank.length;
  const weights=Object.fromEntries(COURSES.map(c=>[c,total?bank.filter(q=>canonicalCourse(q.course)===c).length/total:0])) as Record<Course,number>;
  const quotas=Object.fromEntries(COURSES.map(c=>[c,Math.max(1,Math.floor(size*weights[c]))])) as Record<Course,number>;
  if(Object.values(quotas).reduce((a,b)=>a+b,0)>size)return {ids:[] as string[],quotas,shortfall:Math.max(0,size-pool.length),missing,shortages:[],balance_conflict:true};
  while(Object.values(quotas).reduce((a,b)=>a+b,0)<size){
    const candidates=COURSES.filter(c=>quotas[c]<Math.max(1,Math.ceil(size*weights[c]-1e-9))).sort((a,b)=>(size*weights[b]-quotas[b])-(size*weights[a]-quotas[a])||a.localeCompare(b));if(!candidates.length)return {ids:[] as string[],quotas,shortfall:Math.max(0,size-pool.length),missing,shortages:[],balance_conflict:true};quotas[candidates[0]]++;
  }
  const shortages=COURSES.filter(c=>available[c]<quotas[c]).map(course=>({course,required:quotas[course],available:available[course],shortfall:quotas[course]-available[course]}));
  if(pool.length<size||shortages.length)return {ids:[] as string[],quotas,shortfall:Math.max(0,size-pool.length),missing,shortages,balance_conflict:false};
  const ids=COURSES.flatMap(c=>pool.filter(q=>canonicalCourse(q.course)===c).slice(0,quotas[c]).map(q=>q.id));
  return {ids,quotas,shortfall:0,missing:[],shortages:[],balance_conflict:false};
}
