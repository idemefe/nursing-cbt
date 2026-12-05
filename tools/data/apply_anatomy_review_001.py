"""One-off approved, limited review of 100 source MCQs; no bulk rewriting.
Model annotations are explicit below; source keys remain unchanged.
"""
from common import *
from parse_keyed_mcqs import uid,strip_source_chrome,answer_index
OUT=DATA/'phase_2b';source=load_json(OUT/'anatomy-review-001-input.json');keys={x['id']:x['answer'] for x in read_jsonl(OUT/'recovered_keys.jsonl')}
explanations=dict(l.split('\t',1) for l in (OUT/'reviews/anatomy-001-explanations.tsv').read_text().splitlines())
patches={
'F02-00002':('Which organ system helps regulate body temperature through sweating and changes in skin blood flow?','AMBIGUOUS_SYSTEM_QUALIFIER'),
'F02-00006':('Within which organ system do platelets circulate to help stop bleeding?','AMBIGUOUS_SYSTEM_QUALIFIER'),
'F02-00021':('Where does chewing begin the mechanical breakdown of food?','AMBIGUOUS_DIGESTION_SITE'),
'F02-00039':('Which substance is absorbed from intestinal contents by the large intestine?','ABSORPTION_SITE_QUALIFIER'),
'F02-00041':('Which type of immunity provides non-specific defence without requiring previous exposure to a particular pathogen?','INNATE_IMMUNITY_QUALIFIER'),
'F02-00046':('Which immunoglobulin is generally the first antibody secreted during a primary immune response?','PRIMARY_RESPONSE_QUALIFIER'),
'F02-00053':('Which process limits immune responses against the body\'s own healthy tissues?','TOLERANCE_DEFINITION'),
'F02-00063':('Which cells form myelin around axons in the peripheral nervous system?','PNS_MYELIN_QUALIFIER'),
'F02-00067':('Which structure integrates the patellar tendon reflex?','SPINAL_REFLEX_QUALIFIER'),
'F02-00070':('The junction where one neurone communicates with another is called:','SYNAPSE_VERSUS_CLEFT'),
'F02-00099':('What name is given to the three small middle-ear bones that transmit sound vibrations?','OVERLAPPING_BONE_OPTIONS')}
from apply_review_batch import british
questions=[];audit=[];skipped=[]
for x in source:
 id=x['id']
 if id=='F02-00095':
  skipped.append({'source_id':id,'reason_code':'OUTDATED_NO_SINGLE_BEST_ANSWER','reason':'Regional tongue-map premise is invalid; all listed tongue regions can detect sweetness.'});continue
 idx=answer_index(x['provided_answer'] or keys.get(id),x['options']);assert idx is not None and len(x['options'])==4
 stem=british(strip_source_chrome(patches.get(id,(x['text'],None))[0]));opts={letter:british(strip_source_chrome(v)) for letter,v in zip('ABCD',x['options'])}
 why=explanations[id];assert 0<len(why.split())<=25
 rec={'id':uid(id),'text':stem,'options':opts,'correct_answer':'ABCD'[idx],'explanation':why,'course':x['course'],'source_type':'mcq','review_status':'ai_generated','cbt_id':None}
 questions.append(rec)
 audit.append({'id':rec['id'],'source_id':id,'source_key_preserved':True,'source_answer':x['provided_answer'] or keys.get(id),'key_changed':False,'stem_changed':stem!=strip_source_chrome(x['text']),'options_changed':list(opts.values())!=[strip_source_chrome(v) for v in x['options']],'repair_reason':patches.get(id,(None,'BRITISH_ENGLISH_STYLE' if stem!=x['text'] or list(opts.values())!=x['options'] else 'EXPLANATION_ADDED'))[1],'explanation_origin':'AI-written one-sentence explanation; supplied key retained','review_status':'ai_generated'})
assert len(source)==len(questions)+len(skipped)==100
write_jsonl(OUT/'reviews/anatomy-001-audit.jsonl',audit);write_jsonl(OUT/'reviews/anatomy-001-skipped.jsonl',skipped);write_jsonl(OUT/'anatomy-001.jsonl',questions)
refs=[
'https://openstax.org/books/anatomy-and-physiology-2e/pages/1-5-homeostasis',
'https://openstax.org/books/anatomy-and-physiology-2e/pages/4-1-types-of-tissues',
'https://openstax.org/books/anatomy-and-physiology-2e/pages/23-2-digestive-system-processes-and-regulation',
'https://openstax.org/books/anatomy-and-physiology-2e/pages/21-1-anatomy-of-the-lymphatic-and-immune-systems',
'https://openstax.org/books/anatomy-and-physiology-2e/pages/21-3-the-adaptive-immune-response-t-lymphocytes-and-their-functional-types',
'https://openstax.org/books/anatomy-and-physiology-2e/pages/21-4-the-adaptive-immune-response-b-lymphocytes-and-antibodies',
'https://openstax.org/books/anatomy-and-physiology-2e/pages/12-1-basic-structure-and-function-of-the-nervous-system',
'https://openstax.org/books/anatomy-and-physiology-2e/pages/12-2-nervous-tissue',
'https://openstax.org/books/anatomy-and-physiology-2e/pages/13-2-the-central-nervous-system',
'https://openstax.org/books/anatomy-and-physiology-2e/pages/14-1-sensory-perception',
'https://www.nidcd.nih.gov/health/how-do-we-hear',
'https://www.nei.nih.gov/learn-about-eye-health/healthy-vision/how-eyes-work']
(OUT/'reviews/anatomy-001-references.json').write_text(json.dumps({'review_date':'2026-10-21','references':refs,'reviewer':'AI assistant; no claim of clinician sign-off'},indent=2))
export=ROOT/'outputs/phase-2b/anatomy';export.mkdir(parents=True,exist_ok=True)
(export/'anatomy-001.json').write_text(json.dumps(questions,ensure_ascii=False,separators=(',',':')))
counts={'batch':'anatomy-001','items_received':100,'questions_produced':len(questions),'count_per_source_type':{'mcq':len(questions),'short':0,'calc':0,'essay':0,'unanswered':0},'count_flagged_uncertain':0,'items_with_targeted_stem_repairs':len(patches),'items_skipped':len(skipped),'review_status_counts':dict(collections.Counter(q['review_status'] for q in questions)),'cbts_created':0,'allocation_pending':True}
(export/'anatomy-001-counts.json').write_text(json.dumps(counts,indent=2));print(json.dumps(counts,indent=2))
