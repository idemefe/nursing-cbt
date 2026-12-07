import type { ResultsView } from './types';

function roundRect(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number){
  ctx.beginPath();
  ctx.moveTo(x+r,y);
  ctx.arcTo(x+w,y,x+w,y+h,r);
  ctx.arcTo(x+w,y+h,x,y+h,r);
  ctx.arcTo(x,y+h,x,y,r);
  ctx.arcTo(x,y,x+w,y,r);
  ctx.closePath();
}

export async function generateScoreCardBlob(data:ResultsView,host:string):Promise<Blob>{
  const W=1080,H=1350;
  const canvas=document.createElement('canvas');
  canvas.width=W;
  canvas.height=H;
  const ctx=canvas.getContext('2d');
  if(!ctx)throw new Error('Canvas unavailable');

  const sans='Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const mono='"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

  // Background (#09090b)
  ctx.fillStyle='#09090b';
  ctx.fillRect(0,0,W,H);

  // Outer card frame
  const pad=64;
  roundRect(ctx,pad,pad,W-pad*2,H-pad*2,28);
  ctx.fillStyle='#111113';
  ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,0.11)';
  ctx.lineWidth=2;
  ctx.stroke();

  // Top inset hairline highlight
  ctx.beginPath();
  ctx.moveTo(pad+28,pad+1);
  ctx.lineTo(W-pad-28,pad+1);
  ctx.strokeStyle='rgba(255,255,255,0.08)';
  ctx.lineWidth=2;
  ctx.stroke();

  // Brand mark (Prehall doorway icon)
  const bx=pad+56,by=pad+56;
  roundRect(ctx,bx,by,56,56,12);
  ctx.fillStyle='#18181b';
  ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,0.18)';
  ctx.lineWidth=2;
  ctx.stroke();

  roundRect(ctx,bx+14,by+12,28,32,5);
  ctx.strokeStyle='#fafafa';
  ctx.lineWidth=3.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(bx+27,by+12);
  ctx.lineTo(bx+27,by+44);
  ctx.moveTo(bx+33,by+28);
  ctx.lineTo(bx+37,by+28);
  ctx.lineCap='round';
  ctx.stroke();

  ctx.fillStyle='#fafafa';
  ctx.font=`600 34px ${sans}`;
  ctx.textBaseline='middle';
  ctx.fillText('Prehall',bx+74,by+29);

  // Top-right badge
  const badgeText='SCORE REPORT';
  ctx.font=`500 20px ${mono}`;
  const bw=ctx.measureText(badgeText).width+36;
  roundRect(ctx,W-pad-56-bw,by+8,bw,40,20);
  ctx.fillStyle='#18181b';
  ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,0.12)';
  ctx.lineWidth=1.5;
  ctx.stroke();
  ctx.fillStyle='#a1a1aa';
  ctx.textAlign='center';
  ctx.fillText(badgeText,W-pad-56-bw/2,by+29);
  ctx.textAlign='left';

  // Divider
  ctx.beginPath();
  ctx.moveTo(pad+56,by+96);
  ctx.lineTo(W-pad-56,by+96);
  ctx.strokeStyle='rgba(255,255,255,0.08)';
  ctx.lineWidth=1.5;
  ctx.stroke();

  // Title & Student Name
  const headerY=by+148;
  ctx.fillStyle='#fafafa';
  ctx.font=`600 50px ${sans}`;
  const headline=data.display_name?`${data.display_name} · ${data.title}`:data.title;
  ctx.fillText(headline.slice(0,28),pad+56,headerY);

  const dateStr=new Date(data.submitted_at).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
  ctx.fillStyle='#8b8b94';
  ctx.font=`400 26px ${sans}`;
  ctx.fillText(`Nursing Council Mock Exam · ${dateStr}`,pad+56,headerY+50);

  // Center Score Ring
  const cx=W/2,cy=headerY+250,r=148;
  ctx.beginPath();
  ctx.arc(cx,cy,r,0,Math.PI*2);
  ctx.strokeStyle='rgba(255,255,255,0.09)';
  ctx.lineWidth=16;
  ctx.stroke();

  const pct=Math.max(0,Math.min(100,data.percentage));
  const ringColor=data.passed?'#4ade80':'#fbbf24';
  ctx.beginPath();
  ctx.arc(cx,cy,r,-Math.PI/2,-Math.PI/2+(Math.PI*2)*(pct/100));
  ctx.strokeStyle=ringColor;
  ctx.lineWidth=16;
  ctx.lineCap='round';
  ctx.stroke();

  ctx.textAlign='center';
  ctx.fillStyle='#fafafa';
  ctx.font=`600 72px ${mono}`;
  ctx.fillText(`${pct.toFixed(1)}%`,cx,cy-12);

  ctx.fillStyle='#a1a1aa';
  ctx.font=`500 26px ${mono}`;
  ctx.fillText(`${data.correct} / ${data.total}`,cx,cy+46);

  // Outcome pill under ring
  const pillLabel=data.passed?`PASSED · ${data.pass_mark}% MARK`:`PRACTICING · ${data.pass_mark}% MARK`;
  ctx.font=`600 22px ${mono}`;
  const pw=ctx.measureText(pillLabel).width+48;
  roundRect(ctx,cx-pw/2,cy+r+34,pw,48,24);
  ctx.fillStyle=data.passed?'rgba(34,197,94,0.12)':'rgba(245,158,11,0.12)';
  ctx.fill();
  ctx.strokeStyle=data.passed?'rgba(74,222,128,0.35)':'rgba(251,191,36,0.35)';
  ctx.lineWidth=1.5;
  ctx.stroke();
  ctx.fillStyle=ringColor;
  ctx.fillText(pillLabel,cx,cy+r+59);

  // 3-Column Metrics Box
  const mx=pad+56,my=cy+r+118,mw=W-(pad+56)*2,mh=128;
  roundRect(ctx,mx,my,mw,mh,18);
  ctx.fillStyle='#0d0d10';
  ctx.fill();
  ctx.strokeStyle='rgba(255,255,255,0.09)';
  ctx.lineWidth=1.5;
  ctx.stroke();

  const metrics=[
    {label:'Correct',value:String(data.correct),color:'#4ade80'},
    {label:'Incorrect',value:String(data.wrong),color:'#fb7185'},
    {label:'Skipped',value:String(data.skipped),color:'#fbbf24'},
  ];
  const colW=mw/3;
  metrics.forEach((m,i)=>{
    const colCx=mx+colW*i+colW/2;
    if(i>0){
      ctx.beginPath();
      ctx.moveTo(mx+colW*i,my+20);
      ctx.lineTo(mx+colW*i,my+mh-20);
      ctx.strokeStyle='rgba(255,255,255,0.08)';
      ctx.stroke();
    }
    ctx.textAlign='center';
    ctx.fillStyle=m.color;
    ctx.font=`600 42px ${mono}`;
    ctx.fillText(m.value,colCx,my+48);
    ctx.fillStyle='#8b8b94';
    ctx.font=`500 22px ${sans}`;
    ctx.fillText(m.label,colCx,my+92);
  });

  // Top 3 Strongest Courses (if available)
  ctx.textAlign='left';
  const topCourses=[...(data.course_breakdown||[])]
    .sort((a,b)=>b.percentage-a.percentage||b.total-a.total)
    .slice(0,3);

  if(topCourses.length>0){
    let cyRow=my+mh+52;
    ctx.fillStyle='#8b8b94';
    ctx.font=`500 19px ${mono}`;
    ctx.fillText('TOP PERFORMING COURSES',mx,cyRow);
    cyRow+=38;

    for(const c of topCourses){
      ctx.fillStyle='#e4e4e7';
      ctx.font=`500 24px ${sans}`;
      ctx.fillText(c.label.slice(0,32),mx,cyRow);

      ctx.textAlign='right';
      ctx.fillStyle=c.percentage>=data.pass_mark?'#4ade80':'#fbbf24';
      ctx.font=`500 22px ${mono}`;
      ctx.fillText(`${c.correct}/${c.total} · ${c.percentage.toFixed(0)}%`,mx+mw,cyRow);
      ctx.textAlign='left';

      // Progress bar
      roundRect(ctx,mx,cyRow+18,mw,8,4);
      ctx.fillStyle='rgba(255,255,255,0.08)';
      ctx.fill();
      roundRect(ctx,mx,cyRow+18,Math.max(12,mw*(Math.min(100,c.percentage)/100)),8,4);
      ctx.fillStyle=c.percentage>=data.pass_mark?'#4ade80':'#fbbf24';
      ctx.fill();

      cyRow+=62;
    }
  }

  // Footer
  const fy=H-pad-46;
  ctx.beginPath();
  ctx.moveTo(mx,fy-38);
  ctx.lineTo(mx+mw,fy-38);
  ctx.strokeStyle='rgba(255,255,255,0.08)';
  ctx.lineWidth=1.5;
  ctx.stroke();

  ctx.fillStyle='#8b8b94';
  ctx.font=`400 22px ${sans}`;
  ctx.fillText('Before the exam hall',mx,fy);

  ctx.textAlign='right';
  ctx.fillStyle='#fafafa';
  ctx.font=`500 22px ${mono}`;
  ctx.fillText(host,mx+mw,fy);

  return new Promise<Blob>((resolve,reject)=>{
    canvas.toBlob(blob=>{
      if(blob)resolve(blob);
      else reject(new Error('Could not create image'));
    },'image/png');
  });
}
