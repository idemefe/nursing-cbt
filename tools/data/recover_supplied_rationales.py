"""Recover supplied F17 rationales by explicit exam/question/key alignment; never write clinical text."""
from common import *
from parse_keyed_mcqs import answer_index,strip_source_chrome
OUT=DATA/'phase_2b'
def main():
 text=(INTAKE/'F17/text.txt').read_text()
 headings=list(re.finditer(r'(?m)^Answers and Rationales\s*$',text));assert len(headings)==5
 lookup={};section_counts=[]
 for exam,h in enumerate(headings,1):
  end=headings[exam].start() if exam<5 else text.index('Alternative Items Answers and',h.end())
  block=text[h.end():end]
  matches=list(re.finditer(r'(?m)^\s*(\d{1,3})\.\s+Answer ([A-D]) is correct\.\s*',block))
  rows={}
  for i,m in enumerate(matches):
   number=int(m[1])
   if not 1<=number<=250:continue
   raw=block[m.end():matches[i+1].start() if i+1<len(matches) else len(block)]
   # Join line-broken words and remove only known printed running headings.
   raw=re.sub(r'(\w)-\s*\n\s*(\w)',r'\1\2',raw)
   raw=re.sub(r'(?m)^\s*(?:Practice Exam \d+ and Rationales\s+\d+|\d+\s+Chapter \d+)\s*$','',raw)
   raw=compact(raw)
   # First complete sentence only; abbreviation/length concerns handled conservatively below.
   first=re.split(r'(?<=[.!?])\s+(?=[A-Z])',raw)[0]
   if number in rows:raise ValueError((exam,number,'duplicate rationale index'))
   rows[number]={'answer':m[2],'rationale':first,'rationale_full':raw,'exam':exam,'question_number':number}
  section_counts.append({'exam':exam,'distinct_single_answer_rationales':len(rows)})
  lookup.update({(exam,n):v for n,v in rows.items()})
 recovered=[];conflicts=[];unusable=collections.Counter()
 done={x['source_id'] for pattern in ['*-audit.jsonl','*-skipped.jsonl'] for f in (OUT/'reviews').glob(pattern) for x in read_jsonl(f)}
 for x in read_jsonl(DATA/'retained_items.jsonl'):
  if x['source']!='F17':continue
  exam=x['meta'].get('answer_key_exam');label=x['location'].get('source_label')
  if not exam or not str(label).isdigit():unusable['no_explicit_exam_question_alignment']+=1;continue
  row=lookup.get((exam,int(label)))
  if not row:unusable['no_single_answer_rationale']+=1;continue
  idx=answer_index(x['provided_answer'],x['options'])
  if idx is None:unusable['unusable_original_key']+=1;continue
  key='ABCD'[idx]
  if row['answer']!=key:
   conflicts.append({'source_id':x['id'],'quick_answer':key,'detailed_answer':row['answer'],'reason_code':'CONFLICTING_SUPPLIED_ANSWER_KEYS','reason':'Explicit quick-answer and detailed-answer keys disagree within the same exam and question; excluded without guessing.','already_reviewed':x['id'] in done});continue
  why=row['rationale']
  if not 3<=len(why.split())<=25 or not why.endswith(('.', '!', '?')):unusable['first_sentence_outside_3_to_25_word_limit']+=1;continue
  if re.search(r'\b(?:Answer[s]? [A-D]|Chapter \d+|Quick Answer|Practice Exam)',why):unusable['first_sentence_contains_key_or_print_chrome']+=1;continue
  # No partial abbreviations or dangling source clauses are accepted as complete explanations.
  if re.search(r'\b(?:e\.g|i\.e|Dr|Mr|Mrs|vs)\.$',why):unusable['abbreviation_boundary']+=1;continue
  recovered.append({'source_id':x['id'],'answer':key,'rationale':why,'origin':'Verbatim first sentence of supplied detailed rationale; line-wrap joins only','source':'F17','exam':exam,'question_number':int(label),'alignment':'explicit source exam metadata + printed question label + matching supplied quick/detailed key','already_reviewed':x['id'] in done})
 write_jsonl(OUT/'recovered_supplied_rationales.jsonl',recovered)
 # Disagreement is a genuine source conflict; only pending items enter a new exclusion ledger.
 pending_conflicts=[{k:v for k,v in x.items() if k not in ['already_reviewed']} for x in conflicts if not x['already_reviewed']]
 write_jsonl(OUT/'reviews/recovered-rationale-conflicts-skipped.jsonl',pending_conflicts)
 summary={'source_rationale_sections':section_counts,'retained_sources_with_usable_matched_supplied_rationale':len(recovered),'pending_sources_with_usable_matched_supplied_rationale':sum(not x['already_reviewed'] for x in recovered),'already_reviewed_sources_with_matched_supplied_rationale':sum(x['already_reviewed'] for x in recovered),'conflicting_source_keys':len(conflicts),'pending_conflicts_excluded':len(pending_conflicts),'already_reviewed_conflicts_requiring_revisit':sum(x['already_reviewed'] for x in conflicts),'unusable_recovery_reasons':dict(unusable),'clinical_validation_pending':True,'model_written_explanations':0}
 export=ROOT/'outputs/phase-2b/parser';(export/'supplied-rationale-recovery-counts.json').write_text(json.dumps(summary,indent=2));(export/'supplied-rationale-key-conflicts.json').write_text(json.dumps(conflicts,indent=2));print(json.dumps(summary,indent=2))
if __name__=='__main__':main()
