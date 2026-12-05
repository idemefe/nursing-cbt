"""One-off data checks, not app tests or conversion."""
import sys,csv,unittest,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from common import *
class Phase2aTests(unittest.TestCase):
 def test_clinical_qualifiers_survive(self):
  for a,b in [('give 5 mg','give 50 mg'),('give 5 mg','give 5 mcg'),('is indicated','is NOT indicated'),('increased potassium','decreased potassium'),('before meals','after meals'),('first action','last action')]:
   self.assertNotEqual(norm(a),norm(b));self.assertNotEqual(protected(a),protected(b))
  self.assertNotEqual(norm('pain and fever'),norm('pain or fever'))
 def test_spelling_and_order(self):
  self.assertEqual(norm('Assess oedema'),norm('assess edema'))
  self.assertEqual(sorted(map(norm,['Aspirin','Heparin'])),sorted(map(norm,['Heparin','Aspirin'])))
 def test_partition_and_counts(self):
  xs=read_jsonl(DATA/'source_items.jsonl');retained=read_jsonl(DATA/'retained_items.jsonl');removed=list(csv.DictReader((DATA/'removed_items.csv').read_text().splitlines()));s=load_json(DATA/'reports/phase_2a_counts.json')
  ids={x['id'] for x in xs};kept={x['id'] for x in retained};gone={x['id'] for x in removed}
  self.assertEqual(len(ids),len(xs));self.assertEqual(len(kept),len(retained));self.assertEqual(len(gone),len(removed));self.assertFalse(kept&gone);self.assertEqual(ids,kept|gone)
  self.assertEqual(list(removed[0]),['id','reason_code'])
  self.assertEqual(s['items_received'],s['remaining']+s['exact_duplicates_removed']+s['near_duplicates_removed']+s['low_value_removed'])
  for field in ['received','remaining','exact_duplicates_removed','near_duplicates_removed','low_value_removed']:
   self.assertEqual(sum(x[field] for x in s['per_course']),s['items_received' if field=='received' else field])
  for c in s['per_course']:self.assertEqual(c['received'],sum(c[k] for k in ['remaining','exact_duplicates_removed','near_duplicates_removed','low_value_removed']))
  self.assertEqual(s['source_ledger_sha256'],sha((DATA/'source_items.jsonl').read_text()))
  self.assertEqual(s['unreviewed_pairs'],0)
 def test_representatives_and_provenance(self):
  kept={x['id'] for x in read_jsonl(DATA/'retained_items.jsonl')}
  for x in read_jsonl(DATA/'duplicate_representatives.jsonl'):
   self.assertTrue(x['kept_id'] is None or x['kept_id'] in kept)
  origins=read_jsonl(DATA/'retained_provenance.jsonl');self.assertEqual({x['id'] for x in origins},kept)
  for x in origins:self.assertTrue(any(y['id']==x['id'] for y in x['origins']))
 def test_source_facts_untouched(self):
  xs={x['id']:x for x in read_jsonl(DATA/'source_items.jsonl')}
  for x in read_jsonl(DATA/'retained_items.jsonl'):
   for k in ['text','options','provided_answer','raw_block','location']:self.assertEqual(x[k],xs[x['id']][k])
   self.assertNotIn('cbt_id',x);self.assertNotIn('correct_answer',x)
if __name__=='__main__':unittest.main()
