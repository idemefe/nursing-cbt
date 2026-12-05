export const feedbackTypes=['bug','wrong_question','suggestion','other'] as const;
export const feedbackStatuses=['new','seen','fixed'] as const;
export const reportReasons=['wrong_answer_key','unclear','typo','other'] as const;
export const feedbackLabel=(s:string)=>({bug:'Bug',wrong_question:'Wrong question',suggestion:'Suggestion',other:'Other',wrong_answer_key:'Wrong answer key',unclear:'Unclear',typo:'Typo',new:'New',seen:'Seen',fixed:'Fixed'}[s]||s);
export interface FeedbackRow {id:string;type:string;message:string;contact:string;name:string;page:string;cbt_name:string;device_type:string;browser:string;question_id:string|null;reason:string|null;status:string;created_at:string;}
