"""Trace source-duplicate removals to a surviving question or explicit pending source."""
from common import *
OUT=DATA/'phase_2b'
def main():
 sources={x['id']:x for x in read_jsonl(DATA/'source_items.jsonl')};retained={x['id'] for x in read_jsonl(DATA/'retained_items.jsonl')}
 reps={x['id']:x.get('kept_id',x.get('representative_id')) for x in read_jsonl(DATA/'duplicate_representatives.jsonl')}
 audits=collections.defaultdict(list)
 for f in (OUT/'reviews').glob('*-audit.jsonl'):
  for x in read_jsonl(f):audits[x['source_id']].append(x)
 skips={x['source_id']:x for f in (OUT/'reviews').glob('*-skipped.jsonl') for x in read_jsonl(f)}
 qs={x['id']:x for x in read_jsonl(OUT/'reviewed_questions.jsonl')}
 script={x['source_id'] for x in read_jsonl(OUT/'script_only_pending_provenance.jsonl')}
 routes=[];issues=[]
 for sid,x in skips.items():
  targets=list(dict.fromkeys(([x['retained_source_id']] if x.get('retained_source_id') else [])+x.get('additional_retained_source_ids',[])))
  for target in targets:
   chain=[sid];seen={sid};cur=target
   while True:
    chain.append(cur)
    if cur in seen:status='duplicate_cycle';break
    seen.add(cur)
    if cur in audits:
     children=[qs[a['id']] for a in audits[cur]];status='reviewed_uncertain' if any(q['review_status']=='uncertain' for q in children) else 'reviewed_draft';break
    if cur in skips:
     nxt=skips[cur].get('retained_source_id')
     if nxt:cur=nxt;continue
     status='representative_excluded_for_other_reason';break
    if cur in reps and reps[cur] and reps[cur]!=cur:cur=reps[cur];continue
    if cur in retained:status='pending_script_validation' if cur in script else 'pending_model_or_source_review';break
    status='representative_not_in_retained_or_duplicate_ledger';break
   row={'source_id':sid,'representative_source_id':cur,'chain':chain,'status':status};routes.append(row)
   if status in ['duplicate_cycle','representative_excluded_for_other_reason','representative_not_in_retained_or_duplicate_ledger']:issues.append(row)
 write_jsonl(OUT/'duplicate_coverage_audit.jsonl',routes);write_jsonl(OUT/'duplicate_coverage_review_queue.jsonl',issues)
 counts={'source_duplicate_exclusions_traced':len({r['source_id'] for r in routes}),'representative_links_traced':len(routes),'status_counts':dict(collections.Counter(r['status'] for r in routes)),'duplicate_coverage_items_requiring_revisit':len(issues),'all_duplicate_references_resolve_to_reviewed_or_pending_sources':not issues,'final_duplicate_coverage_complete':False,'draft_validation_still_pending':True}
 export=ROOT/'outputs/phase-2b';(export/'duplicate-coverage-counts.json').write_text(json.dumps(counts,indent=2));print(json.dumps(counts,indent=2))
if __name__=='__main__':main()
