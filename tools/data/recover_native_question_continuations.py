"""Recover only uniquely aligned truncated F17 question continuations.
Never infer an answer or alter the immutable extraction ledgers.
"""
from common import *
from pathlib import Path
import argparse

def clean(text):
 text=re.sub(r'(?:Quick Answer|Detailed Answer):\s*\d+', '', text)
 text=text.replace('✓','').replace('Quick Check','')
 text=re.sub(r'(?m)^\s*(?:\d+\s+Chapter\s+\d+|Alternative Items: Questions and Rationales\s+\d+)\s*$', '',text)
 return text.strip()

def recover(input_path):
 native=(INTAKE/'F17/text.txt').read_text()
 starts=list(re.finditer(r'(?m)^\s*(\d{1,3})\.\s+',native))
 chunks=[]
 for i,m in enumerate(starts):
  raw=native[m.end():starts[i+1].start() if i+1<len(starts) else len(native)]
  if 'Quick Answer:' in raw and 'Detailed Answer:' in raw:
   chunks.append((int(m[1]),m.start(),raw,clean(raw)))
 rows=[]
 for x in load_json(input_path):
  if x['source']!='F17' or x['options'] or len(x['text'])>150:continue
  target=norm(clean(x['text']))
  hits=[r for r in chunks if r[0]==int(x['location']['source_label']) and norm(r[3]).startswith(target)]
  if len(hits)!=1:continue
  number,offset,raw,body=hits[0]
  rows.append({'id':x['id'],'fields':{'text':re.sub(r'\s+',' ',body),'raw_block':raw},'method':'Exact original question-number alignment plus unique full extracted-stem prefix; copy continuation without answer inference','native_question_number':number,'native_character_offset':offset,'native_line':native.count('\n',0,offset)+1,'original_extracted_text':x['text']})
 out=DATA/'phase_2b/recovered_native_source_fragments.jsonl';previous={r['id']:r for r in read_jsonl(out)} if out.exists() else {}
 previous.update({r['id']:r for r in rows});write_jsonl(out,list(previous.values()))
 return {'newly_matched':len(rows),'recovered_total':len(previous),'answers_inferred':0}

if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('input');args=ap.parse_args();print(json.dumps(recover(Path(args.input))))
