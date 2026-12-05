"""One-off resumable course batching; completed source IDs are never reissued."""
from common import *
import argparse
from parse_keyed_mcqs import conversion_source
OUT=DATA/'phase_2b'
def prepare(course,name,size=100):
 done=set()
 for pattern in ['*-audit.jsonl','*-skipped.jsonl']:
  for path in (OUT/'reviews').glob(pattern):done.update(x['source_id'] for x in read_jsonl(path))
 overrides={x['id']:x for x in read_jsonl(OUT/'course_overrides.jsonl')} if (OUT/'course_overrides.jsonl').exists() else {}
 deferred_ids=set()
 for deferred_path in [OUT/'deferred_expansion_queue.jsonl',OUT/'deferred_reference_queue.jsonl']:
  if deferred_path.exists():deferred_ids.update(x['source_id'] for x in read_jsonl(deferred_path))
 model_queue=OUT/'pending_model_queue.jsonl'
 model_ids={x['source_id'] for x in read_jsonl(model_queue)} if model_queue.exists() else None
 candidates=[]
 for original in read_jsonl(DATA/'retained_items.jsonl'):
  x=conversion_source(original);target=overrides.get(x['id'],{}).get('course',x['course'])
  if x['id'] in done or target!=course:continue
  if model_ids is not None and x['id'] not in model_ids:continue
  if x['id'] in deferred_ids:continue
  if target!=x['course']:x['source_original_course']=x['course'];x['course']=target
  candidates.append(x)
 batch=candidates[:size];path=OUT/f'{name}-input.json';path.write_text(json.dumps(batch,ensure_ascii=False));print(json.dumps({'batch':name,'items_received':len(batch),'course':course,'course_remaining_including_batch':len(candidates)}))
 return batch
if __name__=='__main__':
 ap=argparse.ArgumentParser();ap.add_argument('course');ap.add_argument('name');ap.add_argument('--size',type=int,default=100);args=ap.parse_args();prepare(args.course,args.name,args.size)
