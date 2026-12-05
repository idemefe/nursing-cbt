"""One-off eligibility flags/ranking; never converts or writes new MCQs."""
from common import *
# Only explicit source defects and narrowly specified non-clinical trivia are automatic exclusions.
OVERRIDES={}
if (DATA/'source_review_overrides.jsonl').exists():
 for record in read_jsonl(DATA/'source_review_overrides.jsonl'):
  previous=OVERRIDES.get(record['id'],{});flags=sorted(set(previous.get('flags',[])+record.get('flags',[])))
  OVERRIDES[record['id']]={**previous,**record,'flags':flags}
TRIVIA=re.compile(r'\b(?:birthplace|born (?:on|in)|year.{0,30}(?:invented|inventor)|father of computers|first web browser|binary equivalent of decimal|full (?:form|meaning) of (?:html|http|www|url|rom|ram|cd.?rom)|who.{0,30}(?:invented|discovered).{0,30}(?:computer|penicillin|streptomycin)|which.{0,20}(?:book|novel).{0,20}(?:written|author))\b',re.I)
# Historic age/adult-dose formula questions are retained for explicit review, not silently labelled obsolete.
def quality(x):
 t=x['text'];o=x['options'];override=OVERRIDES.get(x['id'],{});flags=list(override.get('flags',[]));reason=override.get('eligibility_reason')
 if x['meta'].get('practical_station'):reason='NOT_MCQ'
 words=re.findall('[A-Za-z]{2,}',t)
 if len(words)<3 or len(t)<12:
  if not ((x['provided_answer'] and len(words)>=2) or (len(o)>=3 and len(words)>=2)):reason=reason or 'FRAGMENT'
 if not re.search(r'[A-Za-z]{3,}',t):reason=reason or 'FRAGMENT'
 if re.search(r'(?:https?://|www\.|15% Discount|Scanned by Cam Scanner|For More Information)',t,re.I) and len(words)<30:reason=reason or 'FRAGMENT'
 if TRIVIA.search(t):reason=reason or 'TRIVIA'
 if len(t)>1500:flags.append('BOUNDARY_OR_LONG_STEM_REVIEW')
 if x['source']=='F22':
  if len(words)<4 and len(o)<2:reason=reason or 'FRAGMENT'
  noisy=sum(1 for ch in t if not(ch.isalnum() or ch.isspace() or ch in "'’,-.():;?%/+=<>°"))/max(len(t),1)
  if noisy>.09:flags.append('OCR_TEXT_REVIEW')
  if len(o)!=4:flags.append('OCR_OPTIONS_REVIEW')
 if x['source']=='F23' and x['location'].get('page',0)<104 and len(words)<6:flags.append('RECALL_CONTEXT_REVIEW')
 if re.search(r'\b(?:this|they|it|these|that|the condition|this disorder|this disease|third phase)\b',t,re.I) and len(words)<9:flags.append('CONTEXT_REVIEW')
 if re.search(r'\b(?:all|none) of (?:the )?(?:above|these)|both [a-e] and [a-e]', ' '.join(o),re.I):flags.append('OPTION_REPAIR')
 if re.search(r'select all|multiple response|mark all|choose all',t,re.I):flags.append('SATA_TO_SBA_REVIEW')
 if len(o)==5:flags.append('FIVE_OPTIONS_REVIEW')
 if x['provided_answer'] is None and x['meta'].get('separate_answer_key'):flags.append('RECOVER_SUPPLIED_KEY')
 elif x['provided_answer'] is None:flags.append('UNANSWERED')
 if re.search(r'Young.?s formula|Clark.?s (?:rule|formula)|Fried.?s (?:rule|formula)|hypoxic (?:drive|stimulus)|sliding.scale.only|ipecac|milk.{0,15}chest tube|routine.{0,15}clamp',x['raw_block'],re.I):flags.append('PRACTICE_REFERENCE_REVIEW')
 score=0
 if len(o) in [4,5]:score+=8
 if x['provided_answer']:score+=4
 if x['meta'].get('teaching_note'):score+=2
 if re.search(r'\b(?:first|priority|immediate|urgent|initial|most appropriate|best action)\b',t,re.I):score+=6
 if re.search(r'\b(?:patient|client|admitted|receiving|postoperative|infant|pregnant)\b',t,re.I):score+=3
 if re.search(r'\b(?:sepsis|airway|shock|haemorrhage|hemorrhage|anaphylaxis|hypoglycaemia|hypoglycemia|infection|dose|dosage|resuscitation|fluid|electrolyte)\b',t,re.I):score+=3
 if x['source_type']=='calc':score+=4
 if x['original_kind'] not in ['original','supplied','new']:score-=1
 score-=sum(f in ['OCR_TEXT_REVIEW','OCR_OPTIONS_REVIEW','BOUNDARY_OR_LONG_STEM_REVIEW'] for f in flags)*3
 if reason:score-=100
 return reason,sorted(set(x['flags']+flags)),score
if __name__=='__main__':
 xs=read_jsonl(DATA/'source_items.jsonl')
 for x in xs:
  reason,flags,score=quality(x);x['eligibility_reason']=reason;x['flags']=flags;x['value_score']=score
 write_jsonl(DATA/'ranked_source_items.jsonl',xs)
 print(json.dumps({'items':len(xs),'automatic_low_value_candidates':dict(collections.Counter(x['eligibility_reason'] for x in xs if x['eligibility_reason']))}))
