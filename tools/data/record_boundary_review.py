"""One-off: reviewed OCR boundary artefacts; preserve fragments for source repair."""
from common import *
a=read_jsonl(DATA/'reports/boundary_review_frozen.jsonl')
# Option continuations, mangled headers and stems missing the tested subject or
# essential calculation data are not independent, fairly answerable questions.
fragment=set([0,*range(7,23),24,25,30,31,32,33,35,36,37,50,52,56,57,58,59,61,62,63,64,66,67,68,69,70,71,72,73,74,76,77,78,81,82,83,86,89,90,91,93,94,96,97,98,*range(100,107),*range(108,116),118,119,121,122,123,124,125,126,127,*range(129,137),138,*range(140,146),147,148,149,150,151,152,154,155,156,163,*range(164,172),173,175,176,179,180,181,182,184,185,186,189,190,192,193,194,195,196,197,201,202,204,205,208,210,211,*range(216,223)])
existing=read_jsonl(DATA/'source_review_overrides.jsonl');audit=[];links=[]
for i,x in enumerate(a):
 drop=i in fragment
 existing.append({'id':x['id'],**({'eligibility_reason':'FRAGMENT'} if drop else {'flags':['SOURCE_BOUNDARY_REVIEW']}),'basis':'Reviewed standalone extraction lacks a usable task/essential data; raw source retained for neighbouring-item recovery.' if drop else 'Sequence anomaly is not proof of a duplicate or absent question; meaningful task retained for source repair.'})
 audit.append({'id':x['id'],'boundary_index':i,'decision':'EXCLUDE_STANDALONE_FRAGMENT' if drop else 'RETAIN_FOR_SOURCE_REPAIR'})
 if drop:
  prefix,num=x['id'].split('-');links.append({'fragment_id':x['id'],'preceding_source_item':f'{prefix}-{int(num)-1:05d}','location':x['location'],'status':'CANDIDATE_CONTINUATION_NOT_AUTOMATICALLY_MERGED','raw_block':x['raw_block']})
write_jsonl(DATA/'source_review_overrides.jsonl',existing);write_jsonl(DATA/'reports/boundary_review.jsonl',audit);write_jsonl(DATA/'reports/continuation_recovery.jsonl',links)
print(json.dumps({'boundary_items_reviewed':len(a),'excluded_standalone_fragments':len(fragment),'retained_for_source_repair':len(a)-len(fragment)}))
