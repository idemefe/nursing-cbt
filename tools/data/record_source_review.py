"""One-off: persist compact pair judgements made during Phase 2a review.
No question rewriting, answers, distractors or question generation.
"""
from common import *
from rank_and_prune import quality
pairs=read_jsonl(DATA/'review_pairs_frozen.jsonl')
xs=read_jsonl(DATA/'source_items.jsonl');byid={x['id']:x for x in xs}
# Explicit reviewed equivalent tasks. Other pairs preserve different clinical facts,
# numerical variants, option-dependent scenarios, and recall context.
dup=set([0,29,51,53,54,60,61,62,63,64,65,66,67,70,*range(71,100),*range(100,168),*range(169,191),*range(192,238),*range(239,251),*range(252,273),*range(274,287),*range(289,296),297,298,299,*range(300,379),380,382,383,384,385,*range(386,401),401,402,407,408,409,410,413,414,415,416,417,418,419,420,421,422,423,424,425,426,428,429,430,431,432,433,435,439,440])
# Specific different facts hidden by lexical similarity, not duplicates.
dup.difference_update({168,191,238,251,273,287,288,296,379,381,403,404,405,406,411,412,427,434,436,437,438})
parent={x['id']:x['id'] for x in xs}
def root(a):
 while parent[a]!=a:
  parent[a]=parent[parent[a]];a=parent[a]
 return a
def join(a,b):
 a,b=root(a),root(b)
 if a!=b:parent[b]=a
for i in sorted(dup):join(pairs[i]['a'],pairs[i]['b'])
# Four explicitly inspected variants all test membership of the same ADEK set.
for id in ['F22-00310','F23-00667','F02-00032','F15-00132']:join('G08-00139',id)
groups=collections.defaultdict(list)
for id in parent:groups[root(id)].append(id)
def pref(id):
 x=byid[id];_,flags,score=quality(x)
 # Newer edition for repeated Exam Cram tasks; preserve comprehensive ADEK fact.
 return (0 if id=='G08-00139' else 1,-score,0 if x['source']=='F17' else 1,len(flags),len(x['text']),id)
decisions=[]
for group in groups.values():
 if len(group)<2:continue
 keep=min(group,key=pref)
 if 'F02-00081' in group:keep='F13-00054' # Ambiguous ear/cochlea options in the earlier copy.
 for drop in group:
  if drop!=keep:decisions.append({'drop':drop,'keep':keep,'reason':'DUP_CONCEPT'})
write_jsonl(DATA/'review_decisions.jsonl',decisions)
notes={168:'Different growth ages and answers',191:'Different cancer context; retain for reference review',238:'Pre- versus postganglionic neurotransmitter',251:'Donor versus recipient',273:'Different isolation-risk options and answers',287:'Different disease contexts',288:'Diverticulosis versus diverticulitis',296:'Different home-visit priorities/options',379:'Osteoporosis versus Cushing syndrome',381:'Ward versus district code',403:'Different government roles/options',404:'Different malaria-strategy exclusions/options',405:'Water versus NON-water disposal',406:'Different communication-media exclusions/options',411:'Different nursing-process exclusions/options',412:'Different adolescent-reaction options; boundary review',427:'Insulin formulation/route unspecified; eligibility review',434:'Stasis versus hypercoagulability',436:'Lymph colour versus pH',437:'Different interferon indications',438:'Different calcitonin adverse effects'}
audit=[]
for i,p in enumerate(pairs):
 audit.append({'pair_index':i,'a':p['a'],'b':p['b'],'verdict':'EQUIVALENT' if i in dup else 'KEEP_DISTINCT','basis':('Equivalent tested fact/task after reading compact stems and inspecting options where needed' if i in dup else notes.get(i,'Different tested concept, expected answer, clinical context, or insufficient evidence of equivalence'))})
write_jsonl(DATA/'reports/source_pair_review.jsonl',audit)
# A small, explicit eligibility/reference queue; approved corrections happen in 2b.
overrides=[]
for id in ['F22-01450','F22-01475','F22-01909','F22-01922','F22-02209','F22-04917']:
 overrides.append({'id':id,'eligibility_reason':'AMBIGUOUS','basis':'No defensible single best answer as supplied: liver location options, degenerative-disease options, or unspecified insulin formulation/route.'})
for id in ['F09-00240','F17-00740']:
 overrides.append({'id':id,'eligibility_reason':'FRAGMENT','basis':'Stem ends mid-sentence; cannot infer the unprovided task.'})
for id in ['F09-00244','F17-00744']:
 overrides.append({'id':id,'eligibility_reason':'VISUAL_DEPENDENT','basis':'ECG identification requires a trace absent from the extracted item; a supplied key cannot replace the stimulus.'})
for id in ['F09-00031','F09-00185','F17-00696','F09-00196','F17-00036','F17-00114','F17-00393','F17-00586','F17-00547','F17-00657','F17-00770','F17-01112','F13-00108','F13-00170','F21-00188','F22-04184','F22-01314','F22-03208','F22-03244']:
 overrides.append({'id':id,'flags':['SUSPECT_KEY_OR_BOUNDARY_REVIEW'],'basis':'Question/answer requires reference or source-boundary review; no answer changed in Phase 2a.'})
for id in ['F09-00121','F17-00621','F22-03288','F17-01047','F22-02663']:
 overrides.append({'id':id,'eligibility_reason':'OUTDATED','basis':'Blanket HIV breastfeeding contraindication or routine induced-vomiting premise; clinical_review_references.json.'})
write_jsonl(DATA/'source_review_overrides.jsonl',overrides)
print(json.dumps({'pairs_reviewed':len(audit),'equivalent_pairs':len(dup),'distinct_pairs':len(pairs)-len(dup),'reviewed_duplicate_removals':len(decisions),'eligibility_or_review_overrides':len(overrides)}))
