"""One-off OCR boundary reconciliation against observed chapter-number sequences.
Numbered slots are not converted into invented questions. Gaps are exported for source review.
"""
from common import *
from rapidfuzz.fuzz import ratio
from rapidfuzz.distance.Levenshtein import distance
xs=read_jsonl(DATA/'source_items.jsonl');chapters=load_json(INTAKE/'F22/chapter_numbering.json');allmaps=[];gaps=[];artifacts=[]
def label(x):
 raw=x['location'].get('ocr_label')
 return str(raw).translate(str.maketrans({'I':'1','l':'1','O':'0','o':'0','S':'5','Z':'2','g':'9'})).lstrip('0') if raw else None

def dc(x):
 words=re.findall('[A-Za-z]{2,}',x['text']);hasask=bool(re.search(r'\?|\.{3,}|\b(?:which|what|how|except|following|called|known|is|are|refers|means)\b',x['text'],re.I))
 if len(words)<3:return .03
 if not label(x) and not hasask:return .35
 return 2.8 if len(x['options'])>=3 else 1.9

def mc(x,n):
 l=label(x)
 if l==str(n):return 0
 if not l:return .45 if dc(x)>1 else 1.4
 if distance(l,str(n))<=1:return .75
 return 3.0
for ch in chapters:
 r=[x for x in xs if x['source']=='F22' and x['location']['chapter']==ch['chapter']];excluded={14:set(range(99,111)),26:set(range(33,45)),27:set(range(88,97))}.get(ch['chapter'],set());expected=[v for v in range(1,ch['last_question_label']+1) if v not in excluded];m=len(r);n=len(expected);dp=[[0.]*(n+1) for _ in range(m+1)];op=[bytearray(n+1) for _ in range(m+1)]
 for i in range(1,m+1):dp[i][0]=dp[i-1][0]+dc(r[i-1]);op[i][0]=2
 for j in range(1,n+1):dp[0][j]=j*1.8;op[0][j]=3
 for i in range(1,m+1):
  for j in range(1,n+1):
   choices=[(dp[i-1][j-1]+mc(r[i-1],expected[j-1]),1),(dp[i-1][j]+dc(r[i-1]),2),(dp[i][j-1]+1.8,3)];dp[i][j],op[i][j]=min(choices,key=lambda z:z[0])
 i,j=m,n;steps=[]
 while i or j:
  o=op[i][j]
  if o==1:steps.append(('match',i-1,expected[j-1]));i-=1;j-=1
  elif o==2:steps.append(('artifact',i-1,None));i-=1
  else:steps.append(('gap',None,expected[j-1]));j-=1
 steps.reverse();previous=None
 for k,(what,idx,num) in enumerate(steps):
  if what=='match':
   x=r[idx];allmaps.append({'id':x['id'],'chapter':ch['chapter'],'sequence_label':num,'ocr_label':label(x),'confidence':'exact' if label(x)==str(num) else 'inferred_sequence','location':x['location']});previous=x
  elif what=='artifact':
   x=r[idx];artifacts.append({'id':x['id'],'previous_id':previous['id'] if previous else None,'chapter':ch['chapter'],'text':x['text'],'location':x['location'],'raw_block':x['raw_block']})
  else:
   nxt=next((r[ni] for nw,ni,nn in steps[k+1:] if nw=='match'),None)
   gaps.append({'chapter':ch['chapter'],'sequence_label':num,'previous_id':previous['id'] if previous else None,'next_id':nxt['id'] if nxt else None,'previous_block':previous['raw_block'] if previous else None,'next_block':nxt['raw_block'] if nxt else None,'page':nxt['location']['page'] if nxt else previous['location']['page']})
write_jsonl(DATA/'reports/richard_sequence_map.jsonl',allmaps);write_jsonl(DATA/'reports/richard_boundary_artifacts.jsonl',artifacts);write_jsonl(DATA/'reports/richard_unresolved_gaps.jsonl',gaps)
print(json.dumps({'numbered_positions':5710,'matched_observed_items':len(allmaps),'possible_boundary_artifacts':len(artifacts),'source_windows_to_review':len(gaps),'gaps':[(x['chapter'],x['sequence_label'],x['page']) for x in gaps]},indent=2))
