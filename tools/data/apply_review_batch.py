"""One-off: apply explicit reviewed annotations, validate and export a batch.
Does not generate questions or infer new clinical answers. Draft allocation is null.
"""
from common import *
from parse_keyed_mcqs import uid,strip_source_chrome,answer_index,answer_norm,conversion_source
import argparse,uuid
FIELDS={'id','text','options','correct_answer','explanation','course','source_type','review_status','cbt_id'}
STYLE={'neuron':'neurone','neurons':'neurones','catalyzes':'catalyses','neutralization':'neutralisation','normalize':'normalise','vasodilation':'vasodilatation','bioavailability':'bioavailability','hypokalemia':'hypokalaemia','Hyperkalemia':'Hyperkalaemia','hyperkalemia':'hyperkalaemia','Hypokalemia':'Hypokalaemia','Hypocalcemia':'Hypocalcaemia','Hypernatremia':'Hypernatraemia','hypoglycemia':'hypoglycaemia','hyperglycemia':'hyperglycaemia','characterized':'characterised','Disulfiram':'Disulfiram','diarrhea':'diarrhoea','Anesthetic':'Anaesthetic','anesthetic':'anaesthetic','Anesthesia':'Anaesthesia','anesthesia':'anaesthesia','fecal':'faecal','ischemic':'ischaemic','normalized':'normalised','discoloration':'discolouration','Gynecomastia':'Gynaecomastia','gynecomastia':'gynaecomastia','sulfate':'sulphate','catalyze':'catalyse','ionized':'ionised','remodeling':'remodelling','organization':'organisation','specialized':'specialised','Anemia':'Anaemia','anemia':'anaemia','Esophagus':'Oesophagus','esophagus':'oesophagus','Cecum':'Caecum','defense':'defence','recognize':'recognise','Color':'Colour','color':'colour','colored':'coloured','center':'centre','Fiber':'Fibre','fiber':'fibre','Fibers':'Fibres','fibers':'fibres','Neuron':'Neurone','Neurons':'Neurones','Hemoglobin':'Haemoglobin','hemoglobin':'haemoglobin','Hemophilia':'Haemophilia','Leukocytes':'Leucocytes','Leukemia':'Leukaemia','Apnea':'Apnoea','Tachypnea':'Tachypnoea','Dyspnea':'Dyspnoea','depolarization':'depolarisation','depolarize':'depolarise','Depolarization':'Depolarisation','specialize':'specialise','specialized':'specialised','specialization':'specialisation','Luteinizing':'Luteinising','Estrogen':'Oestrogen','estrogen':'oestrogen','synthesizes':'synthesises','synthesize':'synthesise','unmineralized':'unmineralised','hematopoiesis':'haematopoiesis','hemoglobin':'haemoglobin','labor':'labour','fertilization':'fertilisation','catalyzes':'catalyses','center':'centre','centers':'centres','fibers':'fibres','stabilize':'stabilise','minimize':'minimise','maximize':'maximise','maximizes':'maximises'}
def british(t):
 for a,b in STYLE.items():t=re.sub(r'\b'+re.escape(a)+r'\b',b,t)
 return t

def validate(q,allocated=False):
 assert set(q)==FIELDS and str(uuid.UUID(q['id']))==q['id']
 assert set(q['options'])==set('ABCD') and all(isinstance(v,str) and v.strip() for v in q['options'].values())
 assert len({answer_norm(v) for v in q['options'].values()})==4
 assert not any(re.search(r'\b(?:all|none) of (?:the )?(?:above|these)',v,re.I) for v in q['options'].values())
 assert q['correct_answer'] in q['options'] and q['text'].strip()
 assert 0<len(q['explanation'].split())<=25 and q['explanation'].endswith(('.', '!', '?'))
 assert not re.search(r'(?<=[.!?])\s+[A-Z]',q['explanation'])
 assert q['course'] in COURSES and q['source_type'] in ['mcq','short','calc','essay','unanswered'] and q['review_status'] in ['verified','ai_generated','uncertain']
 assert q['cbt_id'] is None if not allocated else 1<=q['cbt_id']<=50

def expand_source_objectives(source, models, review, references=None):
 assert review.get('complete_source_inspected') is True
 assert review.get('supplied_answer_review')=='no_conflict_found'
 objective_ids=[m['objective_id'] for m in models]
 assert objective_ids and len(set(objective_ids))==len(objective_ids)
 assert set(review['objectives_covered'])==set(objective_ids)
 evidence=answer_norm(' '.join([source['text'],*source['options'],str(source.get('provided_answer') or ''),source.get('raw_block','')]))
 questions=[];audits=[]
 for model in models:
  objective=model['objective_id']
  assert re.fullmatch(r'[a-z][a-z0-9_]*',objective)
  claim=answer_norm(model['source_evidence'])
  assert claim and claim in evidence
  q={'id':uid(source['id']+'::objective::'+objective),'text':british(model['text']),'options':{a:british(v) for a,v in model['options'].items()},'correct_answer':model['correct_answer'],'explanation':british(model['explanation']),'course':model.get('course',source['course']),'source_type':model.get('source_type',source['source_type']),'review_status':model.get('review_status','uncertain'),'cbt_id':None}
  validate(q);questions.append(q)
  audits.append({'id':q['id'],'source_id':source['id'],'source_objective_id':objective,'source_evidence':model['source_evidence'],'source_expected_answer':source.get('provided_answer'),'conversion_origin':'Reviewed expansion of distinct source objectives; model-authored question or explanation','source_type':q['source_type'],'references':model.get('references',references or []),'reviewer':'AI assistant; no claim of clinician sign-off'})
 return questions,audits

def apply(name):
 out=DATA/'phase_2b';config=load_json(out/'reviews'/f'{name}-config.json');source=[conversion_source(x) for x in load_json(out/config['input_file'])];keys={x['id']:x['answer'] for x in read_jsonl(out/'recovered_keys.jsonl')};explanations=dict(l.split('\t',1) for l in (out/'reviews'/f'{name}-explanations.tsv').read_text().splitlines());patches=config.get('patches',{});exclusions=config.get('exclusions',{});qs=[];audit=[];skipped=[]
 for x in source:
  id=x['id']
  if id in exclusions:skipped.append({'source_id':id,**exclusions[id]});continue
  if id in config.get('expanded_items',{}):
   assert id not in config.get('converted_items',{}) and id not in patches
   child_questions,child_audit=expand_source_objectives(x,config['expanded_items'][id],config['expansion_source_review'][id],config.get('references',[]))
   qs.extend(child_questions);audit.extend(child_audit);continue
  if id in config.get('converted_items',{}):
   model=config['converted_items'][id];q={'id':uid(id),'text':british(model['text']),'options':{a:british(v) for a,v in model['options'].items()},'correct_answer':model['correct_answer'],'explanation':british(explanations[id]),'course':model.get('course',x['course']),'source_type':model.get('source_type',x['source_type']),'review_status':model.get('review_status','ai_generated'),'cbt_id':None};validate(q);qs.append(q)
   audit.append({'id':q['id'],'source_id':id,'source_expected_answer':x['provided_answer'],'source_field_recovery':x.get('meta',{}).get('source_field_recovery'),'conversion_origin':'Explicit model conversion of source prompt; options and explanation generated','source_type':q['source_type'],'references':config.get('references',[]),'calculation_check':config.get('calculation_checks',{}).get(id),'reviewer':'AI assistant; no claim of clinician sign-off'})
   continue
  patch=patches.get(id,{});supplied=x['provided_answer'] or keys.get(id);idx=answer_index(supplied,x['options']);assert idx is not None or 'correct_answer' in patch, id
  original_letter='ABCD'[idx] if idx is not None else (str(supplied)[0] if supplied and str(supplied)[0] in 'ABCDE' else None)
  chosen_key=patch.get('correct_answer',original_letter)
  text=british(strip_source_chrome(patch.get('text',x['text'])));opts={a:british(strip_source_chrome(v)) for a,v in zip('ABCD',patch.get('options',x['options']))}
  assert len(opts)==4,id
  q={'id':uid(id),'text':text,'options':opts,'correct_answer':chosen_key,'explanation':british(explanations[id]),'course':patch.get('course',x['course']),'source_type':patch.get('source_type',('unanswered' if supplied is None and x['source_type']=='mcq' else x['source_type'])),'review_status':patch.get('review_status','ai_generated'),'cbt_id':None};validate(q);qs.append(q)
  audit.append({'id':q['id'],'source_id':id,'source_key_preserved':q['correct_answer']==original_letter,'source_key':original_letter,'supplied_key_raw':supplied,'source_field_recovery':x.get('meta',{}).get('source_field_recovery'),'correct_option_content_changed':(idx is not None and british(strip_source_chrome(x['options'][idx]))!=opts[chosen_key]),'stem_changed':text!=strip_source_chrome(x['text']),'options_changed':list(opts.values())!=[strip_source_chrome(v) for v in x['options']],'calculation_check':config.get('calculation_checks',{}).get(id),'repair_reason':patch.get('reason','EXPLANATION_AND_BRITISH_ENGLISH_STYLE'),'explanation_origin':('Supplied rationale selected by script, with spelling adjustments' if id in config.get('provided_explanation_reused',[]) else 'AI-written'),'references':config.get('references',[]),'reviewer':'AI assistant; no claim of clinician sign-off'})
 assert len(source)==len({a['source_id'] for a in audit})+len(skipped)
 assert len({q['id'] for q in qs})==len(qs)
 write_jsonl(out/'reviews'/f'{name}-audit.jsonl',audit);write_jsonl(out/'reviews'/f'{name}-skipped.jsonl',skipped);write_jsonl(out/f'{name}.jsonl',qs)
 export=ROOT/'outputs/phase-2b'/config['course_directory'];export.mkdir(parents=True,exist_ok=True);(export/f'{name}.json').write_text(json.dumps(qs,ensure_ascii=False,separators=(',',':')))
 counts={'batch':name,'items_received':len(source),'questions_produced':len(qs),'count_per_source_type':{k:sum(q['source_type']==k for q in qs) for k in ['mcq','short','calc','essay','unanswered']},'count_flagged_uncertain':sum(q['review_status']=='uncertain' for q in qs),'items_with_targeted_repairs':len(patches),'items_with_targeted_stem_repairs':sum('text' in x for x in patches.values()),'items_skipped':len(skipped),'cbts_created':0,'allocation_pending':True}
 (export/f'{name}-counts.json').write_text(json.dumps(counts,indent=2));print(json.dumps(counts,indent=2))
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('batch');args=ap.parse_args();apply(args.batch)
