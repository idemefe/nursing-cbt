"""One-off: identify repeated photographed pages using labels AND body similarity."""
from common import *
from rapidfuzz.fuzz import ratio
xs=read_jsonl(DATA/'source_items.jsonl');r=[x for x in xs if x['source']=='F22'];groups=collections.defaultdict(list)
for x in r:groups[(x['location']['chapter'],x['location']['page'])].append(x)
cs=[]
for (ch,p),group in groups.items():
 labels={int(x['location']['ocr_label']) for x in group if str(x['location'].get('ocr_label','')).isdigit()};text=norm((INTAKE/'F22/normalized-native'/f'page-{p:04}.txt').read_text())
 for (ch2,p2),group2 in groups.items():
  if ch2!=ch or not p<p2<=p+8:continue
  labels2={int(x['location']['ocr_label']) for x in group2 if str(x['location'].get('ocr_label','')).isdigit()};shared=labels&labels2
  if len(shared)<4 or len(shared)/min(len(labels),len(labels2))<.65:continue
  text2=norm((INTAKE/'F22/normalized-native'/f'page-{p2:04}.txt').read_text());sim=ratio(text,text2)
  if sim<60:continue
  cs.append({'chapter':ch,'page_a':p,'page_b':p2,'shared_labels':sorted(shared),'body_similarity':round(sim,1),'first_a':group[0]['text'][:150],'first_b':group2[0]['text'][:150]})
write_jsonl(DATA/'reports/repeated_scan_pages.jsonl',cs)
print(json.dumps(cs,indent=2))
