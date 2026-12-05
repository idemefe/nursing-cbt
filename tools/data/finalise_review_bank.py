"""One-off preparation: quarantine unresolved evidence, deduplicate eligible drafts, allocate 250-item CBTs. Never imported by app."""
from common import *
from apply_review_batch import validate
from parse_keyed_mcqs import conversion_source
from rapidfuzz import fuzz
import random,copy
P=DATA/'phase_2b';OUT=ROOT/'outputs/phase-2b/final';OUT.mkdir(parents=True,exist_ok=True)
def save(name,x): (OUT/name).write_text(json.dumps(x,ensure_ascii=False,separators=(',',':')))
def key(q):return norm(q['options'][q['correct_answer']],False)
def preference(q):return (q['review_status']!='verified',q['id'] not in refids,q['source_type'] not in ['mcq','calc'],len(q['text']),q['id'])
sources={x['id']:x for x in read_jsonl(DATA/'retained_items.jsonl')};before=sha((DATA/'retained_items.jsonl').read_text())
reviewed=read_jsonl(P/'reviewed_questions.jsonl');script=load_json(ROOT/'outputs/phase-2b/parser/script-only-pending-questions.json')
prov={r['id']:r['source_id'] for r in read_jsonl(P/'script_only_pending_provenance.jsonl')};modelids={r['source_id'] for r in read_jsonl(P/'pending_model_queue.jsonl')}
audits={};excluded={}
for f in (P/'reviews').glob('*-audit.jsonl'):
 for r in read_jsonl(f):audits[r['id']]=r
for f in (P/'reviews').glob('*-skipped.jsonl'):
 for r in read_jsonl(f):excluded[r['source_id']]=r
supp_path=P/'review-update-conversions.jsonl'
supp=read_jsonl(supp_path) if supp_path.exists() else []
suppaudit=read_jsonl(P/'review-update-audit.jsonl') if supp else []
reviewed+=supp
audits.update({r['id']:r for r in suppaudit})
modelids-={r['source_id'] for r in suppaudit}
refids={r['question_id'] for r in read_jsonl(P/'reference_validation_ledger.jsonl')}
held={}
for name in ['deferred_reference_queue.jsonl','deferred_expansion_queue.jsonl']:
 for r in read_jsonl(P/name):held.setdefault(r['source_id'],[]).append(r)
flagged=[];candidates=[];format_checks=[];origins={};pending_dispositions={}
def flag(q,sid,reason,stage,details=None):
 record={'question_id':q['id'] if q else None,'source_id':sid,'reason_code':reason,'stage':stage,'outside_review_required':True}
 if q:
  record['question']=copy.deepcopy(q);record['question']['review_status']='uncertain';record['question']['cbt_id']=None
 if details:record['details']=details
 flagged.append(record)
for q in reviewed:
 sid=audits[q['id']]['source_id'];origins[q['id']]=sid
 try:validate(q);format_checks.append({'id':q['id'],'stage':'reviewed','format_valid':True})
 except (AssertionError,ValueError,TypeError) as e:
  flag(q,sid,'FORMAT_VALIDATION_FAILED','reviewed',str(e));format_checks.append({'id':q['id'],'stage':'reviewed','format_valid':False});continue
 if q['review_status']=='uncertain':flag(q,sid,'EXISTING_UNCERTAIN_ANSWER_OR_CLINICAL_CLAIM','reviewed')
 else:candidates.append(q)
nonclinical={'research-statistics','informatics','management-teaching','health-economics','anatomy-physiology'}
clinical_action=re.compile(r'\b(?:administer|medication|drug|dose|dosage|treat|therapy|first action|priority|emergency|resuscitat|contraindicat|patient with|client with|pregnan|infant|newborn|neonat|postoperat|post-operat|disease|infection|diagnos|prescrib|mg|mmol|intravenous)\w*\b',re.I)
for q in script:
 sid=prov[q['id']];origins[q['id']]=sid;x=sources[sid]
 try:validate(q);format_checks.append({'id':q['id'],'stage':'pending_script','format_valid':True})
 except (AssertionError,ValueError,TypeError) as e:
  flag(q,sid,'FORMAT_VALIDATION_FAILED','pending_script',str(e));pending_dispositions[sid]='flagged_script_format';format_checks.append({'id':q['id'],'stage':'pending_script','format_valid':False});continue
 reasons=[]
 if q['course'] not in nonclinical or clinical_action.search(q['text']+' '+' '.join(q['options'].values())):reasons.append('CLINICAL_ANSWER_REQUIRES_OUTSIDE_REVIEW')
 if x.get('flags'):reasons.append('SOURCE_FLAGS_REQUIRE_REVIEW')
 if reasons:
  flag(q,sid,reasons[0],'pending_script',{'reason_codes':reasons,'source_flags':x.get('flags',[]),'clinical_review_completed':False});pending_dispositions[sid]='flagged_script_clinical_or_source'
 else:
  q=copy.deepcopy(q);q['review_status']='ai_generated';candidates.append(q);pending_dispositions[sid]='script_format_passed_source_answer_retained';origins[q['id']]=sid
for sid in sorted(modelids):
 x=conversion_source(sources[sid]);record={'source_id':sid,'question_id':None,'stage':'pending_model_or_source_review','reason_code':'UNRESOLVED_SOURCE_OBJECTIVES_OR_ANSWER_REQUIRES_REVIEW','outside_review_required':True,'conversion_status':'not_converted_requires_source_or_clinical_review','source_record':x,'prior_review_reasons':held.get(sid,[]),'all_original_source_content_preserved':True}
 flagged.append(record);pending_dispositions[sid]='flagged_unconverted_source'
assert not (modelids & set(prov.values()))
seen_sources={a['source_id'] for a in audits.values()}|set(excluded)
assert seen_sources|set(pending_dispositions)==set(sources)
assert not (seen_sources & set(pending_dispositions))
# Exact task equivalence independent of option order; answer disagreements quarantine all copies.
groups=collections.defaultdict(list)
for q in candidates:groups[norm(q['text'],False)].append(q)
removed=[];alive=[]
for stem,group in groups.items():
 if len(group)==1:alive+=group;continue
 if len({key(q) for q in group})!=1:
  for q in group:flag(q,origins[q['id']],'DUPLICATE_STEM_CONFLICTING_ANSWERS','final_dedup')
  continue
 group.sort(key=preference);alive.append(group[0])
 for q in group[1:]:removed.append({'question_id':q['id'],'source_id':origins[q['id']],'reason_code':'DUPLICATE_EXACT_NORMALISED_STEM','retained_question_id':group[0]['id']})
# Full sparse TF-IDF cosine across every pair sharing a token, no sampling/nearest-neighbour truncation.
N=len(alive);df=collections.Counter();raw={};post=collections.defaultdict(list);vectors={}
for i,q in enumerate(alive):
 tokens=norm(q['text']).split();counts=collections.Counter(tokens+['~'.join(tokens[j:j+2]) for j in range(len(tokens)-1)]);raw[i]=counts;df.update(counts.keys())
for i,v in raw.items():
 w={t:(1+math.log(n))*(1+math.log((N+1)/(df[t]+1))) for t,n in v.items()};length=math.sqrt(sum(z*z for z in w.values())) or 1
 vectors[i]={t:z/length for t,z in w.items()}
 for t in w:post[t].append(i)
near=[];unsafe=set();auto_drop={}
for i,q in enumerate(alive):
 scores=collections.defaultdict(float)
 for t,w in vectors[i].items():
  for j in post[t]:
   if j>i:scores[j]+=w*vectors[j][t]
 for j,cos in scores.items():
  if cos<.55:continue
  other=alive[j];ratio=fuzz.ratio(norm(q['text']),norm(other['text']));same_answer=key(q)==key(other)
  if not (cos>=.82 or ratio>=92 or (same_answer and cos>=.55)):continue
  # Changed numbers, negation, timing and populations are deliberately protected from automatic merging.
  protected_equal=protected(q['text'])==protected(other['text'])
  if not protected_equal and not (same_answer and (cos>=.85 or ratio>=92)):continue
  entry={'a':q['id'],'b':other['id'],'tfidf_cosine':round(cos,6),'rapidfuzz_ratio':round(ratio,3),'same_correct_option_text':same_answer,'protected_equal':protected_equal}
  near.append(entry)
  # Only almost-identical tasks, answers AND alternatives can merge automatically.
  same_opts=sorted(norm(v,False) for v in q['options'].values())==sorted(norm(v,False) for v in other['options'].values())
  if same_answer and same_opts and protected_equal and ratio>=98:
   keep,drop=sorted([q,other],key=preference);auto_drop[drop['id']]=keep['id'];entry['disposition']='near_duplicate'
  else:unsafe.update([q['id'],other['id']]);entry['disposition']='both_quarantined_for_concept_or_answer_review'
# Resolve representative chains; uncertainty follows any candidate connected to a flagged representative.
for drop in list(auto_drop):
 k=auto_drop[drop];seen={drop}
 while k in auto_drop:
  assert k not in seen;seen.add(k);k=auto_drop[k]
 auto_drop[drop]=k
 if k in unsafe:unsafe.add(drop)
eligible=[]
for q in alive:
 if q['id'] in unsafe:flag(q,origins[q['id']],'POTENTIAL_NEAR_OR_CONCEPT_DUPLICATE_REQUIRES_REVIEW','final_dedup')
 elif q['id'] in auto_drop:removed.append({'question_id':q['id'],'source_id':origins[q['id']],'reason_code':'DUPLICATE_NEAR_EQUIVALENT_OPTIONS','retained_question_id':auto_drop[q['id']]})
 else:eligible.append(copy.deepcopy(q))
assert len({q['id'] for q in eligible})==len(eligible)
# All unresolved candidate-pair endpoints are outside the eligible bank.
ids={q['id'] for q in eligible};assert not any(p['a'] in ids and p['b'] in ids for p in near)
# Deterministic proportional selection and distribution; no invented questions, no repeated IDs.
rng=random.Random(20261023);bycourse=collections.defaultdict(list)
for q in eligible:bycourse[q['course']].append(q)
for arr in bycourse.values():rng.shuffle(arr)
full=len(eligible)//250;total=full*250
quotas={c:math.floor(len(a)*total/len(eligible)) for c,a in bycourse.items()} if eligible else {}
for c in sorted(quotas,key=lambda c:(-(len(bycourse[c])*total/len(eligible)-quotas[c]),c))[:total-sum(quotas.values())]:quotas[c]+=1
cbts=[[] for _ in range(full)];loads=[collections.Counter() for _ in cbts];reserve=[]
for c in sorted(bycourse,key=lambda c:(quotas[c],c)):
 arr=bycourse[c];chosen=arr[:quotas[c]];reserve+=arr[quotas[c]:]
 for q in chosen:
  available=[i for i in range(full) if len(cbts[i])<250]
  i=min(available,key=lambda i:(loads[i][c],len(cbts[i]),i));cbts[i].append(q);loads[i][c]+=1
allocated=[];tests=[]
for i,qs in enumerate(cbts,1):
 assert len(qs)==250;rng.shuffle(qs);targets=list('ABCD')*62+['ABCD'[(i-1)%4],'ABCD'[i%4]];rng.shuffle(targets)
 for q,target in zip(qs,targets):
  correct=q['options'][q['correct_answer']];wrong=[v for k,v in q['options'].items() if k!=q['correct_answer']];rng.shuffle(wrong);options={};it=iter(wrong)
  for letter in 'ABCD':options[letter]=correct if letter==target else next(it)
  q['options']=options;q['correct_answer']=target;q['cbt_id']=i;validate(q,allocated=True)
 allocated+=qs;save(f'cbt-{i:02d}.json',qs);tests.append({'cbt_id':i,'name':f'CBT {i}','questions':250,'per_course':dict(sorted(collections.Counter(q['course'] for q in qs).items())),'answers':dict(sorted(collections.Counter(q['correct_answer'] for q in qs).items()))})
assert len(allocated)==total and len({q['id'] for q in allocated})==total
assert {q['id'] for q in allocated}|{q['id'] for q in reserve}==ids
save('eligible-question-bank.json',eligible);save('unallocated-remainder.json',reserve);save('flagged-for-review.json',flagged);save('removed-final-duplicates.json',removed);save('near-duplicate-review-pairs.json',near);save('format-validation.json',format_checks)
question_disposition={q['id']:'allocated' for q in allocated};question_disposition.update({q['id']:'eligible_remainder' for q in reserve});question_disposition.update({r['question_id']:'flagged' for r in flagged if r.get('question_id')});question_disposition.update({r['question_id']:'removed_duplicate' for r in removed})
assert set(question_disposition)=={q['id'] for q in reviewed+script}
sourceq=collections.defaultdict(list)
for qid,sid in origins.items():sourceq[sid].append({'question_id':qid,'disposition':question_disposition[qid]})
coverage=[]
for sid in sources:
 if sid in excluded:coverage.append({'source_id':sid,'disposition':'previously_excluded','reason_code':excluded[sid]['reason_code']})
 elif sid in modelids:coverage.append({'source_id':sid,'disposition':'flagged_unconverted_source'})
 else:coverage.append({'source_id':sid,'questions':sourceq[sid]})
save('source-coverage-ledger.json',coverage)
counts={'status':'ALL_SOURCE_RECORDS_ACCOUNTED_FOR_WITH_UNRESOLVED_ITEMS_QUARANTINED','all_model_conversions_completed':not modelids,'source_records_total':len(sources),'source_records_without_disposition':0,'pending_sources_at_start':len(pending_dispositions),'pending_script_drafts_format_checked':len(script),'new_source_conversions':len(supp),'pending_model_sources_flagged_unconverted':len(modelids),'reviewed_drafts_before_final_dedup':len(reviewed),'flagged_question_drafts':sum(bool(r.get('question_id')) for r in flagged),'flagged_unconverted_sources':len(modelids),'flagged_records_total':len(flagged),'final_duplicate_questions_removed':len(removed),'near_or_concept_pairs_screened':len(near),'eligible_questions':len(eligible),'cbts_of_250':full,'allocated_questions':len(allocated),'unallocated_remainder':len(reserve),'target_12500_shortfall':max(0,12500-len(eligible)),'padding_added':0,'previous_source_exclusions':len(excluded),'per_cbt':tests,'per_course':[{'course':c,'eligible':len(bycourse[c]),'allocated':sum(q['course']==c for q in allocated),'remainder':sum(q['course']==c for q in reserve),'cbts_containing_course':sum(bool(t['per_course'].get(c)) for t in tests)} for c in COURSES],'all_courses_in_each_cbt':all(all(t['per_course'].get(c,0)>0 for c in COURSES) for t in tests),'clinical_signoff_claimed':False,'script_validation_scope':'Format, source flags, explicit clinical-review quarantine and duplicate screening; code does not establish clinical correctness.','dedup_scope':'Exact normalised stems, full sparse word/bigram TF-IDF cosine, protected clinical differences, conservative quarantine of unresolved near/concept candidates; no claim of exhaustive human semantic review.','thresholds':{'cosine':.82,'fuzzy':92,'same_answer_cosine':.55,'safe_near_merge_fuzzy':98},'allocation_seed':20261023,'answer_rebalancing':'62 or63 per option per CBT; original correct-option text preserved','source_ledger_unchanged':before==sha((DATA/'retained_items.jsonl').read_text()),'app_build_started':False,'original_50_cbt_target_met':full==50,'tests_are_draft_study_allocations':True}
assert counts['source_ledger_unchanged'];save('final-counts.json',counts)
print(json.dumps({k:v for k,v in counts.items() if k not in ['per_cbt','per_course']},indent=2))
