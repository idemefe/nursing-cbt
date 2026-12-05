"""One-off: protected exact matching, RapidFuzz/TF-IDF candidates, review batches."""
from common import *
from rank_and_prune import quality
from rapidfuzz import fuzz
import csv,time,argparse
ap=argparse.ArgumentParser();ap.add_argument('--finalise',action='store_true');args=ap.parse_args()
start=time.time();xs=read_jsonl(DATA/'source_items.jsonl');byid={x['id']:x for x in xs};removed={};maps={};conflicts=[]
for x in xs:
 reason,flags,score=quality(x);x.update(eligibility_reason=reason,flags=flags,value_score=score)
 x['_norm']=norm(x['text']);x['_opts']=sorted(norm(v) for v in x['options']);x['_protected']=protected(x['text'])
 a=x['provided_answer'];expected=None
 if a:
  m=re.match(r'^\s*([A-E])(?:[.)\s]|$)',str(a))
  if m and 0<=ord(m[1])-65<len(x['options']):expected=norm(x['options'][ord(m[1])-65])
  elif len(str(a))>4:expected=norm(a)
 x['_expected']=expected

def remove(x,why,keep=None):
 if x['id'] not in removed:removed[x['id']]=why;maps[x['id']]=keep

def preference(x):return (-x['value_score'],len(x['text'])>1000,len(x['text']),x['id'])
# Confirmed source copies. F14/F16 overlap was previously checked in sequence for all 203 stems.
for x in xs:
 if x['meta'].get('whole_source_duplicate_of'):
  parent=x['meta']['whole_source_duplicate_of'];keep=x['meta'].get('duplicate_item_id')
  if not keep:
   index=x['location']['entry'];keep=f'{parent}-{index:05d}'
  remove(x,'DUP_FILE',keep)
# Exact: normalised full task and unordered options, not a loose stem-only deletion.
groups=collections.defaultdict(list)
for x in xs:
 if x['id'] not in removed and len(x['_norm'])>=8:
  context=(norm(x['meta'].get('context_heading','')+' '+x['raw_block']) if x['source']=='F23' and not x['options'] else '')
  if not x['options'] and len(x['_norm'].split())<6:
   context=context or x['_expected'] or x['id']
  groups[(x['_norm'],tuple(x['_opts']),context)].append(x)
for key,group in groups.items():
 if len(group)<2:continue
 known={x['_expected'] for x in group if x['_expected']}
 if len(known)>1:
  conflicts.append({'ids':[x['id'] for x in group],'reason':'KEY_CONFLICT'})
  for x in group:x['flags'].append('KEY_CONFLICT')
  continue
 keep=min(group,key=preference)
 for x in group:
  if x is not keep:remove(x,'DUP_EXACT',keep['id'])
# Known generated triples: each false-statement answer explicitly repeats the preceding definition/application.
for x in xs:
 if x['id'] in removed or x['original_kind']!='added' or not x['text'].lower().startswith('true or false:'):continue
 index=int(x['id'].split('-')[1]);prev=byid.get(f"{x['source']}-{index-2:05d}");application=byid.get(f"{x['source']}-{index-1:05d}")
 if prev and application and prev['text'].startswith('Explain ') and application['text'].startswith('How does '):
  ans=norm(str(x['provided_answer']));defn=norm(str(prev['provided_answer']))
  if defn and defn in ans:remove(x,'DUP_CONCEPT',prev['id'])
# Token TF-IDF, fully computed sparse cosine. Rare-token postings find candidates without an all-pairs matrix.
alive=[x for x in xs if x['id'] not in removed];df=collections.Counter();vectors={};token_sets={}
for x in alive:
 ts=x['_norm'].split();tokens=ts+['~'.join(ts[i:i+2]) for i in range(len(ts)-1)];counts=collections.Counter(tokens);vectors[x['id']]=counts;df.update(counts.keys());token_sets[x['id']]=set(ts)
N=len(alive);post=collections.defaultdict(list);lengths={}
for x in alive:
 v={t:(1+math.log(c))*(math.log((N+1)/(df[t]+1))+1) for t,c in vectors[x['id']].items()};vectors[x['id']]=v;lengths[x['id']]=math.sqrt(sum(z*z for z in v.values())) or 1
 for t in token_sets[x['id']]:post[t].append(x['id'])
def cosine(a,b):
 va,vb=vectors[a],vectors[b]
 if len(va)>len(vb):va,vb=vb,va
 return sum(v*vb.get(k,0) for k,v in va.items())/(lengths[a]*lengths[b])
def options_similar(a,b):
 if len(a['options'])<3 or len(a['options'])!=len(b['options']):return False
 available=list(b['_opts'])
 for opt in a['_opts']:
  scores=[fuzz.ratio(opt,z) for z in available];m=max(scores,default=0)
  if m<90:return False
  chosen=available[scores.index(m)]
  if protected(opt)!=protected(chosen):return False
  available.pop(scores.index(m))
 return True
candidates=[];seenpairs=set()
for ix,x in enumerate(alive):
 hits=collections.Counter();tokens=sorted(token_sets[x['id']],key=lambda t:(len(post[t]),t))[:10]
 for t in tokens:
  if len(post[t])>N*.15:continue
  for target in post[t]:
   if target!=x['id']:hits[target]+=1
 for target,overlap in sorted(hits.items(),key=lambda z:(-z[1],z[0]))[:24]:
  if overlap<2:continue
  a,b=sorted([x['id'],target]);pair=(a,b)
  if pair in seenpairs:continue
  seenpairs.add(pair);y=byid[target]
  if min(len(x['_norm']),len(y['_norm']))<12:continue
  ratio=fuzz.ratio(x['_norm'],y['_norm']);cos=cosine(x['id'],target)
  option_candidate=options_similar(x,y) if cos>=.55 and ratio>=65 else False
  answer_candidate=bool(x['_expected'] and x['_expected']==y['_expected'] and len(x['_expected'])>=5 and cos>=.40 and x['course']==y['course'])
  if ratio<94 and cos<.90 and not option_candidate and not answer_candidate:continue
  # Preserve changed clinical values/negation/populations; review rather than collapsing a numerical variant.
  same_protected=x['_protected']==y['_protected']
  same_key=(not x['_expected'] or not y['_expected'] or x['_expected']==y['_expected'])
  option_match=option_candidate or options_similar(x,y)
  exact_task=x['_norm']==y['_norm']
  # Automatic near merging needs task equivalence and options; similarity alone is not a clinical judgement.
  safe=same_protected and same_key and option_match and exact_task
  candidates.append({'a':a,'b':b,'ratio':round(ratio,3),'cosine':round(cos,5),'protected_equal':same_protected,'options_match':option_match,'key_compatible':same_key,'automatic':safe,'concept_candidate':bool(option_candidate or answer_candidate)})
 if ix%2000==0:print(json.dumps({'processed':ix,'candidates':len(candidates),'elapsed_seconds':round(time.time()-start)}),flush=True)
# Representative-based clusters; do not chain together mutually dissimilar clinical tasks.
for c in sorted(candidates,key=lambda z:(-z['ratio'],-z['cosine'])):
 if not c['automatic']:continue
 a,b=byid[c['a']],byid[c['b']]
 if a['id'] in removed or b['id'] in removed:continue
 keep,drop=sorted([a,b],key=preference);remove(drop,'DUP_NEAR',keep['id'])
# Review only surviving candidate pairs, at most 100 compact pairs per batch.
review=[]
for c in candidates:
 if c['a'] in removed or c['b'] in removed:continue
 if c['automatic']:continue
 if not c['protected_equal']:
  # Meaningfully changed lab numbers/negation are retained as distinct variants by default.
  continue
 a,b=byid[c['a']],byid[c['b']]
 if a['eligibility_reason'] or b['eligibility_reason']:continue
 review.append({**c,'text_a':a['text'][:600],'text_b':b['text'][:600],'answer_a':a['_expected'],'answer_b':b['_expected'],'course_a':a['course'],'course_b':b['course']})
write_jsonl(DATA/'duplicate_candidates.jsonl',candidates);write_jsonl(DATA/'review_pairs.jsonl',review)
for p in (DATA/'review_batches').glob('source-*.json'):p.unlink()
for i in range(0,len(review),100):(DATA/'review_batches'/f'source-{i//100+1:03}.json').write_text(json.dumps(review[i:i+100],ensure_ascii=False,separators=(',',':')))
# Explicit compact model decisions are separate from automatic matching and remain auditable.
decisions_path=DATA/'review_decisions.jsonl'
all_decisions=read_jsonl(decisions_path) if decisions_path.exists() else []
if (DATA/'supplemental_review_decisions.jsonl').exists():all_decisions+=read_jsonl(DATA/'supplemental_review_decisions.jsonl')
if all_decisions:
 for d in all_decisions:
  drop=d['drop'];keep=d['keep'];reason=d['reason']
  if drop not in byid or keep not in byid:raise ValueError('Unknown reviewed source ID')
  if reason not in ['DUP_NEAR','DUP_CONCEPT','ANSWER_LEAK']:raise ValueError('Invalid review decision')
  seen=set()
  while keep in removed and maps.get(keep):
   if keep in seen:raise ValueError('Reviewed representative cycle')
   seen.add(keep);keep=maps[keep]
  if drop not in removed and drop!=keep:remove(byid[drop],reason,keep)
review_audit=[]
for path in [DATA/'reports/source_pair_review.jsonl',DATA/'reports/supplemental_pair_review.jsonl']:
 if path.exists():review_audit+=read_jsonl(path)
reviewed={tuple(sorted([d['a'],d['b']])) for d in review_audit}
unreviewed=[c for c in review if tuple(sorted([c['a'],c['b']])) not in reviewed]
if args.finalise and unreviewed:raise ValueError(f'{len(unreviewed)} candidate pairs require explicit review')
# Apply independently supported low-value exclusions AFTER duplication stages.
for x in xs:
 if x['id'] not in removed and x['eligibility_reason']:remove(x,x['eligibility_reason'])
retained=[]
for x in xs:
 if x['id'] not in removed:
  item={k:v for k,v in x.items() if not k.startswith('_')};retained.append(item)
write_jsonl(DATA/'retained_items.jsonl',retained)
with (DATA/'removed_items.csv').open('w',newline='') as f:
 w=csv.writer(f);w.writerow(['id','reason_code']);w.writerows(sorted(removed.items()))
def final_representative(id):
 seen=set()
 while id in removed:
  if id in seen:raise ValueError('Duplicate representative cycle')
  seen.add(id);id=maps.get(id)
  if id is None:return None
 if id not in byid:raise ValueError('Missing representative')
 return id
write_jsonl(DATA/'duplicate_representatives.jsonl',[{'id':k,'representative_id':v,'kept_id':final_representative(k),'reason':removed[k]} for k,v in maps.items()])
origins=collections.defaultdict(list)
for x in xs:
 representative=final_representative(x['id'])
 if representative:origins[representative].append({'id':x['id'],'source':x['source'],'location':x['location']})
write_jsonl(DATA/'retained_provenance.jsonl',[{'id':id,'origins':items} for id,items in origins.items()])
write_jsonl(DATA/'repair_queue.jsonl',[{'id':x['id'],'flags':x['flags'],'source':x['source'],'location':x['location']} for x in retained if x['flags']])
write_jsonl(DATA/'key_conflicts.jsonl',conflicts)
reasons=collections.Counter(removed.values());courses=[]
for course in COURSES:
 received=sum(x['course']==course for x in xs);kept=sum(x['course']==course for x in retained)
 if received:courses.append({'course':course,'received':received,'exact_duplicates_removed':sum(x['course']==course and removed.get(x['id']) in ['DUP_FILE','DUP_EXACT'] for x in xs),'near_duplicates_removed':sum(x['course']==course and removed.get(x['id']) in ['DUP_NEAR','DUP_CONCEPT','ANSWER_LEAK'] for x in xs),'low_value_removed':sum(x['course']==course and x['id'] in removed and removed[x['id']] not in ['DUP_FILE','DUP_EXACT','DUP_NEAR','DUP_CONCEPT','ANSWER_LEAK'] for x in xs),'remaining':kept})
summary={'items_received':len(xs),'exact_duplicates_removed':sum(reasons[k] for k in ['DUP_FILE','DUP_EXACT']),'near_duplicates_removed':sum(reasons[k] for k in ['DUP_NEAR','DUP_CONCEPT','ANSWER_LEAK']),'low_value_removed':sum(v for k,v in reasons.items() if k not in ['DUP_FILE','DUP_EXACT','DUP_NEAR','DUP_CONCEPT','ANSWER_LEAK']),'remaining':len(retained),'by_reason':dict(reasons),'per_course':courses,'review_pairs':len(review),'review_decisions':len(all_decisions),'unreviewed_pairs':len(unreviewed),'key_conflicts':len(conflicts),'repair_queue':sum(bool(x['flags']) for x in retained),'thresholds':{'rapidfuzz_ratio':94,'tfidf_cosine':.90,'automatic_near_requires_exact_normalised_task':True,'option_supported_concept_cosine':.55,'same_answer_concept_cosine':.40},'source_ledger_sha256':sha((DATA/'source_items.jsonl').read_text()),'status':'REVIEW_PENDING' if not args.finalise else 'PRUNING_PASS_COMPLETE_NOT_CONVERTED'}
assert summary['items_received']==summary['exact_duplicates_removed']+summary['near_duplicates_removed']+summary['low_value_removed']+summary['remaining']
(DATA/'reports'/'phase_2a_counts.json').write_text(json.dumps(summary,indent=2));print(json.dumps(summary,indent=2))
