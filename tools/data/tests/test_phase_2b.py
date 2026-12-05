"""Content integrity checks; these do not substitute for clinical review."""
import unittest,sys,hashlib,json,re
from decimal import Decimal
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from common import DATA,read_jsonl,load_json
from parse_keyed_mcqs import answer_index,answer_norm,source_explanation,uid
from apply_review_batch import validate
from export_phase_2b_progress import reconcile

class Phase2bIntegrity(unittest.TestCase):
 def test_immutable_source_ledger(self):
  self.assertEqual(hashlib.sha256((DATA/'retained_items.jsonl').read_bytes()).hexdigest(),'4ced673f542fe7f29014fbc96d6f74afa75a2186db8f40d52425590b40b1df38')
 def test_answer_matching_preserves_clinically_significant_distinctions(self):
  self.assertIsNone(answer_index('A. From CNS',['To CNS','From CNS','Within CNS','To brain only']))
  self.assertEqual(answer_index('From CNS',['To CNS','From CNS','Within CNS','To brain only']),1)
  self.assertIsNone(answer_index('A. β1 receptor',['α1 receptor','β1 receptor','β2 receptor','α2 receptor']))
  self.assertEqual(answer_index('β1 receptor',['α1 receptor','β1 receptor','β2 receptor','α2 receptor']),1)
  self.assertNotEqual(answer_norm('Na+'),answer_norm('Na−'))
  self.assertIsNone(answer_index('E',['One','Two','Three','Four']))
  self.assertIsNone(answer_index(None,['One','Two','Three','Four']))
  self.assertIsNone(answer_index('Shared',['Shared','Shared','Other','Last']))
 def test_never_invent_or_truncate_supplied_explanation(self):
  x={'meta':{},'raw_block':'Answer: B'};self.assertIsNone(source_explanation(x))
  x['meta']['rationale']=' '.join(['Long']*26)+'. Later short sentence.';self.assertIsNone(source_explanation(x))
  x['meta']['rationale']='A complete supplied sentence. Another sentence.';self.assertEqual(source_explanation(x),'A complete supplied sentence.')
 def test_parser_partition_and_keys(self):
  p=DATA/'phase_2b';counts=load_json(p/'parser_counts.json');drafts=read_jsonl(p/'parsed_keyed_drafts.jsonl');queue=read_jsonl(p/'conversion_queue.jsonl');prov=read_jsonl(p/'parsed_provenance.jsonl')
  self.assertEqual(len(drafts)+len(queue),14657);self.assertEqual(len(drafts),counts['keyed_mcq_drafts_parsed_without_rewriting'])
  self.assertEqual(len({q['id'] for q in drafts}),len(drafts));self.assertEqual(len(prov),len(drafts))
  self.assertTrue(all(q['cbt_id'] is None and q['review_status']=='uncertain' for q in drafts))
  keys=read_jsonl(p/'recovered_keys.jsonl');anatomy=[k for k in keys if k['id'].startswith('F02-')]
  self.assertEqual(len(anatomy),269);self.assertNotIn('F02-00244',{x['id'] for x in anatomy})
 def test_recovered_rationales_preserve_source_text_and_key_alignment(self):
  from parse_keyed_mcqs import answer_index,source_explanation
  rows=read_jsonl(DATA/'phase_2b/recovered_supplied_rationales.jsonl')
  originals={x['id']:x for x in read_jsonl(DATA/'retained_items.jsonl')}
  self.assertGreater(len(rows),900);self.assertEqual(len({r['source_id'] for r in rows}),len(rows))
  from common import INTAKE
  raw=(INTAKE/'F17/text.txt').read_text()
  raw=re.sub(r'(\w)-\s*\n\s*(\w)',r'\1\2',raw)
  raw=re.sub(r'(?m)^\s*(?:Practice Exam \d+ and Rationales\s+\d+|\d+\s+Chapter \d+)\s*$','',raw)
  from common import compact
  raw=compact(raw)
  for row in rows:
   x=originals[row['source_id']]
   self.assertEqual(x['meta']['answer_key_exam'],row['exam'])
   self.assertEqual(int(x['location']['source_label']),row['question_number'])
   self.assertEqual('ABCD'[answer_index(x['provided_answer'],x['options'])],row['answer'])
   self.assertIn(row['rationale'],raw)
   self.assertLessEqual(len(row['rationale'].split()),25)
   self.assertEqual(source_explanation(x),row['rationale'])

 def test_historic_conversion_provenance_stays_fixed(self):
  r=load_json(DATA.parents[2]/'outputs/phase-2b/parser/pending-parser-counts.json')
  self.assertEqual(r['historical_625_drafts'],{'total':625,'script_only':135,'model_authored_or_modified':490})

 def test_batch_reconciliation(self):
  r=reconcile();self.assertEqual(r['source_items_processed']+r['source_items_pending'],14657)
  self.assertEqual(r['source_items_processed'],r['source_items_converted']+r['source_items_skipped'])
  self.assertEqual(r['questions_produced_before_final_deduplication'],r['source_items_converted']+r['additional_questions_from_distinct_source_objectives'])
  self.assertEqual(r['cbts_created'],0);self.assertFalse(r['publishable_count_finalised'])
  done={x['source_id'] for pattern in ['*-audit.jsonl','*-skipped.jsonl'] for f in (DATA/'phase_2b/reviews').glob(pattern) for x in read_jsonl(f)}
  overrides={x['id']:x['course'] for x in read_jsonl(DATA/'phase_2b/course_overrides.jsonl')}
  self.assertFalse([x['id'] for x in read_jsonl(DATA/'retained_items.jsonl') if x['id'] not in done and overrides.get(x['id'],x['course'])=='anatomy-physiology' and x['id'] not in overrides])
 def test_limited_edits_have_explicit_audit_and_unpatched_items_preserved(self):
  p=DATA/'phase_2b'
  from apply_review_batch import british
  from parse_keyed_mcqs import strip_source_chrome,conversion_source
  for f in (p/'reviews').glob('*-config.json'):
   config=load_json(f);name=f.name.removesuffix('-config.json')
   if 'input_file' not in config:continue
   source={x['id']:conversion_source(x) for x in load_json(p/config['input_file'])};audit=read_jsonl(p/'reviews'/f'{name}-audit.jsonl');qs={q['id']:q for q in read_jsonl(p/f'{name}.jsonl')}
   for a in audit:
    sid=a['source_id'];q=qs[a['id']];validate(q)
    if a.get('source_objective_id'):
     self.assertEqual(q['id'],uid(sid+'::objective::'+a['source_objective_id']))
     self.assertIn(sid,config['expanded_items'])
     continue
    self.assertEqual(q['id'],uid(sid))
    if sid not in config.get('converted_items',{}):
     x=source[sid];patch=config.get('patches',{}).get(sid,{})
     if 'text' not in patch:self.assertEqual(q['text'],british(strip_source_chrome(x['text'])))
     if 'options' not in patch:self.assertEqual(list(q['options'].values()),[british(strip_source_chrome(v)) for v in x['options']])
     if 'correct_answer' not in patch and x['provided_answer'] is not None:
      self.assertTrue(a['source_key_preserved'],sid)
 def test_calculations_independently_recomputed(self):
  qs={q['id']:q for q in read_jsonl(DATA/'phase_2b/reviewed_questions.jsonl')}
  co=qs[uid('G01-00179')];self.assertEqual(Decimal(80)*Decimal(70)/1000,Decimal('5.6'));self.assertEqual(Decimal(8)*7/10,Decimal('5.6'));self.assertIn('5.6',co['options'][co['correct_answer']])
  drug=qs[uid('G02-00004')];self.assertEqual(Decimal(400)*(Decimal('0.5')**3),Decimal(400)/2/2/2);self.assertEqual(drug['source_type'],'calc');self.assertEqual(drug['options'][drug['correct_answer']],'50 mg')
 def test_conflicting_legacy_answers_are_withdrawn(self):
  p=DATA/'phase_2b';rows=read_jsonl(p/'legacy_conflicting_answer_retractions.jsonl')
  expected={'F02-00220','G02-00098','F09-00185','F09-00190','F17-00788','F17-00939'}
  self.assertEqual({r['source_id'] for r in rows},expected)
  for r in rows:
   batch=r['batch'];skips={x['source_id']:x for x in read_jsonl(p/'reviews'/f'{batch}-skipped.jsonl')}
   self.assertIn(r['source_id'],skips)
   self.assertNotIn(uid(r['source_id']),{q['id'] for q in read_jsonl(p/f'{batch}.jsonl')})

 def test_new_calculation_answers_match_independent_source_arithmetic(self):
  from fractions import Fraction
  qs={q['id']:q for q in read_jsonl(DATA/'phase_2b/reviewed_questions.jsonl')}
  expected={
   'F22-00324':(Decimal(99)/(Decimal('1.75')**2)).quantize(Decimal('1')),
   'G08-00126':(Decimal(72)/(Decimal('1.8')**2)).quantize(Decimal('.1')),
   'F22-02117':(Decimal(104)-32)*5/9,
   'G06-00014':(Decimal(1000)*15/(8*60)).quantize(Decimal('1')),
   'G02-00290':Decimal(250)/125*5,'G02-00293':Decimal(500)/4,'G02-00295':Decimal(1)*1000,
   'F17-00030':Decimal('0.4')/Decimal('0.8'),'F17-00454':Decimal(round(Fraction(100*20,60))),
   'F17-01085':Decimal(75)/50+Decimal('0.4')/Decimal('0.4'),
   'F17-01164':Decimal(200)/250,'F19-00047':Decimal(15)*5/30,'F19-00048':Decimal(20)*10,
   'F19-00050':Decimal(1000)/10,'F19-00051':Decimal(round(Fraction(1000*20,8*60))),
   'F19-00052':Decimal(40)+10,'F19-00053':Decimal(100)*5,'F19-00054':Decimal('1.5')*1000/3,
   'F19-00055':Decimal(500)/1000,
   'F22-04655':Decimal(20),'F22-04658':Decimal(350)/100,'F22-04663':Decimal(6)*5,
   'F22-04678':Decimal(180)*60/(5*60),'F22-04687':Decimal('12.5')/Decimal('6.25'),
   'F22-04692':Decimal(15)*2/6,'F22-04700':Decimal('4.5')*56,
   'F22-04707':Decimal(300)/6,'F22-04723':Decimal(round(Fraction(2500,24))),
   'F22-04790':Decimal(25)/Decimal('2.5'),'F22-04845':(Decimal('64.8')/Decimal('2.2')*2*4/500).quantize(Decimal('0.01')),
   'F22-04856':Decimal(60)*60/60,
   'F22-04892':(Decimal(3800)/1000*Decimal('.6')).quantize(Decimal('.1')),
   'F22-04900':(Decimal(13)*Decimal('2.5')/3).quantize(Decimal('.1')),
   'F22-04956':(Decimal('13.5')*Decimal('.8')*2/10).quantize(Decimal('.1')),
   'F22-04963':Decimal(round(Fraction(1000*15,6*60))),
   'F22-04977':(Decimal(4500)*Decimal('.3')/5000).quantize(Decimal('.1')),
   'F22-04985':(Decimal(600)/350).quantize(Decimal('.1')),'F22-04996':Decimal(500)/250,
   'F22-05004':Decimal(75)*7,'F22-05013':Decimal('.5')*1000/250,'F22-05027':Decimal(27)*1000,
   'F24-00006':(Decimal(80)*2/125).quantize(Decimal('.1')),'F24-00007':Decimal(10)*250/20,
   'F24-00010':Decimal(5)*3/Decimal('2.5'),'F24-00012':Decimal(100)*15/30,
   'F24-00013':(Decimal(108)/Decimal('2.2')*70/1000).quantize(Decimal('.1')),
   'F24-00014':(Decimal(51)/Decimal('2.2')*Decimal('.2')).quantize(Decimal('.1')),
   'F24-00017':(Decimal(150)/Decimal('2.2')*2*1000/150/4).quantize(Decimal('1')),
   'F24-00020':Decimal(5400)/1000*8*100/25,
   'F24-00021':Decimal('16.5')/Decimal('2.2')*25/2*5/125,
   'F24-00023':(Decimal(78)/Decimal('2.2')*Decimal('7.5')/2*5/125).quantize(Decimal('.1')),
   'F24-00025':Decimal(44)/Decimal('2.2')/10,
   'F01-00183':Decimal(10)/50*100,'F01-00194':Decimal(50)/500*100,'F01-00198':Decimal(5)/200*100,'F01-00208':Decimal(5)/100*100,'F01-00217':Decimal(10)/200*100,
   'G11-00194':Decimal(6)/3000*1000,'G11-00196':Decimal(45)/50*100,
   'F22-04065':Decimal(6)*6*2,'F22-04173':(Decimal(21)+1)/2,'F22-04194':Decimal(0),'F22-04197':Decimal(24)/6,'F22-04206':Decimal(405)/10,'F22-04215':(Decimal(6)+8)/2,
   'F22-02514':Decimal(9)/2+9+Decimal(9)/2+18+18+Decimal(18)/2,
   'F22-02466':Decimal(9)+Decimal(18)/2+18,
   'F22-04256':Decimal(74)*Decimal(68)/1000,
   'F22-04398':(Decimal(60)/Decimal(74)).quantize(Decimal('.1')),
   'F22-04503':Decimal(44)/Decimal('2.2')*6/3,
   'F24-00004':Decimal(180)+5*15+240+360+1000+250-150-1300,
   'F24-00005':Decimal(5)*100/50,
   'F24-00009':Decimal(10)*70*60/1000*500/250,
   'F24-00011':(Decimal(198)/Decimal('2.2')*18*500/25000).quantize(Decimal('1')),
   'F24-00016':Decimal(2300)-175*8,
   'F24-00019':Decimal(240)+120+180+150+100+1500-1400,
   'G07-00007':sum(Decimal(v) for v in [2,1,1,1,1]),
   'F24-00022':Decimal(66)/Decimal('2.2')*5/20,
   'F22-03192':(Decimal(7)*2*Decimal('.45359237')).quantize(Decimal('.1')),
   'F17-00856':Decimal('73.5')-Decimal(62),
   'F09-00167':(Decimal(8)*3*Decimal('.45359237')).quantize(Decimal('.01')),
   'F22-01758':Decimal('1e-14')/(Decimal(2)*Decimal('.050')),'F22-01770':-Decimal('1e-8').log10(),'F22-01779':(Decimal(4)*Decimal('.45359237')*15).quantize(Decimal('1')),'F22-01787':(Decimal(14)+(Decimal(2)*Decimal('.0124')/Decimal('74.09268')/Decimal('.500')).log10()).quantize(Decimal('.01')),
   'F20-00075':Decimal(12)*Decimal('1.5')/15,'F17-01275':Decimal(100*((16*60+250//2)//60)+(16*60+250//2)%60),'F17-01321':Decimal(75)*8+250+50*2,'F17-01338':Decimal(10)/4,'F16-00013':Decimal(300)*5/200,'F13-00131':((Decimal(102)-32)*5/9).quantize(Decimal('.1')),'F13-00153':Decimal(100)*15/60,'F13-00074':Decimal((3-1)*(4-1)),'F13-00182':Decimal(6),'F13-00183':(Decimal(4)+5)/2,'F22-04015':Decimal(300)/20,'F22-04023':sum(Decimal(v)-6 for v in [6,8,10,2,4]),
   'F23-00761':Decimal(8)*30,'F23-00766':Decimal(240)/2+240+6*30+50*8,
   'F24-00024':Decimal(8)*60/(Decimal(4)*1000/250),
   'F24-00035':Decimal(4)*(Decimal(198)/Decimal('2.2'))*(18+18+9),
   'F24-00036':Decimal(4)*85*40/2/1000,
   'F22-04906':(Decimal(4)*(Decimal(150)/Decimal('2.2'))*50/2/1000).quantize(Decimal('.1'))}
  for sid,value in expected.items():
   q=qs[uid(sid)];self.assertEqual(q['source_type'],'calc',sid)
   number=re.search(r'\d+(?:\.\d+)?(?:e[+-]?\d+)?',q['options'][q['correct_answer']]);self.assertIsNotNone(number,sid)
   self.assertEqual(Decimal(q['options'][q['correct_answer']].replace(':','') if sid=='F17-01275' else number[0]),value,sid)
  self.assertEqual(sum(q['source_type']=='calc' for q in qs.values()),len(expected)+10)
  for sid,value in [('F22-00869',51),('F22-00952',25)]:
   q=qs[uid(sid)];self.assertEqual(q['options'][q['correct_answer']],format(value,'b'));self.assertEqual(int(q['options'][q['correct_answer']],2),value)
  pair=qs[uid('F22-00884')];self.assertEqual(pair['options'][pair['correct_answer']],f'{int("1011",2)} and {int("1111",2)}')
  base=qs[uid('F22-00912')];self.assertEqual(base['options'][base['correct_answer']],'1111 in base 2');self.assertEqual(min([int('1111',b) for b in [2,8,10,16]]),15)
  equality=qs[uid('F22-00984')];self.assertEqual(equality['options'][equality['correct_answer']],'17 in base 10 = 10001 in base 2');self.assertEqual(int('10001',2),17)
  complement=qs[uid('F22-04131')];self.assertEqual(complement['options'][complement['correct_answer']],'1/3');self.assertEqual(1-Fraction(2,3),Fraction(1,3))
  duration=qs[uid('F22-04752')];self.assertEqual(duration['options'][duration['correct_answer']],'13 hours 20 minutes');self.assertEqual(Fraction(2000,150),13+Fraction(20,60))
 def test_new_basal_infusion_delivery_check(self):
  qs={q['id']:q for q in read_jsonl(DATA/'phase_2b/reviewed_questions.jsonl')}
  q=qs[uid('F12-00077')]
  self.assertEqual(Decimal(10)*4,Decimal(40))
  self.assertEqual((Decimal(100)-80)/4,Decimal(5))
  self.assertEqual(q['correct_answer'],'C')
  self.assertIn('80 mL',q['options']['C'])
  self.assertEqual(q['source_type'],'calc')
 def test_recent_source_errors_and_recovered_material_are_traceable(self):
  p=DATA/'phase_2b/reviews'
  a={x['source_id']:x for x in read_jsonl(p/'pharmacology-005-audit.jsonl')}
  self.assertIsNone(a['F19-00036']['source_key']);self.assertIn('EXTRACTION_ARTEFACT',a['F19-00036']['repair_reason'])
  a={x['source_id']:x for x in read_jsonl(p/'pharmacology-004-audit.jsonl')}
  self.assertNotIn('F17-00939',a);self.assertNotIn('F17-00788',a)
  c=load_json(p/'pharmacology-005-config.json');self.assertEqual(c['source_visual_review']['F17-01297']['pdf_page'],448)
  self.assertIn('F17-01277',c['exclusions'])


 def test_native_source_extraction_repairs_preserve_explicit_keys(self):
  p=DATA/'phase_2b';source={x['id']:x for x in read_jsonl(DATA/'retained_items.jsonl')}
  repaired={x['id']:x for x in load_json(p/'nutrition-review-006-input.json')}
  rows=read_jsonl(p/'source_extraction_repairs.jsonl')
  self.assertEqual({r['source_id'] for r in rows},{'F15-00146','F15-00159','F15-00163'})
  for r in rows:
   sid=r['source_id'];raw=source[sid]['raw_block']
   self.assertEqual(source[sid]['provided_answer'],'A')
   self.assertRegex(raw,r'Answer:\s*B\s*$')
   self.assertEqual(repaired[sid]['provided_answer'],'B')
   self.assertEqual(repaired[sid]['options'],r['recovered_options'])
   self.assertEqual(len(repaired[sid]['options']),4)
   for option in r['recovered_options']:self.assertIn(option,raw)

 def test_reference_checks_are_bound_to_current_question_fields(self):
  p=DATA/'phase_2b';qs={q['id']:q for q in read_jsonl(p/'reviewed_questions.jsonl')}
  rows=read_jsonl(p/'reference_validation_ledger.jsonl');self.assertEqual(len({r['question_id'] for r in rows}),len(rows))
  for r in rows:
   q=qs[r['question_id']];payload={k:v for k,v in q.items() if k not in ['review_status','cbt_id']}
   digest=hashlib.sha256(json.dumps(payload,sort_keys=True,ensure_ascii=False).encode()).hexdigest()
   self.assertEqual(digest,r['validated_fields_sha256'],r['source_id'])
   self.assertTrue(r['references']);self.assertEqual(q['review_status'],r['resulting_review_status'])

class SourceRecoveryRegression(unittest.TestCase):
 def test_answer_label_does_not_match_inside_words(self):
  from common import ANSWER,dissect
  for text in ['Rational drug use means a suitable medicine','Cells of Langerhans B cells','Cleanse the site before use']:
   self.assertIsNone(ANSWER.search(text))
  self.assertEqual(dissect('Choose one.\nA. First\nB. Second\nC. Third\nD. Fourth\nCorrect Answer: B')[2],'B')
 def test_original_phc_tables_are_completely_aligned(self):
  from parse_keyed_mcqs import conversion_source
  rows=read_jsonl(DATA/'phase_2b/recovered_phc_source_fields.jsonl')
  self.assertEqual(len(rows),257)
  self.assertEqual([sum(r['group']==i for r in rows) for i in range(1,5)],[63,66,65,63])
  self.assertTrue(all(len(r['fields']['options'])==4 for r in rows))
  originals={x['id']:x for x in read_jsonl(DATA/'retained_items.jsonl')}
  for sid in ['F03-00230','F03-00251']:
   self.assertEqual(conversion_source(originals[sid])['provided_answer'],'B')
  self.assertIsNone(conversion_source(originals['F19-00036'])['provided_answer'])
  self.assertEqual(len(conversion_source(originals['F19-00241'])['options']),4)

if __name__=='__main__':unittest.main()
