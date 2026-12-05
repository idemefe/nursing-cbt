"""One-off: source extraction only. Does not generate MCQs or choose new answers."""
from common import *
import csv,statistics
ITEMS=[];NOTES=[]
def emit(source,stem,block,course=None,location=None,options=None,answer=None,kind=None,typ=None,**meta):
 stem=compact(stem);opts=options if options is not None else []
 if course is None:course,cm=classify(stem);meta['course_method']=cm
 n=sum(1 for x in ITEMS if x['source']==source)+1
 fid=f'{source}-{n:05d}'
 if typ is None:
  typ='calc' if re.search(r'\b(?:calculate|calculation|how many (?:millilitre|milliliter|ml|drops|units|mg)|flow rate|drop factor|mL/hr|mg/kg)\b',stem,re.I) else ('mcq' if len(opts)>=2 else 'short')
 ITEMS.append({'id':fid,'source':source,'location':location or {'entry':n},'course':course,'source_type':typ,'text':stem,'options':opts,'provided_answer':answer,'raw_block':block,'original_kind':kind or 'supplied','flags':[],'meta':meta})
 return ITEMS[-1]
# Earlier full bank, including generated study drills, counted only once.
for idx,group in enumerate(load_json(WORK/'final_questions.json')+[load_json(WORK/'compact/compact_questions.json')[-1]],1):
 for q in group:
  answer=q.get('answer');opts=q.get('options',[])
  emit(f'G{idx:02}',q['question'],json.dumps(q,ensure_ascii=False),GCOURSES[idx-1],{'question_number':q['number']},opts,answer,q.get('kind'),rationale=q.get('rationale'),teaching_note=q.get('teaching_note'))
# Existing digital extraction: preserve source blocks and correct the known option formats.
cat=load_json(INTAKE/'catalog.json');counters=collections.Counter()
for r in cat:
 source=r['source'];counters[source]+=1
 stem,opts,ans=dissect(r['block'],r['stem'])
 if source in ['F10','F12']:
  ps=load_json(INTAKE/source/'paragraphs.json');ix=[i for i,p in enumerate(ps) if p['numId'] and p['level']=='0'];j=counters[source]-1
  if j<len(ix):
   pp=ps[ix[j]:ix[j+1] if j+1<len(ix) else len(ps)];stem=pp[0]['text'];opts=[p['text'] for p in pp[1:] if p['text'].strip()][:4]
 if source=='F07':
  b=r['block'];ms=list(re.finditer(r'(?:^|\s)([1-4])\s*\.[ \t]*',b));chosen=[];want=1
  for m in ms:
   if int(m[1])==want:chosen.append(m);want+=1
   if want==5:break
  if len(chosen)==4:
   stem=b[:chosen[0].start()];opts=[compact(b[m.end():chosen[j+1].start() if j+1<4 else len(b)]) for j,m in enumerate(chosen)]
 if source in ['F01','F05']:
  t=(INTAKE/source/'text.txt').read_text();keys=re.findall(r'\b(\d{1,3})\.\s*([A-D])\b',t);km={n:a for n,a in keys};ans=ans or km.get(r['number'])
 # Physical book question block ends must not absorb quick answer sidebars.
 if source in ['F09','F17']:
  stem=re.sub(r'Quick Answer:\s*\d+|Detailed Answer:\s*\d+','',stem)
  stem=re.sub(r'Practice Exam \d and Rationales\s*\d*','',stem)
 course=FIXED.get(source)
 loc={'entry':counters[source],'source_label':r['number']}
 x=emit(source,stem,r['block'],course,loc,opts,ans)
 if source in ['F01','F02','F03','F05','F09','F17']:x['meta']['separate_answer_key']=True
 if source=='F14':x['meta']['whole_source_duplicate_of']='F16'
# Actual copied file sources, not additional source material invented from page counts.
for source,parent in [('F11','F10'),('F18','F17')]:
 for x in [q for q in ITEMS if q['source']==parent]:
  y=emit(source,x['text'],x['raw_block'],x['course'],dict(x['location']),list(x['options']),x['provided_answer'],typ=x['source_type'],whole_source_duplicate_of=parent,duplicate_item_id=x['id'])
# RICHARD: use observed headers PLUS observed option-A groups, never manufacture missing labels.
chapters=load_json(INTAKE/'F22/chapter_numbering.json');unresolved=[]
NUM=re.compile(r'^[ |;:!\[\]~_\t]*(?:[A-Za-z]{0,2})?(\d{1,3})(?:[.,):\-][ \t]*|[ \t]+)(?=[A-Za-z])')
FLEX=re.compile(r'^[ |;:!\[\]~_\t]*(?:\d{1,3}|[0-9gIlOoSZ]{1,4}|Ais)[.,)\- ]+(?=[A-Za-z])')
FUZZYNUM=re.compile(r'^[ |;:!\[\]~_\t\\\'`]*(?:[A-Za-z]{1,2}[ \t]+)?([A-Za-z0-9]{1,5})[.,][ \t]*(?=[A-Za-z])')
AOPT=re.compile(r'[\(\{][aA@][).}]\s*|(?<!\w)@\s+(?=[A-Z])')
DOPT=re.compile(r'[\(\{][dD@][).}]\s*')
for ch in chapters:
 lines=[]
 for n in range(ch['pdf_first_page'],ch['pdf_last_page']+1):
  t=(INTAKE/'F22/normalized-native'/f'page-{n:04}.txt').read_text()
  for k,line in enumerate(t.splitlines()):
   if re.search(r'Richards?\s*Practice|CHAPTER|MULTIPLE CHOICE ANSWERS',line,re.I):continue
   lines.append({'page':n,'line':k+1,'text':line})
 text='\n'.join(l['text'] for l in lines);positions=[];offset=0
 for l in lines:l['offset']=offset;offset+=len(l['text'])+1
 for i,l in enumerate(lines):
  s=l['text'];m=NUM.match(s)
  if not m:
   fm=FUZZYNUM.match(s)
   if fm and (any(c.isdigit() for c in fm[1]) or re.fullmatch(r'[IlOSZg]{1,4}',fm[1])):m=fm
  if m and len(re.findall('[A-Za-z]',s[m.end():]))>=4 and not re.search(r'\([abcABC]\)',s[:m.start()+m.end()]):
   # Exclude stray page/adjacent-page numbers and standalone answer-table entries.
   positions.append((i,m[1],'numbered'))
 # Explicit, visually checked OCR boundary repairs. No new question wording or answers.
 overrides={42:[3],115:[25],127:[14],192:[4],204:[34],227:[5],243:[26,29,33,37],490:[37],491:[8],494:[16],499:[28],519:[8]}
 for ii,ll in enumerate(lines):
  if ll['line'] in overrides.get(ll['page'],[]):positions.append((ii,None,'checked_source_boundary'))
  nm=re.match(r'^[ |;:!]*(\d{1,3})[.,):]?[ \t]*$',ll['text'])
  if nm and int(nm[1])<=ch['last_question_label'] and ii+1<len(lines) and re.search(r'[A-Za-z]{4,}',lines[ii+1]['text']) and not AOPT.search(lines[ii+1]['text']):positions.append((ii,nm[1],'standalone_number'))
 # Option-A groups whose stems were not recognised as numbered headers.
 amap=[]
 for i,l in enumerate(lines):
  ma=AOPT.search(l['text'])
  if ma:amap.append((i,ma))
 for ai,(i,ma) in enumerate(amap):
  prev=amap[ai-1][0] if ai else -1
  # Existing header between the preceding option A and this option A owns this item.
  if any(prev<j<=i for j,_,_ in positions):continue
  ds=[j for j in range(max(0,prev),i) if DOPT.search(lines[j]['text'])]
  start=(ds[-1]+1) if ds else max(prev+1,i-6)
  candidate=[j for j in range(start,i+1) if lines[j]['text'].strip()]
  if not candidate:continue
  numbered=[j for j in candidate if FLEX.match(lines[j]['text'].strip())]
  if numbered:start=numbered[-1]
  else:
   prompts=[j for j in candidate if re.search(r'\b(?:Which|What|How|The nurse|A client|A patient|An infant|One of|Nurse \w+)\b',lines[j]['text'])]
   if prompts:start=prompts[0]
  snippet=' '.join(lines[j]['text'] for j in range(start,i+1));snippet=snippet[:snippet.find(ma[0])] if ma[0] in snippet else snippet
  if len(re.findall('[A-Za-z]',snippet))>=12:positions.append((start,None,'option_group_recovery'))
 # Additional observed B/C/D groups recover questions whose number and A label were both misread.
 for letter,chars in [('b','bB6'),('c','cC©'),('d','dD')]:
  marker=re.compile(r'[\(\{]['+chars+r'][).}]\s*')
  marks=[(ii,marker.search(ll['text'])) for ii,ll in enumerate(lines) if marker.search(ll['text'])]
  for mi,(ii,mm) in enumerate(marks):
   previous=marks[mi-1][0] if mi else -1
   if any(previous<jj<=ii for jj,_,_ in positions):continue
   ds=[jj for jj in range(max(0,previous),ii) if DOPT.search(lines[jj]['text'])]
   start=ds[-1]+1 if ds else max(previous+1,ii-7)
   candidate=[jj for jj in range(start,ii+1) if lines[jj]['text'].strip()]
   numbered=[jj for jj in candidate if FLEX.match(lines[jj]['text'].strip()) or FUZZYNUM.match(lines[jj]['text'].strip())]
   if numbered:start=numbered[-1]
   else:
    prompts=[jj for jj in candidate if re.search(r'\b(?:Which|What|How|The nurse|A client|A patient|An infant|One of|Nurse \w+)\b',lines[jj]['text'])]
    if prompts:start=prompts[0]
   snippet=' '.join(lines[jj]['text'] for jj in range(start,ii+1));snippet=snippet[:snippet.find(mm[0])] if mm[0] in snippet else snippet
   if len(re.findall('[A-Za-z]',snippet))>=12:positions.append((start,None,'option_'+letter+'_group_recovery'))
 positions=sorted({j:(j,n,why) for j,n,why in positions}.values())
 count_before=len(ITEMS)
 for k,(j,label,method) in enumerate(positions):
  end=positions[k+1][0] if k+1<len(positions) else len(lines)
  block='\n'.join(l['text'] for l in lines[j:end]);block=(NUM.sub('',block,count=1) if NUM.match(block) else FUZZYNUM.sub('',block,count=1) if FUZZYNUM.match(block) else FLEX.sub('',block,count=1))
  stem,opts,ans=dissect(block)
  if not stem and not opts:continue
  rcourse=RCOURSES[ch['chapter']-1]
  if ch['chapter']==27 and re.search(r'\b(?:cancer|tumou?r|lymphoma|chemotherapy|radiation|oncolog|biopsy|malignan|neoplasm)\w*',stem,re.I):rcourse='medical-surgical'
  x=emit('F22',stem,block,rcourse,{'chapter':ch['chapter'],'page':lines[j]['page'],'line':lines[j]['line'],'ocr_label':label},opts,None,typ='mcq',separate_answer_key=True,extraction_method=method)
  if method!='numbered':x['flags'].append('RECOVERED_OCR_BOUNDARY')
 observed=len(ITEMS)-count_before
 unresolved.append({'chapter':ch['chapter'],'numbered_positions':ch['last_question_label'],'observed_items':observed,'difference':ch['last_question_label']-observed})
# UWorld: 58 labelled exercises, not every paragraph of its 1,007-page explanations.
t=(INTAKE/'F24/full_text.txt').read_text();ms=list(re.finditer(r'(?i)\bCASE:',t))
for i,m in enumerate(ms):
 end=ms[i+1].start() if i+1<len(ms) else len(t);b=t[m.end():end]
 # Retain full context separately, stop the learner prompt at the first answer/teaching paragraph.
 b=b[:6000];qend=b.find('?');ansmark=re.search(r'\bANS\s*:|\n\s*[•]',b)
 pend=qend+1 if qend>=0 and qend<1600 else ansmark.start() if ansmark else min(len(b),1200)
 stem=compact(b[:pend]);answer=None
 if qend>=0:answer=compact(re.split(r'\n\s*[•]',b[qend+1:])[0])[:600] or None
 emit('F24',stem,b,location={'case':i+1,'page':t[:m.start()].count('\f')+1},answer=answer)
NOTES.append({'source':'F24','status':'non-question explanatory material retained as source notes; not counted as questions','pages':1007})
# Mark: labelled questions and other explicitly punctuated learner prompts; no splitting quoted patient dialogue.
t=(INTAKE/'F06/full_text.txt').read_text();t=re.sub(r'(?m)^\s*(?:Nu|rs in|gE x|am|Su|cc|ess)\s*$','',t)
qmarks=list(re.finditer(r'(?mi)^[ \t]*Questions?\b[^\n]*\n',t));covered=[]
for i,m in enumerate(qmarks):
 end=qmarks[i+1].start() if i+1<len(qmarks) else len(t);b=t[m.end():end][:2600]
 if i==1 and b.lstrip().startswith('- Overdose and withdrawal'):continue
 qend=b.find('?');stem=b[:qend+1] if 0<=qend<1500 else re.split(r'\n\s*(?:Answer|[-•])',b)[0]
 if len(compact(stem))<15:continue
 emit('F06',stem,b,location={'offset':m.start(),'page':t[:m.start()].count('\f')+1});covered.append((m.start(),m.end()+len(stem)))
# Other instructor recall prompts, distinguished from quotes inside labelled cases.
for m in re.finditer(r'(?m)^[ \t]*(?:[-•]\s*)?((?:What|Which|How|When|Why|Where|Who|Is|Are|Can|Do|Does|Would|Should)\b[^?\n]*(?:\n[^?\n]{0,180}){0,2}\?)',t):
 if any(a<=m.start()<b for a,b in covered):continue
 stem=compact(m[1]);
 if len(stem)<15 or len(stem)>700:continue
 emit('F06',stem,t[m.start():m.end()+500],location={'offset':m.start(),'page':t[:m.start()].count('\f')+1})
NOTES.append({'source':'F06','status':'remaining lecture explanations retained as notes; not manufactured into source questions','pages':109})
# ReMar: isolate the left prompt column; pair answers geometrically for recall pages.
remar=INTAKE/'F23';recall_candidates=[]
recall_heading=None
for n in range(5,104):
 p=remar/'normalized'/f'page-{n:04}.tsv';rs=list(csv.DictReader(p.open(),delimiter='\t',quoting=csv.QUOTE_NONE));width=max(int(r['width']) for r in rs if r['level']=='1')
 words=[r for r in rs if r['level']=='5' and r['text'].strip()];groups={}
 for w in words:
  if int(w['left'])<width*.64:groups.setdefault((w['block_num'],w['par_num'],w['line_num']),[]).append(w)
 ls=[]
 for ws in groups.values():
  text=' '.join(w['text'] for w in sorted(ws,key=lambda w:int(w['left'])));ls.append({'text':text,'y':min(int(w['top']) for w in ws),'h':max(int(w['height']) for w in ws)})
 ls.sort(key=lambda l:l['y']);starts=[];headings={}
 for jj,ll in enumerate(ls):
  ss=ll['text'].strip('| :;.-_ ');ww=re.findall(r'[A-Za-z]+',ss)
  if 1<=len(ww)<=8 and len(ss)<70 and not re.search(r'\?|_{2,}|NCLEX|Regina|Scanner|RN|BSN|Tip|What|Which|How|Why|When|Where',ss) and sum(w[0].isupper() for w in ww)/len(ww)>.65:
   recall_heading=ss
  headings[jj]=recall_heading
 for j,l in enumerate(ls):
  s=l['text'].lstrip('| :;.-_0123456789')
  if re.match(r'(?:What|Which|How|When|Why|Where|Who|Describe|List|Name|Define|Explain|Give|Identify|Commonly|At what|Is |Are |Can |Should |Do |Does )\b',s,re.I):starts.append(j)
  elif '?' in s and (not starts or j-starts[-1]>3 or '?' in ls[starts[-1]]['text']):starts.append(j)
  elif re.search(r'_{2,}|\.\s*\.\s*\.',s) and len(re.findall('[A-Za-z]',s))>15:starts.append(j)
 for z,j in enumerate(starts):
  end=starts[z+1] if z+1<len(starts) else min(j+5,len(ls));block=' '.join(l['text'] for l in ls[j:end]);stem=block[:block.index('?')+1] if '?' in block else block
  stem=compact(stem);stem=re.sub(r'^[| :;._-]+','',stem)
  if len(stem)<12:continue
  y=ls[j]['y'];yend=ls[end]['y'] if end<len(ls) else y+150
  right=[w for w in words if int(w['left'])>=width*.64 and y-12<=int(w['top'])<yend-8]
  answer=' '.join(w['text'] for w in sorted(right,key=lambda w:(round(int(w['top'])/15),int(w['left']))))
  context=headings.get(j);course,_=classify((context or '')+' '+stem)
  x=emit('F23',stem,block,course,location={'page':n,'top':y},answer=compact(answer) or None,context_heading=context)
  x['flags'].append('RECALL_COLUMN_OCR_REVIEW')
# ReMar practice questions: numbered source boundaries, with documented OCR-label repair.
practice=[]
for n in range(106,114):
 t=(remar/'normalized'/f'page-{n:04}.txt').read_text()
 if n==107:
  t=re.sub(r'^.*?A29-week-old', '6. A 29-week-old',t,count=1,flags=re.S)
  t=re.sub(r'(?m)^.*?7, A33-year-old','7. A 33-year-old',t)
 if n==109:t=re.sub(r'(?m)^\s*49\. Aclient','19. A client',t)
 if n==111:t=re.sub(r'(?m)^.*?3g\. A nurse','28. A nurse',t)
 if n==113:t=re.sub(r'(?m)^\s*3g\. A nurse','38. A nurse',t)
 t=re.sub(r'(?m)^[ {;|]*(18\.)',r'\1',t)
 practice.append(f'\n[PAGE {n}]\n'+t)
t='\n'.join(practice);ams=list(re.finditer(r'(?m)^[ \t]*(\d{1,2})[.)][ \t]*(?=[A-Za-z])',t));ams=[m for m in ams if int(m[1])<=40]
for i,m in enumerate(ams):
 b=t[m.end():ams[i+1].start() if i+1<len(ams) else len(t)];stem,opts,ans=dissect(b)
 emit('F23',stem,b,location={'practice_question':int(m[1])},options=opts,answer=ans,typ='mcq',separate_answer_key=True)
# Existing unit-completion prompts and five maths problems, transcribed from the photographed table.
unit_prompts=['1 kg = ____ g','1 g = ____ mg','1 mg = ____ mcg','1 L = ____ mL','1 mL = ____ L','1 m = ____ cm','1 mm = ____ m','1 tsp = ____ mL','1 tbsp = ____ mL','2 tbsp = ____ oz','1 cup = ____ oz or ____ mL','2.2 lb = ____ kg']
math_prompts=['2 tsp = X ____ mL','45 mL = X ____ tbsp','1 oz = X ____ mL','Calculate intake for an 8-hour shift: half a glass of milk, one cup of coffee, six ounces of soup, and a continuous IV infusion at 50 mL/hour.','How many tablets are required for amoxicillin 500 mg orally when 250 mg tablets are available?']
for i,stem in enumerate(unit_prompts+math_prompts,1):
 emit('F23',stem,stem,course='pharmacology',location={'page':104,'table_prompt':i},typ='calc',separate_answer_key=True,transcription='source table visually checked; answers on page 105, not newly calculated')
# Three supplied multi-part essays. Do not count the absent MCQ section.
essays=[('A 35-year-old trader has peptic ulcer disease. Describe and label the stomach; enumerate six causes; prioritise three nursing diagnoses and develop a care plan; list four complications.','medical-surgical'),('Discuss nursing-process components; state eight characteristics; explain three assessment types; distinguish subjective from objective data.','foundations'),('For digoxin, haloperidol, cimetidine, gentamicin and fluconazole, state class, action, dosage, route, indications, contraindications, nursing considerations and side effects.','pharmacology')]
for i,(stem,course) in enumerate(essays,1):emit('F25',stem,(INTAKE/'F25/recognised_full_text.txt').read_text(),course,{'essay':i,'page':1 if i==1 else 2},typ='essay',transcription='manually transcribed from supplied scan; source retained')
# Explicit practical stations are source tasks, separately flagged for fair-MCQ eligibility.
for task in ['Make a cardiac bed','Perform an abdominal examination','Administer oral nifedipine and paracetamol']:
 x=emit('F13',task,task,'foundations',typ='essay',practical_station=True);x['flags'].append('PRACTICAL_TASK')
# Recover existing digital answer tables mechanically; do not invent answers.
for fid in ['F09','F17']:
 full=clean((INTAKE/fid/'text.txt').read_text());qheads=list(re.finditer(r'(?m)^Quick Answers[ \t]*\n',full));groups=[]
 for h in qheads:
  tail=full[h.end():];stop=re.search(r'(?m)^Answers and Rationales',tail)
  block=tail[:stop.start()] if stop else tail[:12000]
  groups.append({int(n):a for n,a in re.findall(r'\b(\d{1,3})\.[ \t]*([A-D])\b',block)})
 qs=[x for x in ITEMS if x['source']==fid]
 for i,x in enumerate(qs):
  exam=i//250 if fid=='F17' else 0
  if exam>=5:continue # alternative formats include multiple keys/numeric answers; recover in review
  label=i%250+1
  if exam<len(groups) and label in groups[exam]:
   x['provided_answer']=groups[exam][label];x['meta']['answer_origin']='supplied quick-answer table';x['meta']['answer_key_exam']=exam+1
# Anatomy: 270 single-letter answer entries occur in the same order as the system question blocks.
t=(INTAKE/'F02/text.txt').read_text();keys=re.findall(r'(?m)^\s*\d{1,2}\.\s*([A-D])\s*$',t);qs=[x for x in ITEMS if x['source']=='F02']
if len(keys)==len(qs):
 for x,a in zip(qs,keys):x['provided_answer']=a;x['meta']['answer_origin']='supplied system answer key'
# Preserve follow-up context for the older generated study prompts; do not rewrite their source wording.
for source in [f'G{i:02}' for i in range(1,17)]:
 qs=[x for x in ITEMS if x['source']==source]
 for i,x in enumerate(qs):
  if i and len(norm(x['text']).split())<6 and not x['options']:x['meta']['previous_source_prompt']=qs[i-1]['text']
# Types/keys/quality flags are source descriptors, not conversions.
for x in ITEMS:
 if x['provided_answer'] is None and x['source_type']=='mcq' and not x['meta'].get('separate_answer_key'):x['meta']['answer_missing']=True
 if x['source_type']=='mcq' and len(x['options']) not in [4,5]:x['flags'].append('INCOMPLETE_OPTIONS')
 if re.search(r'\b(?:all|none) of (?:the )?(?:above|these)|both [a-e] and [a-e]', ' '.join(x['options']),re.I):x['flags'].append('ALL_NONE_OR_COMBINED_OPTION')
 if len(x['text'])<12:x['flags'].append('SHORT_OR_FRAGMENT')
write_jsonl(DATA/'source_items.jsonl',ITEMS)
write_jsonl(DATA/'source_notes.jsonl',NOTES)
(DATA/'reports'/'richard_reconciliation.json').write_text(json.dumps(unresolved,indent=2))
manifest=load_json(INTAKE/'manifest.json')
(DATA/'source_manifest.json').write_text(json.dumps({'version':1,'source_files':manifest,'items':len(ITEMS),'by_source':dict(collections.Counter(x['source'] for x in ITEMS)),'by_course':dict(collections.Counter(x['course'] for x in ITEMS)),'richard_numbering':5710,'richard_observed':sum(x['source']=='F22' for x in ITEMS),'remar_practice_observed':len(ams),'notes_not_counted_as_questions':NOTES},ensure_ascii=False,indent=2))
print(json.dumps({'received':len(ITEMS),'by_source':dict(collections.Counter(x['source'] for x in ITEMS)),'richard_reconciliation':unresolved,'remar_practice_observed':len(ams)},indent=2))
