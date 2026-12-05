import test from 'node:test';
import assert from 'node:assert/strict';
import {devicePresentation,readDeviceStatuses,rememberAttempt,rememberResult} from '../src/lib/device-status';
import type {AttemptView,ResultsView} from '../src/lib/types';
function storage(){const values=new Map<string,string>();return {getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v)} as unknown as Storage;}
const view={id:'attempt',title:'CBT 1',status:'in_progress',questions:[]} as unknown as AttemptView;
test('device status shows not started, remaining time, expiry and untimed state',()=>{
 assert.equal(devicePresentation(undefined).label,'Not started');const s=storage();rememberAttempt(s,view,7200000,1000);
 const entry=readDeviceStatuses(s)['CBT 1'];assert.equal(devicePresentation(entry,61000).label,'In progress · 1:59:00 left');
 assert.deepEqual(devicePresentation(entry,7201000),{label:'Time up',action:'View results',href:'/attempt/attempt'});
 assert.equal(devicePresentation({...entry,remainingMs:null},1000).label,'In progress');
});
test('results persist a score without replacing a newer attempt',()=>{
 const s=storage();rememberAttempt(s,view,1000,1000);
 const result={id:'attempt',title:'CBT 1',percentage:72.4,submitted_at:new Date(2000).toISOString()} as ResultsView;
 rememberResult(s,result,2000);assert.equal(devicePresentation(readDeviceStatuses(s)['CBT 1'],3000).label,'Last score: 72.4%');
 rememberAttempt(s,{...view,id:'new'},7200000,4000);rememberResult(s,result,5000);assert.equal(readDeviceStatuses(s)['CBT 1'].id,'new');
});
test('unavailable or corrupt device storage is harmless',()=>{
 const broken={getItem:()=>{throw new Error('blocked');},setItem:()=>{throw new Error('blocked');}} as unknown as Storage;
 assert.deepEqual(readDeviceStatuses(broken),{});assert.doesNotThrow(()=>rememberAttempt(broken,view,1000));
});
