import type { QuestionImport } from '../types';
import { validateQuestion } from './question-rules';
import { parseCsv } from '../csv';
export { parseCsv } from '../csv';
export function parseImport(data:unknown,format:'json'|'csv'):QuestionImport[] {
  const values=format==='csv'?parseCsv(String(data)).map(r=>({...r,options:r.options?JSON.parse(r.options):{A:r.A,B:r.B,C:r.C,D:r.D},cbt_id:r.cbt_id?Number(r.cbt_id):null})):data;
  if(!Array.isArray(values)||!values.length||values.length>250)throw new Error('Import between1and250questions at a time');
  return values.map(validateQuestion);
}
export function overlap(a:string,b:string) {
  const tokens=(s:string)=>new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]);
  const x=tokens(a),y=tokens(b);return 2*[...x].filter(t=>y.has(t)).length/(x.size+y.size||1);
}
