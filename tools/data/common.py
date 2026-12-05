"""One-off source preparation; never imported by the TypeScript app."""
from pathlib import Path
import re,json,hashlib,unicodedata,collections,math
PROJECT=Path(__file__).resolve().parents[2]; ROOT=PROJECT.parent
WORK=ROOT/'work'; INTAKE=WORK/'intake'; DATA=PROJECT/'data/private'
COURSES={
'anatomy-physiology':'Anatomy and Physiology','pharmacology':'Pharmacology','research-statistics':'Research and Statistics','medical-surgical':'Medical-Surgical Nursing','community-health':'Community Health Nursing','primary-health-care':'Primary Health Care','foundations':'Foundations of Nursing','nutrition-dietetics':'Nutrition and Dietetics','informatics':'Nursing Informatics','emergency-disaster':'Emergency and Disaster Nursing','quality-safety':'Quality and Patient Safety','management-teaching':'Management and Teaching','home-health':'Home Health Nursing','reproductive-health':'Reproductive Health','advanced-clinical':'Advanced Clinical Nursing','mental-health':'Mental Health Nursing','microbiology-infection':'Microbiology and Infection','health-economics':'Health Economics and Entrepreneurship'}
GCOURSES=list(COURSES)[:16]  # Explicit mapping below, not dictionary order for PHC.
GCOURSES=['anatomy-physiology','pharmacology','research-statistics','medical-surgical','community-health','foundations','reproductive-health','nutrition-dietetics','informatics','emergency-disaster','quality-safety','management-teaching','home-health','reproductive-health','advanced-clinical','primary-health-care']
RCOURSES=['microbiology-infection','nutrition-dietetics','medical-surgical','primary-health-care','informatics','foundations','mental-health','medical-surgical','medical-surgical','foundations','medical-surgical','medical-surgical','emergency-disaster','medical-surgical','reproductive-health','medical-surgical','medical-surgical','mental-health','research-statistics','medical-surgical','medical-surgical','pharmacology','reproductive-health','management-teaching','medical-surgical','health-economics','anatomy-physiology']
FIXED={'F01':'community-health','F02':'anatomy-physiology','F03':'primary-health-care','F04':'informatics','F05':'medical-surgical','F07':'foundations','F14':'medical-surgical','F15':'nutrition-dietetics','F16':'medical-surgical','F19':'pharmacology'}
STOP=set('a an the of in on at by to for and or is are was were be been being as with that this these those which following nurse patient client male female adult what does do would should most best following about from it its their them his her he she who whom indicates indicate statement statements select answer answers question questions please'.split())
STOP.difference_update({'and','or'})
# NOT, EXCEPT, without, first, last, more/less, before/after and numbers are intentionally protected.
def clean(s):
 s=unicodedata.normalize('NFKC',str(s or '')).replace('\u200b','').replace('\u2028','\n').replace('\xa0',' ')
 s=re.sub(r'(\w)-\s*\n\s*(\w)',r'\1\2',s)
 return s

def compact(s):return re.sub(r'\s+',' ',clean(s)).strip()
def norm(s,stop=True):
 s=clean(s).lower().replace('µ','micro').replace('μ','micro');s=s.replace('’',"'")
 for a,b in {'healthcare':'health care','patients':'patient','clients':'client','nurses':'nurse','haemoglobin':'hemoglobin','oedema':'edema','haemorrhage':'hemorrhage','paediatric':'pediatric','oesophagus':'esophagus','organisation':'organization','programme':'program'}.items():s=re.sub(r'\b'+a+r'\b',b,s)
 s=re.sub(r'\b(?:question|correct answer)\s*[:.]?\s*',' ',s)
 tokens=re.findall(r'\d+(?:\.\d+)?|[a-z]+',s)
 return ' '.join(t for t in tokens if not stop or t not in STOP)
def protected(s):
 s=norm(s,False);return tuple(re.findall(r'\b(?:\d+(?:\.\d+)?|not|except|without|before|after|first|last|least|more|less|increased|decreased|high|low|positive|negative|hypo[a-z]+|hyper[a-z]+|sympathetic|parasympathetic|pregnant|postpartum|neonate|infant|child|mg|mcg|microg|kg|ml|mmol|meq|units|iu|hour|minute|nph|novolog|novorapid)\b',s))
def load_json(p):return json.loads(Path(p).read_text())
def read_jsonl(p):return [json.loads(l) for l in Path(p).read_text().splitlines() if l.strip()]
def write_jsonl(p,items):
 Path(p).parent.mkdir(parents=True,exist_ok=True)
 with Path(p).open('w') as f:
  for x in items:f.write(json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n')
def sha(s):return hashlib.sha256(s.encode()).hexdigest()
RULES={
'informatics':r'\b(?:informatics|computer|software|hardware|electronic health|electronic medical|database|telehealth|telemedicine|telemetry|keyboard|mouse|spreadsheet|microsoft|internet|ict|data security|cyber|digital)\b',
'research-statistics':r'\b(?:research|hypothesis|sampling|sample size|statistic|statistics|standard deviation|variance|median|mean|mode|validity|reliability|null hypothesis|chi.square|quantitative|qualitative|independent variable|dependent variable|interview|questionnaire)\b',
'mental-health':r'\b(?:schizophren|psychosis|psychotic|psychiatric|delusion|hallucination|mania|manic|depression|suicid|bipolar|obsessive|compulsive|panic|mental health|personality disorder|lithium|chlorpromazine|haloperidol|freud|piaget|erikson|psychology|defence mechanism|defense mechanism)\w*',
'primary-health-care':r'\b(?:alma.ata|primary health care|phc|ward health|nphcda|health for all|village health|health post|community participation|intersectoral|appropriate technology)\b',
'community-health':r'\b(?:community|public health|epidemiolog|immunisation|immunization|vaccine|vaccination|endemic|epidemic|pandemic|surveillance|sanitation|water supply|malaria|tuberculosis|polio|bcg|measles|cholera|pertussis|diphtheria|prevention level|primary prevention|secondary prevention|tertiary prevention|cold chain|school health)\w*',
'nutrition-dietetics':r'\b(?:nutrition|nutritional|diet|dietary|dietetics|nutrient|vitamin|protein|carbohydrate|fat.soluble|kwashiorkor|marasmus|calorie|caloric|food group|balanced diet|folate|folic acid|scurvy|rickets|beriberi|pellagra)\w*',
'reproductive-health':r'\b(?:pregnan|gestation|antenatal|prenatal|postnatal|postpartum|fetus|foetus|fetal|foetal|labour|labor|delivery|placenta|neonat|newborn|infant|paediatric|pediatric|child|children|toddler|breastfeed|apgar|preeclampsia|pre.eclampsia|eclampsia|obstetric|umbilical)\w*' + "|" + r'\b(?:contracepti|family planning|reproductive|menstrual|ovulation|infertility|fertility|sexually transmitted|syphilis|gonorrh|chlamydia|cervical|testicular|vagina|uterus|endometri|menopause|hpv)\w*',
'management-teaching':r'\b(?:management|manager|leadership|leader|delegat|staffing|supervis|organisation|organization|teaching|learning|curriculum|lesson|conflict|autocratic|democratic|laissez|motivation|disciplin|budget|planning)\w*',
'health-economics':r'\b(?:economics|economic|entrepreneur|business|supply and demand|gross domestic|national income|enterprise|market|opportunity cost)\w*',
'emergency-disaster':r'\b(?:disaster|triage|emergency|mass casualty|cardiopulmonary resuscitation|cpr|burn|shock|cardiac arrest|anaphyl|trauma|poison|overdose|resuscitat)\w*',
'home-health':r'\b(?:home health|home care|home visit|home safety|caregiver|domiciliary|housebound)\w*',
'quality-safety':r'\b(?:quality improvement|quality assurance|root cause|sentinel event|near miss|incident report|clinical audit|pdsa|plan.do.study.act|patient safety|medication error|risk management)\w*',
'pharmacology':r'\b(?:pharmac|drug|medication|medicine|dose|dosage|administer|antidote|antibiotic|diuretic|analgesic|anticoagul|adverse effect|side effect|contraindicat|receptor agonist|half.life|absorption|bioavailability)\w*',
'anatomy-physiology':r'\b(?:anatomy|physiology|anatomical|functional unit|bone|bones|nephron|cell division|mitosis|meiosis|organ system|tissue|gland|nerve|hormone|artery|vein|muscle|cartilage|cortex|medulla|cranial)\w*',
'foundations':r'\b(?:nursing process|nursing diagnosis|assessment|bed bath|bathing|bedmaking|bed making|asepsis|aseptic|sterile|hand hygiene|hand washing|handwashing|therapeutic communication|vital signs|oral care|bedpan|ethics|ethical|consent|confidentiality|documentation|nursing theor|nightingale|henderson|orem|roy|maslow)\w*'
}
def classify(stem,default='medical-surgical'):
 scores={k:len(re.findall(p,stem,re.I)) for k,p in RULES.items()};best=max(scores,key=scores.get)
 # Clinical conditions get their primary nursing course, not anatomy just because an organ occurs.
 if best=='anatomy-physiology' and re.search(r'\b(client|patient|admitted|surgery|postoperative|disease|diagnosed)\b',stem,re.I):scores[best]*=.35;best=max(scores,key=scores.get)
 return (best if scores[best]>0 else default),('keyword' if scores[best]>0 else 'mixed-source-default')
OPTION=re.compile(r'(?:^|[\n \t])(?:[❍○◯]\s*)?[\(\{]?([A-Ea-e])[.\)\}][ \t]*',re.M)
ANSWER=re.compile(r'(?<!\w)(?:Correct\s+Answer|Answer|ANS|The answer(?: is)?)\s*[:.\-]?\s*\(?([A-Ea-e])\b',re.I)
def dissect(block,provided_stem=None):
 b=clean(block)
 b=re.sub(r'Quick Answer:\s*\d+|Detailed Answer:\s*\d+','',b)
 b=re.sub(r'(?m)^.*(?:Richards?\s*Practice\s*Questions|NursingExamSuccess|Page \d+ of \d+|https?://www.testsexpert.com|Questions And Answers \(PDF\)).*$','',b,flags=re.I)
 am=ANSWER.search(b);ans=am[1].upper() if am else None
 # Do not allow the answer label itself to be parsed as another option.
 ob=b[:am.start()] if am else b
 ms=list(OPTION.finditer(ob));start=next((i for i,m in enumerate(ms) if m[1].lower()=='a'),None)
 opts=[];stem=provided_stem or b
 if start is not None:
  selected=[];expected=ord('a')
  for m in ms[start:]:
   if ord(m[1].lower())==expected:selected.append(m);expected+=1
   if len(selected)==5:break
  if len(selected)>=1:
   stem=b[:selected[0].start()]
   for j,m in enumerate(selected):
    end=selected[j+1].start() if j+1<len(selected) else len(ob)
    val=ob[m.end():end]
    val=re.split(r'\n\s*(?:Correct|Incorrect|Explanation|Rationale|ANS)\b',val,1,flags=re.I)[0]
    opts.append(compact(val))
 stem=re.sub(r'^\s*(?:Question\s*[:.]?\s*\d*|\d+[.)])\s*','',stem,flags=re.I)
 return compact(stem),opts,ans
