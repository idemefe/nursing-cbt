import type { Course } from './courses';
export type Letter = 'A'|'B'|'C'|'D';
export type ReviewStatus = 'verified'|'ai_generated'|'uncertain'|'needs_review';
export interface QuestionImport {
  id: string; text: string; options: Record<Letter,string>; correct_answer: Letter;
  explanation: string; course: Course; source_type: 'mcq'|'short'|'calc'|'essay'|'unanswered';
  review_status: ReviewStatus; cbt_id: number|null;
}
export interface CbtSummary { id:number; title:string; question_count:number; duration_minutes:number|null; }
export interface PublicQuestion { id:string; text:string; options:{id:string;text:string}[]; selected:string|null; }
export interface AttemptView {
  id:string; title:string; status:'in_progress'|'submitted'; started_at:string;
  deadline_at:string|null; server_now:string; revision:number; questions:PublicQuestion[];
  submission_reason?:string;
  questions_unchanged?:true;
  selections?:Answers;
  selections_complete?:true;
}
export type Answers=Record<string,string|null>;
export interface ReviewQuestion {
  id:string;position:number;text:string;options:{id:string;text:string;label:string}[];
  selected:string|null;correct_option:string;explanation:string;skipped:boolean;
  course_label?:string;
}
export interface CourseScore {
  course:string;label:string;correct:number;total:number;skipped:number;percentage:number;
}
export interface ResultsView {
  id:string;title:string;display_name:string|null;correct:number;total:number;percentage:number;
  passed:boolean;pass_mark:number;wrong:number;skipped:number;submitted_at:string;
  submission_reason:string;page:number;page_size:number;review_total:number;
  course_breakdown:CourseScore[];questions:ReviewQuestion[];
}
export interface AdminQuestion extends QuestionImport {revision:number;deleted_at:string|null;duplicate_candidates:{id:string;text:string}[];}
export interface AdminCbt {id:number;title:string;duration_minutes:number|null;pass_mark:number;published:boolean;deleted_at:string|null;question_count:number;verified_count:number;duplicate_count:number;balance:{course:string;actual:number;minimum:number;maximum:number;balanced:boolean}[];can_publish:boolean;revision:number;}
export interface AdminStats {
  totals:{questions:number;eligible:number;needs_review:number;pool:number;deleted:number;cbts:number;published:number;attempts:number;completed:number};
  per_cbt:{id:number;title:string;attempts:number;completed:number;average:number|null}[];
  missed:{question_id:string;text:string;seen:number;missed:number;skipped:number}[];
}
