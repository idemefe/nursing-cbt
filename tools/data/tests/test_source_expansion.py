"""Distinct source objectives keep stable identities and verifiable source lineage."""
import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from apply_review_batch import expand_source_objectives

class SourceObjectiveExpansion(unittest.TestCase):
 def setUp(self):
  self.source={'id':'TEST-00001','text':'Specimen identification. Specimen timing.','options':[],'provided_answer':None,'raw_block':'','course':'foundations','source_type':'short'}
  self.models=[{'objective_id':slug,'source_evidence':evidence,'text':text,'options':dict(zip('ABCD',options)),'correct_answer':'A','explanation':explanation} for slug,evidence,text,options,explanation in [
   ('identification','Specimen identification','What must specimen identification establish?',['The correct patient','The room colour','The day of the week alone','The collector’s preference'],'Specimen identification establishes the correct patient.'),
   ('timing','Specimen timing','Why record a specimen collection time?',['To support interpretation','To replace patient identification','To establish room temperature alone','To avoid recording the date'],'Collection timing can affect interpretation.')]]
  self.review={'complete_source_inspected':True,'supplied_answer_review':'no_conflict_found','objectives_covered':['identification','timing']}
 def test_distinct_questions_preserve_parent_and_stable_ids_when_reordered(self):
  questions,audit=expand_source_objectives(self.source,self.models,self.review)
  reordered,_=expand_source_objectives(self.source,list(reversed(self.models)),self.review)
  self.assertEqual(len(questions),2)
  self.assertEqual({q['id'] for q in questions},{q['id'] for q in reordered})
  self.assertEqual({a['source_id'] for a in audit},{'TEST-00001'})
  self.assertEqual(len({a['source_objective_id'] for a in audit}),2)
  self.assertTrue(all(q['review_status']=='uncertain' and q['cbt_id'] is None for q in questions))
 def test_rejects_duplicate_objectives_or_untraced_evidence(self):
  with self.assertRaises(AssertionError):expand_source_objectives(self.source,[self.models[0],self.models[0]],self.review)
  self.models[0]['source_evidence']='An objective absent from the original source'
  with self.assertRaises(AssertionError):expand_source_objectives(self.source,self.models,self.review)
 def test_requires_complete_source_and_answer_conflict_review(self):
  self.review['supplied_answer_review']='conflicting_supplied_answers'
  with self.assertRaises(AssertionError):expand_source_objectives(self.source,self.models,self.review)

if __name__=='__main__':unittest.main()
