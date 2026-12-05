import { body,handle } from '@/lib/server/http';
import { createDrill,listDrillCourses } from '@/lib/server/drills';

export const GET=()=>handle(async()=>({courses:await listDrillCourses()}));

export const POST=(req:Request)=>handle(async()=>{
  const payload=await body(req,1000);
  const course=typeof payload.course==='string'?payload.course:'';
  const count=typeof payload.count==='number'?payload.count:Number(payload.count||25);
  return createDrill(course,count);
});
