import type {AttemptView,ResultsView} from './types';
export type DeviceStatus={id:string;title:string;updatedAt:number;state:'in_progress'|'submitted';remainingMs:number|null;percentage?:number};
const key='cbt_device_status';
export function readDeviceStatuses(storage:Storage):Record<string,DeviceStatus>{
  try{const parsed=JSON.parse(storage.getItem(key)||'{}');return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?parsed:{};}catch{return {};}
}
function save(storage:Storage,status:DeviceStatus){try{const all=readDeviceStatuses(storage);all[status.title]=status;storage.setItem(key,JSON.stringify(all));}catch{/* Device indicators are optional when storage is unavailable. */}}
export function rememberAttempt(storage:Storage,view:AttemptView,remainingMs:number|null,now=Date.now()){
  const previous=readDeviceStatuses(storage)[view.title];
  save(storage,{id:view.id,title:view.title,updatedAt:now,state:view.status,remainingMs,...(previous?.id===view.id&&previous.percentage!==undefined?{percentage:previous.percentage}:{})});
}
export function rememberResult(storage:Storage,result:ResultsView,now=Date.now()){
  const previous=readDeviceStatuses(storage)[result.title];
  // Reviewing an older result must not replace a newer attempt's device indicator.
  if(previous&&previous.id!==result.id&&previous.updatedAt>new Date(result.submitted_at).getTime())return;
  save(storage,{id:result.id,title:result.title,updatedAt:now,state:'submitted',remainingMs:0,percentage:result.percentage});
}
export function devicePresentation(status:DeviceStatus|undefined,now=Date.now()){
  if(!status||typeof status.id!=='string'||!Number.isFinite(status.updatedAt))return {label:'Not started',action:'Start practice',href:null};
  if(status.state==='submitted')return {label:Number.isFinite(status.percentage)?`Last score: ${status.percentage!.toFixed(1)}%`:'Completed',action:'View results',href:`/results/${encodeURIComponent(status.id)}`};
  const left=status.remainingMs===null?null:Math.max(0,status.remainingMs-Math.max(0,now-status.updatedAt));
  if(left===0)return {label:'Time up',action:'View results',href:`/attempt/${encodeURIComponent(status.id)}`};
  const seconds=left===null?null:Math.ceil(left/1000);
  return {label:seconds===null?'In progress':`In progress · ${Math.floor(seconds/3600)}:${String(Math.floor(seconds/60)%60).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')} left`,action:'Continue practice',href:`/attempt/${encodeURIComponent(status.id)}`};
}
