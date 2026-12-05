"""Check audited blood-gas arithmetic without inferring or repairing source values."""
import math
import re
import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from common import DATA, read_jsonl

class BloodGasSourceIntegrity(unittest.TestCase):
 def test_numerical_screen_and_exclusion_are_consistent(self):
  folder = DATA / 'phase_2b' / 'reviews'
  files = list(folder.glob('*-blood-gas-arithmetic.jsonl'))
  self.assertTrue(files)
  for file in files:
   batch = file.name.removesuffix('-blood-gas-arithmetic.jsonl')
   skipped = {r['source_id']: r for r in read_jsonl(folder / f'{batch}-skipped.jsonl')}
   for row in read_jsonl(file):
    with self.subTest(source=row['source_id']):
     # Compute bicarbonate from independently supplied source pH and PaCO2,
     # then derive the permitted pH interval from the recorded screen tolerance.
     source_bicarb = row['source_HCO3_mmol_L']
     expected_bicarb = .03 * row['source_PaCO2_mmHg'] * 10 ** (row['source_pH'] - 6.1)
     difference = abs(math.log10(source_bicarb / expected_bicarb))
     self.assertAlmostEqual(difference, row['absolute_difference'], places=10)
     passes = difference <= row['screen_tolerance_pH']
     if not passes:
      self.assertEqual(row['screen_result'], 'inconsistent_do_not_repair_by_guessing')
      self.assertEqual(skipped[row['source_id']]['reason_code'], 'INTERNALLY_INCONSISTENT_BLOOD_GAS_VALUES')
     else:
      self.assertEqual(row['screen_result'], 'consistent_for_rounded_teaching_example')

if __name__ == '__main__':
 unittest.main()
