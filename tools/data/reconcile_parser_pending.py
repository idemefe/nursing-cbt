"""Reconcile mechanical conversion with completed reviews; never infer an answer."""
from common import *
from parse_keyed_mcqs import answer_norm, source_explanation
from apply_review_batch import british
OUT=DATA/'phase_2b'
EXPORT=ROOT/'outputs/phase-2b/parser'
def main():
 sources={x['id']:x for x in read_jsonl(DATA/'retained_items.jsonl')}
 done=set(); history=[]; current=[]
 for path in sorted((OUT/'reviews').glob('*-audit.jsonl')):
  name=path.name.removesuffix('-audit.jsonl')
  qs={q['id']:q for q in read_jsonl(OUT/f'{name}.jsonl')}
  for a in read_jsonl(path):
   done.add(a['source_id']);q=qs[a['id']]
   # Supplied rationale alone is insufficient: all substantive fields must match.
   pure=a.get('explanation_origin','').startswith('Supplied rationale') and not a.get('conversion_origin')
   original=sources[a['source_id']]
   from parse_keyed_mcqs import strip_source_chrome
   pure=pure and q['explanation']==british(source_explanation(original) or '') and q['text']==british(strip_source_chrome(original['text'])) and list(q['options'].values())==[british(strip_source_chrome(v)) for v in original['options']] and a.get('source_key_preserved') and not a.get('correct_option_content_changed')
   row={'source_id':a['source_id'],'batch':name,'origin':'script_only' if pure else 'model_authored_or_modified'}
   current.append(row)
   if name in [f'anatomy-{n:03}' for n in range(1,8)]+['pharmacology-001','pharmacology-002']:history.append(row)
 for path in (OUT/'reviews').glob('*-skipped.jsonl'):done.update(x['source_id'] for x in read_jsonl(path))
 pending=set(sources)-done
 provenance={x['id']:x['source_id'] for x in read_jsonl(OUT/'parsed_provenance.jsonl')}
 overrides={x['id']:x['course'] for x in read_jsonl(OUT/'course_overrides.jsonl')}
 full=[]; core=[]
 for q in read_jsonl(OUT/'parsed_keyed_drafts.jsonl'):
  sid=provenance[q['id']]
  if sid not in pending:continue
  q['course']=overrides.get(sid,q['course'])
  (full if q['explanation'] else core).append((sid,q))
 # A mismatching explicit A-D letter plus answer text is a genuine conflict,
 # not a missing answer. Other malformed/OCR keys require source inspection.
 conflicts=[]
 for sid in sorted(pending):
  x=sources[sid];value=x['provided_answer'];opts=x['options']
  m=re.match(r'^([A-D])[.)\s]+(.+)$',str(value or '').strip())
  if m and len(opts)==4 and m[2].strip() and answer_norm(m[2])!=answer_norm(opts[ord(m[1])-65]):
   conflicts.append({'source_id':sid,'reason_code':'CONFLICTING_SUPPLIED_LETTER_AND_ANSWER_TEXT','reason':'Explicit source answer letter and answer text disagree; excluded without guessing.'})
 conflict_ids={x['source_id'] for x in conflicts}
 full=[(sid,q) for sid,q in full if sid not in conflict_ids]
 script_ids={sid for sid,q in full}
 model_ids=pending-script_ids-conflict_ids
 write_jsonl(OUT/'pending_model_queue.jsonl',[{'source_id':sid} for sid in sources if sid in model_ids])
 write_jsonl(OUT/'script_only_pending_provenance.jsonl',[{'source_id':sid,'id':q['id'],'conversion_origin':'script_only','clinical_validation_pending':True} for sid,q in full])
 write_jsonl(OUT/'conversion_origin_audit.jsonl',current)
 (EXPORT/'script-only-pending-questions.json').write_text(json.dumps([q for sid,q in full],ensure_ascii=False,separators=(',',':')))
 (EXPORT/'conflicting-answer-exclusions.json').write_text(json.dumps(conflicts,ensure_ascii=False,separators=(',',':')))
 # Save exclusions as a separate reviewed source batch so they cannot reappear.
 if conflicts:
  prior=read_jsonl(OUT/'reviews/parser-conflicts-skipped.jsonl') if (OUT/'reviews/parser-conflicts-skipped.jsonl').exists() else []
  write_jsonl(OUT/'reviews/parser-conflicts-skipped.jsonl',prior+conflicts)
 # Historical origin counts describe the original checkpoint, including drafts later withdrawn.
 snapshot=OUT/'historical_625_provenance.jsonl'
 if snapshot.exists():history=read_jsonl(snapshot)
 assert len(history)==625, 'Historical checkpoint must remain fixed at the original 625 drafts'
 def counts(rows):return {'total':len(rows),'script_only':sum(x['origin']=='script_only' for x in rows),'model_authored_or_modified':sum(x['origin']!='script_only' for x in rows)}
 # Projection uses the observed review yield, not a promise of final eligibility.
 previous_skipped=len(done)-len(current)
 rate=len(current)/len(done)
 estimate=len(current)+len(full)+round(len(model_ids)*rate)
 summary={'pending_items_run_through_parser':len(pending),'script_converts_complete_questions_without_model_writing':len(full),'left_for_model_writing_or_source_review':len(model_ids),'new_parser_letter_text_conflicts_excluded':len(conflicts),'review_exclusions_explicitly_coded_answer_conflicts':len({r['source_id'] for f in (OUT/'reviews').glob('*-skipped.jsonl') for r in read_jsonl(f) if 'CONFLICT' in r['reason_code']}),'historical_625_drafts':counts(history),'current_reviewed_drafts':counts(current),'pending_script_parsed_cores_needing_model_explanation':sum(sid in model_ids for sid,q in core),'pending_script_questions_requiring_clinical_validation':len(full),'projected_final_questions_before_remaining_validation_and_global_deduplication':estimate,'projected_full_cbts_of_250':estimate//250,'projected_remainder_questions':estimate%250,'projection_observed_reviewed_questions':len(current),'projection_observed_reviewed_source_items':len(done),'projection_assumes_pending_model_sources_repeat_observed_yield':True,'projection_assumes_script_only_questions_survive_validation':True,'final_eligible_question_count':None,'final_deduplication_complete':False,'cbts_created':0}
 (EXPORT/'pending-parser-counts.json').write_text(json.dumps(summary,indent=2))
 print(json.dumps(summary,indent=2))
if __name__=='__main__':main()
