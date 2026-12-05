import { integer } from './admin-query';
import { requireValue } from './errors';
export function cbtInput(b:Record<string,unknown>){
  requireValue(typeof b.title==='string'&&b.title.trim().length>0&&b.title.trim().length<=100,400,'Use a title of 1–100 characters.');
  requireValue(typeof b.published==='boolean',400,'Publication status is required.');
  return {title:b.title.trim(),duration_minutes:b.duration_minutes===null?null:integer(b.duration_minutes,1,1440,'duration'),pass_mark:integer(b.pass_mark,0,100,'pass mark'),published:b.published};
}
