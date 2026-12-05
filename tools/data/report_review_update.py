from common import *
import shutil,math
out=ROOT/'outputs/phase-2b/final';load=lambda n:load_json(out/n)
c=load('final-counts.json');old=load_json(ROOT/'outputs/phase-2b/review-update/preserved-original-flagged-items.json');drafts=[r for r in old if r.get('question_id')];supp=read_jsonl(DATA/'phase_2b/review-update-conversions.jsonl')
reasons=collections.Counter(r['reason_code'] for r in drafts);courses=collections.Counter(r['question']['course'] for r in drafts)
matrix={reason:dict(sorted(collections.Counter(r['question']['course'] for r in drafts if r['reason_code']==reason).items())) for reason in sorted(reasons)}
# Whole-question rounding: each test must contain floor or ceil of its ideal proportional quota.
checks=[]
for t in c['per_cbt']:
 for r in c['per_course']:
  ideal=250*r['eligible']/c['eligible_questions'];actual=t['per_course'].get(r['course'],0)
  assert actual in {math.floor(ideal),math.ceil(ideal)},(t['cbt_id'],r['course'],ideal,actual)
  assert actual>=1
checks.append('Every test contains all19courses at floor or ceil of its ideal250-question share')
report={'phase_3_started':0,'sources_requested':1145,'sources_converted_this_run':len(supp),'sources_still_unconverted':c['flagged_unconverted_sources'],'eligible_questions':c['eligible_questions'],'cbts':{f'CBT {t["cbt_id"]}':t['questions'] for t in c['per_cbt']},'courses_per_cbt':{f'CBT {t["cbt_id"]}':len(t['per_course']) for t in c['per_cbt']},'remainder':c['unallocated_remainder'],'original_flagged_drafts_preserved':len(drafts),'flagged_items_deleted':0,'original_flagged_drafts_by_primary_reason':dict(reasons),'original_flagged_drafts_by_course':dict(sorted(courses.items())),'original_flagged_drafts_by_reason_and_course':matrix,'resolution_routes':{'code_only_clinical_answer_resolution':0,'code_assisted_duplicate_comparison_requires_content_review':{'POTENTIAL_NEAR_OR_CONCEPT_DUPLICATE_REQUIRES_REVIEW':reasons['POTENTIAL_NEAR_OR_CONCEPT_DUPLICATE_REQUIRES_REVIEW']},'nurse_review_with_applicable_guidance':dict(reasons)},'per_course_eligible_allocated_remainder':c['per_course'],'per_cbt_course_counts':c['per_cbt'],'original_flagged_source_records_preserved':1145,'resolved_source_records_retained_in_archive':len(supp),'allocation_rounding_checks_passed':len(c['per_cbt'])*len(c['per_course'])}
assert sum(courses.values())==sum(reasons.values())==5650
(out/'review-update-counts.json').write_text(json.dumps(report,indent=2))
shutil.copyfile(ROOT/'outputs/phase-2b/review-update/preserved-original-flagged-items.json',out/'preserved-original-flagged-items.json')
print(json.dumps({k:v for k,v in report.items() if k not in ['original_flagged_drafts_by_reason_and_course','per_course_eligible_allocated_remainder','per_cbt_course_counts']},indent=2))
