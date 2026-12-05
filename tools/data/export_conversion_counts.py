"""Refresh the user-facing counts from the current, reconciled review ledgers."""
from common import *

def main():
 out=DATA/'phase_2b';export=ROOT/'outputs/phase-2b'
 f=export/'conversion-counts.json';old=load_json(f)
 progress=load_json(export/'progress-counts.json');parser=load_json(export/'parser/pending-parser-counts.json')
 assert progress['source_items_pending']==parser['pending_items_run_through_parser']
 done={x['source_id'] for pattern in ['*-audit.jsonl','*-skipped.jsonl'] for path in (out/'reviews').glob(pattern) for x in read_jsonl(path)}
 def deferred(name):return len({x['source_id'] for x in read_jsonl(out/name)}-done)
 batches=progress['completed_batches'];last=batches[-1] if batches else None
 # The most recent prepared/reviewed batch is selected by its audit timestamp, not lexical course order.
 paths=list((out/'reviews').glob('*-audit.jsonl'))
 latest=max(paths,key=lambda x:x.stat().st_mtime).name.removesuffix('-audit.jsonl')
 countpaths=list(export.glob(f'*/{latest}-counts.json'));assert len(countpaths)==1
 old['leftovers_batch']=load_json(countpaths[0]);old['current']={
 'reviewed_questions_before_final_deduplication':parser['current_reviewed_drafts']['total'],
 'reviewed_script_only':parser['current_reviewed_drafts']['script_only'],
 'reviewed_model_authored_or_modified':parser['current_reviewed_drafts']['model_authored_or_modified'],
 'additional_script_only_drafts_awaiting_validation':parser['script_converts_complete_questions_without_model_writing'],
 'left_for_model':parser['left_for_model_writing_or_source_review'],
 'source_items_processed':progress['source_items_processed'],'source_items_excluded':progress['source_items_skipped'],
 'source_items_converted':progress['source_items_converted'],
 'additional_questions_from_distinct_source_objectives':progress['additional_questions_from_distinct_source_objectives'],
 'source_items_pending':progress['source_items_pending'],
 'flagged_drafts_excluded_from_usable_bank':progress['questions_flagged_uncertain'],
 'deferred_multiobjective_source_records':deferred('deferred_expansion_queue.jsonl'),
 'deferred_reference_source_records':deferred('deferred_reference_queue.jsonl'),
 'calculation_items_checked':progress['questions_per_source_type'].get('calc',0),
 'projected_final_total_before_remaining_validation_and_deduplication':parser['projected_final_questions_before_remaining_validation_and_global_deduplication'],
 'projected_full_cbts_of_250':parser['projected_full_cbts_of_250'],
 'projected_remainder':parser['projected_remainder_questions'],
 'projection_is_provisional':True,'projection_uses_observed_conversion_yield':True,
 'projection_assumes_script_drafts_survive_validation':True,'projection_includes_no_padding':True,
 'final_eligible_total':None,'cbts_created':0}
 checks=read_jsonl(out/'reference_validation_ledger.jsonl')
 old['held_drafts_reference_checked']=len({x['question_id'] for x in checks})
 old['reference_reviewed_source_records']=len({x['source_id'] for x in checks})
 f.write_text(json.dumps(old,indent=2));print(json.dumps(old['current'],indent=2))
if __name__=='__main__':main()
