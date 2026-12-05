import { randomInt,randomUUID } from 'node:crypto';
import type { Answers,AttemptView,Letter,PublicQuestion } from '../types';
import { requireValue } from './errors';
export type OptionToken={id:string;key:Letter;text:string};
export interface ItemRow {id:string;question_id:string;text:string;options:Record<Letter,string>;correct_answer:Letter;explanation:string;option_order:OptionToken[];selected_token:string|null;}
export interface AttemptRow {id:string;title:string;status:'in_progress'|'submitted';started_at:Date|string;deadline_at:Date|string|null;revision:number;pass_mark:number;submission_reason:string;}
export function shuffle<T>(values:readonly T[]):T[] {
  const shuffled=[...values];for(let i=shuffled.length-1;i>0;i--){const j=randomInt(i+1);[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}return shuffled;
}
export function balancedPositions(count:number):number[] {
  const positions=Array.from({length:Math.floor(count/4)},()=>[0,1,2,3]).flat();
  positions.push(...shuffle([0,1,2,3]).slice(0,count%4));return shuffle(positions);
}
export function optionTokens(options:Record<Letter,string>,correctAnswer?:Letter,position?:number):OptionToken[] {
  const all=(['A','B','C','D'] as Letter[]).map(key=>({id:randomUUID(),key,text:options[key]}));
  if(correctAnswer===undefined||position===undefined)return shuffle(all);
  const correct=all.find(o=>o.key===correctAnswer)!;const wrong=shuffle(all.filter(o=>o.key!==correctAnswer));
  return Array.from({length:4},(_,i)=>i===position?correct:wrong.shift()!);
}
export function publicView(attempt:AttemptRow,items:ItemRow[],now:Date):AttemptView {
  const questions:PublicQuestion[]=attempt.status==='submitted'?[]:items.map(item=>({id:item.id,text:item.text,options:item.option_order.map(opt=>({id:opt.id,text:opt.text})),selected:item.selected_token}));
  return {id:attempt.id,title:attempt.title,status:attempt.status,started_at:new Date(attempt.started_at).toISOString(),deadline_at:attempt.deadline_at?new Date(attempt.deadline_at).toISOString():null,server_now:now.toISOString(),revision:attempt.revision,questions,...(attempt.status==='submitted'?{submission_reason:attempt.submission_reason}:{})};
}
export function validateAnswers(items:Pick<ItemRow,'id'|'option_order'>[],answers:unknown):Answers {
  requireValue(answers&&typeof answers==='object'&&!Array.isArray(answers),400,'Invalid answers.');
  const values=answers as Answers;requireValue(Object.keys(values).length<=items.length,400,'Too many answers.');
  const lookup=new Map(items.map(i=>[i.id,i]));
  for(const [id,token] of Object.entries(values)){
    const item=lookup.get(id);requireValue(item&&(token===null||item.option_order.some(o=>o.id===token)),400,'An answer does not belong to this attempt.');
  }
  return values;
}
export function grade(items:ItemRow[],passMark:number) {
  const marks=items.map(item=>({id:item.id,correct:item.option_order.find(o=>o.id===item.selected_token)?.key===item.correct_answer}));
  const correct=marks.filter(m=>m.correct).length;const percentage=correct/items.length*100;
  return {marks,correct,total:items.length,percentage,passed:percentage>=passMark};
}
export const isExpired=(attempt:AttemptRow,now:Date)=>attempt.deadline_at!==null&&now.getTime()>=new Date(attempt.deadline_at).getTime();
