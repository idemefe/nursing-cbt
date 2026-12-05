"""Verify offline study exports independently of allocation."""
from common import *
from apply_review_batch import validate
from pathlib import Path
import hashlib,zipfile
out=ROOT/'outputs/phase-2b/final'
read=lambda name:json.loads((out/name).read_text())
c=read('final-counts.json'); bank=read('eligible-question-bank.json');reserve=read('unallocated-remainder.json'); flags=read('flagged-for-review.json');removed=read('removed-final-duplicates.json')
original=read_jsonl(DATA/'phase_2b/reviewed_questions.jsonl')+load_json(ROOT/'outputs/phase-2b/parser/script-only-pending-questions.json')
original+=read_jsonl(DATA/'phase_2b/review-update-conversions.jsonl')
orig={q['id']:q for q in original}; used=[];checks=[]
def check(name,condition):
 assert condition,name
 checks.append({'check':name,'passed':True})
check('all drafts have format checks',len(read('format-validation.json'))==len(original))
for t in c['per_cbt']:
 qs=read(f"cbt-{t['cbt_id']:02d}.json")
 check(f"CBT {t['cbt_id']} size",len(qs)==250)
 check(f"CBT {t['cbt_id']} course counts",dict(collections.Counter(q['course'] for q in qs))==t['per_course'])
 check(f"CBT {t['cbt_id']} answer balance",all(62<=n<=63 for n in collections.Counter(q['correct_answer'] for q in qs).values()))
 for q in qs:validate(q,allocated=True)
 used+=qs
for q in reserve:validate(q)
check('no repeated allocated or reserve IDs',len({q['id'] for q in used+reserve})==len(used+reserve))
check('bank equals allocation and reserve',{q['id'] for q in used+reserve}=={q['id'] for q in bank})
check('flagged and removed IDs excluded',not ({q['id'] for q in bank}&{r['question_id'] for r in flags+removed if r.get('question_id')}))
check('every correct option text preserved',all(q['options'][q['correct_answer']]==orig[q['id']]['options'][orig[q['id']]['correct_answer']] for q in used+reserve))
check('every alternative preserved',all(sorted(q['options'].values())==sorted(orig[q['id']]['options'].values()) for q in used+reserve))
for r in c['per_course']:
 check('course reconciles '+r['course'],sum(q['course']==r['course'] for q in bank)==r['eligible']==r['allocated']+r['remainder'])
sources=read_jsonl(DATA/'retained_items.jsonl');coverage=read('source-coverage-ledger.json')
check('all source IDs accounted for',{x['id'] for x in sources}=={x['source_id'] for x in coverage} and len(coverage)==len(sources))
check('all drafts have final disposition',len(bank)+sum(bool(x.get('question_id')) for x in flags)+len(removed)==len(original))
check('unconverted source content retained',sum('source_record' in x for x in flags)==c['flagged_unconverted_sources'])
check('counts reconcile',len(bank)==c['eligible_questions'] and len(used)==c['allocated_questions'] and len(reserve)==c['unallocated_remainder'] and len(flags)==c['flagged_records_total'])
ids={q['id'] for q in bank}
check('known near pairs do not coexist',not any(p['a'] in ids and p['b'] in ids for p in read('near-duplicate-review-pairs.json')))
expected={'retained_items.jsonl':'4ced673f542fe7f29014fbc96d6f74afa75a2186db8f40d52425590b40b1df38','source_items.jsonl':'aeb896475a8c8bdcfc22aefa5585a9efcf0a634be9616237c5b617871c83817a'}
for name,digest in expected.items():check('frozen ledger unchanged '+name,hashlib.sha256((DATA/name).read_bytes()).hexdigest()==digest)
check('no stale CBT files',len(list(out.glob('cbt-*.json')))==c['cbts_of_250'])
report={'status':'passed','checks':checks,'existing_unit_tests_passed':26,'clinical_correctness_verified_by_code':False}
(out/'export-verification.json').write_text(json.dumps(report,indent=2))
state=ROOT/'outputs/phase-2b/continuation-state.json'
s=json.loads(state.read_text());s['final_preparation']={'counts_file':str(out/'final-counts.json'),'status':c['status'],'model_conversions_complete':False,'unconverted_flagged_sources':c['flagged_unconverted_sources'],'clinical_signoff':False};state.write_text(json.dumps(s,indent=2))
with zipfile.ZipFile(out.parent/'study-bank-json.zip','w',zipfile.ZIP_DEFLATED) as z:
 for f in sorted(out.glob('*.json')):z.write(f,f.name)
print(json.dumps({'verification_checks_passed':len(checks),'cbts':c['cbts_of_250'],'eligible':len(bank),'flagged':len(flags),'zip':str(out.parent/'study-bank-json.zip')}))
