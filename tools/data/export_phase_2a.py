"""One-off counts-only phase report and two-column removal export."""
from common import *
import csv,shutil
s=load_json(DATA/'reports/phase_2a_counts.json')
assert s['status']=='PRUNING_PASS_COMPLETE_NOT_CONVERTED' and s['unreviewed_pairs']==0
out=ROOT/'outputs/phase-2a';out.mkdir(parents=True,exist_ok=True)
shutil.copyfile(DATA/'removed_items.csv',out/'removed_items.csv')
with (out/'counts_per_course.csv').open('w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=['course','items_received','exact_duplicates_removed','near_duplicates_removed','low_value_removed','remaining']);w.writeheader()
 for x in s['per_course']:w.writerow({'course':COURSES[x['course']],'items_received':x['received'],**{k:x[k] for k in ['exact_duplicates_removed','near_duplicates_removed','low_value_removed','remaining']}})
report={**s,'questions_converted':0,'cbts_created':0,'source_pages_confirmed_missing':3,'numbered_positions_affected':33,'source_sequence_windows_flagged':18}
(out/'phase_2a_counts.json').write_text(json.dumps(report,indent=2))
lines=['| Measure | Count |','|---|---:|']
for label,key in [('Source candidates received','items_received'),('Exact duplicates removed','exact_duplicates_removed'),('Near/concept duplicates removed','near_duplicates_removed'),('Low-value items removed','low_value_removed'),('Source items remaining','remaining'),('Retained items flagged for repair/review','repair_queue')]:lines.append(f'| {label} | {s[key]:,} |')
lines+=['| Questions converted | 0 |','| CBTs created | 0 |','','| Course | Received | Exact removed | Near/concept removed | Low-value removed | Remaining |','|---|---:|---:|---:|---:|---:|']
for x in s['per_course']:lines.append('| '+COURSES[x['course']]+' | '+' | '.join(f'{x[k]:,}' for k in ['received','exact_duplicates_removed','near_duplicates_removed','low_value_removed','remaining'])+' |')
(out/'counts.md').write_text('\n'.join(lines)+'\n')
print('\n'.join(lines))
