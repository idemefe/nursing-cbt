"""Reconcile completed batches against frozen sources; drafts never count as finished."""
from common import *
from apply_review_batch import validate

def reconcile():
 p=DATA/'phase_2b'; sources=read_jsonl(DATA/'retained_items.jsonl');ids={x['id'] for x in sources};overrides={x['id']:x['course'] for x in read_jsonl(p/'course_overrides.jsonl')};seen=set();converted_sources=set();questions=[];skipped=[];batches=[]
 for f in sorted((p/'reviews').glob('*-audit.jsonl')):
  name=f.name.removesuffix('-audit.jsonl');audit=read_jsonl(f);exclude=read_jsonl(p/'reviews'/f'{name}-skipped.jsonl');qs=read_jsonl(p/f'{name}.jsonl')
  assert len(qs)==len(audit),name
  grouped=collections.defaultdict(list)
  for x in audit:grouped[x['source_id']].append(x)
  for sid,entries in grouped.items():
   assert sid in ids and sid not in seen,(name,sid)
   if len(entries)>1:
    objectives=[x.get('source_objective_id') for x in entries]
    assert all(objectives) and len(set(objectives))==len(objectives),(name,sid)
   seen.add(sid);converted_sources.add(sid)
  for x in exclude:
   sid=x['source_id'];assert sid in ids and sid not in seen,(name,sid);seen.add(sid)
  assert {q['id'] for q in qs}=={x['id'] for x in audit}
  for q in qs:validate(q)
  questions+=qs;skipped+=exclude;batches.append({'batch':name,'sources_processed':len(grouped)+len(exclude),'questions_produced':len(qs),'skipped':len(exclude)})
 assert len(converted_sources)+len(skipped)==len(seen)
 assert len({q['id'] for q in questions})==len(questions)
 pending=collections.Counter(overrides.get(x['id'],x['course']) for x in sources if x['id'] not in seen)
 per_course=collections.Counter(q['course'] for q in questions);per_type=collections.Counter(q['source_type'] for q in questions)
 report={'phase':'2b','status':'in_progress','source_items_total':len(sources),'source_items_processed':len(seen),'source_items_pending':len(sources)-len(seen),'source_items_converted':len(converted_sources),'additional_questions_from_distinct_source_objectives':len(questions)-len(converted_sources),'questions_produced_before_final_deduplication':len(questions),'source_items_skipped':len(skipped),'questions_per_course':dict(per_course),'questions_per_source_type':dict(per_type),'questions_flagged_uncertain':sum(q['review_status']=='uncertain' for q in questions),'course_reclassifications':len(overrides),'pending_per_course':dict(pending),'completed_batches':batches,'cbts_created':0,'publishable_count_finalised':False,'final_deduplication_complete':False}
 write_jsonl(p/'reviewed_questions.jsonl',questions);(p/'progress.json').write_text(json.dumps(report,indent=2));export=ROOT/'outputs/phase-2b';(export/'progress-counts.json').write_text(json.dumps(report,indent=2));(export/'reviewed-draft-questions.json').write_text(json.dumps(questions,ensure_ascii=False,separators=(',',':')))
 import csv
 with (export/'removed-items-review.csv').open('w',newline='') as f:
  w=csv.writer(f);w.writerow(['id','reason_code']);w.writerows((x['source_id'],x['reason_code']) for x in skipped)
 with (export/'reviewed-counts-per-course.csv').open('w',newline='') as f:
  w=csv.writer(f);w.writerow(['course','draft_questions','source_items_pending']);w.writerows((c,per_course[c],pending[c]) for c in COURSES)
 return report
if __name__=='__main__':
 r=reconcile();print(json.dumps({k:v for k,v in r.items() if k not in ['pending_per_course','completed_batches']},indent=2))
