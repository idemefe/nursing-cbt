"""One-off Phase 2b parser. No model rewriting or invented rationales.
Keeps original stems/options/keys. Writes final-shaped drafts and repair queues;
blank explanations are explicitly unfinished and cannot enter the final bank.
"""
from common import *
import uuid,csv
from functools import lru_cache
OUT=DATA/'phase_2b';OUT.mkdir(exist_ok=True)
NS=uuid.UUID('e29ad370-1af0-4ac2-a1c7-bdc0323d793d')

def uid(id):return str(uuid.uuid5(NS,'nmcn-prep:'+id))
def answer_norm(value):
 # Preserve directional words, Greek receptor symbols, ion charges and numeric values.
 return compact(value).casefold().rstrip(' .;')

def answer_index(value,options):
 if value is None:return None
 s=str(value).strip();m=re.match(r'^([A-E])(?:[.)\s]|$)',s)
 if m:
  i=ord(m[1])-65
  if i>=len(options):return None
  rest=re.sub(r'^([A-E])[.)\s]*','',s).strip()
  # Never silently accept a letter/text conflict.
  if rest and answer_norm(rest)!=answer_norm(options[i]):return None
  return i
 hits=[i for i,v in enumerate(options) if answer_norm(v)==answer_norm(s)]
 return hits[0] if len(hits)==1 else None

def strip_source_chrome(s):
 # Printed answer-table headings/sidebar/footer are not question wording.
 s=re.sub(r'\s+ANSWERS?\s+(?:FOR|ON)\s+[^\n]*$','',s)
 s=re.sub(r'✓?\s*Quick Check\b','',s)
 s=re.sub(r'Practice Exam \d+ and Rationales\s*\d*','',s)
 s=re.sub(r'\s+\d+\s+Chapter\s+\d+\s*$','',s)
 return re.sub(r' {2,}',' ',s).strip()

@lru_cache(maxsize=1)
def recovered_rationales():
 p=OUT/'recovered_supplied_rationales.jsonl'
 return {r['source_id']:r for r in read_jsonl(p)} if p.exists() else {}

def source_explanation(x):
 r=x['meta'].get('rationale')
 if not r:
  recovered=recovered_rationales().get(x.get('id'))
  if recovered:
   idx=answer_index(x.get('provided_answer'),x.get('options',[]))
   if idx is not None and 'ABCD'[idx]==recovered['answer']:r=recovered['rationale']
 if not r:
  # Reuse only explicitly labelled rationale text, never treat a key as a reason.
  m=re.search(r'(?is)(?:^|\n)\s*(?:Explanation|Rationale)\s*:\s*(.+)',x['raw_block'])
  if m:r=compact(m[1])
 if not r:return None
 for sentence in re.split(r'(?<=[.!?])\s+(?=[A-Z])',compact(r)):
  if 3<=len(sentence.split())<=25 and sentence.endswith(('.', '!', '?')):
   # First sentence only: later isolated sentences may lack the clinical qualifier.
   return sentence
  break
 return None

def anatomy_keys(xs):
 t=(INTAKE/'F02/text.txt').read_text();headers=list(re.finditer(r'(?mi)^\s*ANSWERS?\s+(?:FOR|ON)\s+[^\n]+',t));records=[];prior=0;entry=0
 for h in headers:
  segment=t[prior:h.start()]
  qs=list(re.finditer(r'(?m)^\s*(\d{1,2})\.[ \t]*([^\n]{8,})',segment))
  end=next((z.start() for z in re.finditer(r'(?m)^\s*1\.\s+[A-Za-z][^\n]{8,}',t[h.end():])),len(t)-h.end())
  keytext=t[h.end():h.end()+end]
  keys={int(n):a for n,a in re.findall(r'(?m)^\s*(\d{1,2})\s*[.)]?\s*([A-D])\s*\.?\s*$',keytext)}
  for q in qs:
   entry+=1;id=f'F02-{entry:05d}';x=xs.get(id)
   if not x:continue
   # Question number and opening source words must agree; no offset guessing.
   opening=norm(q[2]);target=norm(x['text'])
   if str(q[1])!=str(x['location']['source_label']) or not target.startswith(opening):continue
   a=keys.get(int(q[1]))
   if a:records.append({'id':id,'answer':a,'origin':'supplied Anatomy Questions.doc answer table','heading':h[0].strip(),'method':'exact section/question alignment'})
  prior=h.end()
 return records

@lru_cache(maxsize=1)
def recovered_source_fields():
 rows=[]
 for name in ['recovered_phc_source_fields.jsonl','recovered_regex_source_fields.jsonl','recovered_native_source_fragments.jsonl']:
  p=OUT/name
  if p.exists():rows.extend(read_jsonl(p))
 return {r['id']:r for r in rows}

def conversion_source(original):
 row=recovered_source_fields().get(original['id'])
 if not row:return dict(original)
 x=dict(original);x['meta']=dict(original.get('meta',{}));x.update(row['fields'])
 x['meta']['source_field_recovery']={k:v for k,v in row.items() if k!='fields'}
 return x

def main():
 xs=[conversion_source(x) for x in read_jsonl(DATA/'retained_items.jsonl')];byid={x['id']:x for x in xs};allsource={x['id']:x for x in read_jsonl(DATA/'source_items.jsonl')}
 recovered=anatomy_keys(allsource)
 for p in [OUT/'recovered_richard_keys.jsonl',OUT/'additional_recovered_keys.jsonl',OUT/'recovered_phc_keys.jsonl']:
  if p.exists():recovered+=read_jsonl(p)
 keymap={x['id']:x for x in recovered};write_jsonl(OUT/'recovered_keys.jsonl',recovered)
 drafts=[];pending=[];sidecars=[];repairs=[];complete_sources=0;counts=collections.Counter()
 for x in xs:
  original=x['provided_answer'];key=original if original is not None else keymap.get(x['id'],{}).get('answer');idx=answer_index(key,x['options']);flags=list(x['flags'])
  if original is None and idx is not None:flags=[f for f in flags if f not in ['UNANSWERED','RECOVER_SUPPLIED_KEY']]
  opts=[strip_source_chrome(v) for v in x['options']];reasons=[]
  if len(opts)!=4:reasons.append('OPTIONS_COUNT')
  if any(not str(v).strip() for v in opts) or len({answer_norm(v) for v in opts})!=len(opts):reasons.append('EMPTY_OR_DUPLICATE_OPTION')
  if idx is None:reasons.append('MISSING_OR_CONFLICTING_KEY')
  if x['source_type'] not in ['mcq','calc']:reasons.append('SOURCE_CONVERSION_REQUIRED')
  if any(re.search(r'\b(?:all|none) of (?:the )?(?:above|these)|both [a-e] and [a-e]',v,re.I) for v in opts):reasons.append('PROHIBITED_OPTION')
  if re.search(r'select all|multiple response|choose all|mark all',x['text'],re.I):reasons.append('MULTIPLE_RESPONSE')
  # Complete keyed cores are parsed exactly; quality conflicts remain explicit.
  if len(opts)==4 and idx is not None and x['source_type'] in ['mcq','calc']:complete_sources+=1
  if reasons:
   pending.append({'source_id':x['id'],'course':x['course'],'source_type':x['source_type'],'reasons':reasons,'flags':flags});continue
  explanation=source_explanation(x)
  if explanation is None:flags.append('EXPLANATION_REQUIRED')
  # Neither a supplied answer nor a short supplied rationale proves clinical verification.
  flags.append('SOURCE_ANSWER_VALIDATION_REQUIRED')
  rec={'id':uid(x['id']),'text':strip_source_chrome(x['text']),'options':dict(zip('ABCD',opts)),'correct_answer':'ABCD'[idx],'explanation':explanation or '', 'course':x['course'],'source_type':x['source_type'],'review_status':'uncertain','cbt_id':None}
  drafts.append(rec);sidecars.append({'id':rec['id'],'source_id':x['id'],'source':x['source'],'location':x['location'],'provided_answer':original,'parser_cleanup':opts!=x['options'] or strip_source_chrome(x['text'])!=x['text'],'recovered_key':keymap.get(x['id']),'flags':sorted(set(flags))})
  if flags:repairs.append({'id':rec['id'],'source_id':x['id'],'course':x['course'],'reasons':sorted(set(flags))})
  counts[x['course']]+=1
 write_jsonl(OUT/'parsed_keyed_drafts.jsonl',drafts);write_jsonl(OUT/'parsed_provenance.jsonl',sidecars);write_jsonl(OUT/'conversion_queue.jsonl',pending);write_jsonl(OUT/'parsed_review_queue.jsonl',repairs)
 ready=[x for x in drafts if x['explanation']];unfinished=[x for x in drafts if not x['explanation']]
 summary={'items_received':len(xs),'complete_keyed_four_option_cores':complete_sources,'keyed_mcq_drafts_parsed_without_rewriting':len(drafts),'drafts_with_usable_supplied_explanation':len(ready),'drafts_requiring_explanation':len(unfinished),'source_items_requiring_conversion_or_structural_review':len(pending),'drafts_flagged_for_answer_validation':len(repairs),'recovered_anatomy_keys':len([x for x in recovered if x['id'].startswith('F02-')]),'per_course_parsed':dict(counts),'publishable_questions':0,'cbts_created':0,'status':'PARSER_COMPLETE_REVIEW_AND_CONVERSION_PENDING','source_sha256':sha((DATA/'retained_items.jsonl').read_text())}
 assert len(xs)==len(drafts)+len(pending)
 (OUT/'parser_counts.json').write_text(json.dumps(summary,indent=2))
 export=ROOT/'outputs/phase-2b/parser';export.mkdir(parents=True,exist_ok=True)
 (export/'parsed_keyed_drafts.json').write_text(json.dumps(drafts,ensure_ascii=False,separators=(',',':')))
 (export/'parser_counts.json').write_text(json.dumps(summary,indent=2));print(json.dumps(summary,indent=2))
if __name__=='__main__':main()
