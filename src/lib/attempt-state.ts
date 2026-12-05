import type { AttemptView } from './types';

// Only immutable public text and opaque option tokens are retained in the browser.
export function mergeAttemptState(previous:AttemptView|null,next:AttemptView):AttemptView {
  if(next.status==='submitted'||!next.questions_unchanged)return next;
  if(!previous||previous.id!==next.id||previous.questions.length!==250)throw new Error('Attempt questions must be loaded first.');
  const selections=next.selections||{};
  const {questions_unchanged:_,selections:__,selections_complete:___,...metadata}=next;
  return {...metadata,questions:previous.questions.map(q=>({...q,selected:Object.hasOwn(selections,q.id)?selections[q.id]:q.selected}))};
}
