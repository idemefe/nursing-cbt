"""Recover the four explicit F03 answer tables without changing frozen ledgers."""
from common import *

def main():
 p=DATA/'phase_2b';text=clean((INTAKE/'F03/text.txt').read_text())
 headings=['PRIMARY HEALTH CARE ONE ANSWERS BY VERONICA',"Victoria Etim's Revision Answers","Evelyn's Revision Answers","Rachel Ochepo's Answers"]
 positions=[text.index(h) for h in headings];tables=[]
 for i,h in enumerate(headings):
  block=text[positions[i]+len(h):positions[i+1] if i+1<len(positions) else len(text)]
  if i<2:answers=re.findall(r'(?m)^\s*([A-D])\s*\.?\s*$',block);table={n+1:a for n,a in enumerate(answers)}
  else:table={int(n):a.upper() for n,a in re.findall(r'(?m)^\s*(\d+)\.\s*([a-dA-D])(?:[.)\s]|$)',block)}
  tables.append(table)
 originals=[x for x in read_jsonl(DATA/'source_items.jsonl') if x['source']=='F03'];groups=[]
 for x in originals:
  if int(x['location']['source_label'])==1:groups.append([])
  groups[-1].append(x)
 assert list(map(len,groups))==[63,66,65,63]
 assert list(map(len,tables))==[63,66,65,63]
 rows=[];keys=[]
 for group_number,(group,table,heading) in enumerate(zip(groups,tables,headings),1):
  assert [int(x['location']['source_label']) for x in group]==list(range(1,len(group)+1))
  for x in group:
   label=int(x['location']['source_label']);answer=table[label]
   block=re.split(r'(?mi)^\s*Section\s+\d',clean(x['raw_block']))[0]
   # Repair a missing separator before the fourth option marker; no words added.
   block=re.sub(r'(?<=[a-z])D\.\s', ' D. ',block)
   if x['id']=='F03-00007':block=block.replace('A Louis','A. Louis').replace('B John','B. John')
   if x['id']=='F03-00025':block=block.replace('Nb)','b)').replace('Discussion.c)','Discussion. c)')
   stem,opts,inline=dissect(block)
   assert inline is None,(x['id'],inline)
   fields={'provided_answer':answer}
   if len(opts)==4 and all(opts):fields.update(text=stem,options=opts,source_type='mcq')
   rows.append({'id':x['id'],'fields':fields,'original_extracted_answer':x['provided_answer'],'group':group_number,'question_number':label,'answer_heading':heading,'method':'Exact ordered question-group and explicit answer-table alignment; original ledger preserved'})
   keys.append({'id':x['id'],'answer':answer,'origin':'supplied F03 grouped answer table','heading':heading,'question_number':label,'group':group_number,'overrides_extracted_answer':True,'method':'Exact group/question alignment'})
 write_jsonl(p/'recovered_phc_source_fields.jsonl',rows);write_jsonl(p/'recovered_phc_keys.jsonl',keys)
 counts={'source_records_aligned':len(rows),'groups':list(map(len,groups)),'complete_original_options_recovered':sum('options' in r['fields'] for r in rows),'extracted_answer_letters_replaced':sum(r['original_extracted_answer'] is not None and r['original_extracted_answer']!=r['fields']['provided_answer'] for r in rows),'answer_letters_recovered_from_explicit_tables':sum(r['original_extracted_answer'] is None for r in rows),'frozen_ledgers_unchanged':True}
 (ROOT/'outputs/phase-2b/parser/phc-source-recovery-counts.json').write_text(json.dumps(counts,indent=2));print(json.dumps(counts,indent=2))
if __name__=='__main__':main()
