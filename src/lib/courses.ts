export const COURSES = ["anatomy-physiology", "pharmacology", "research-statistics", "medical-surgical", "community-health", "primary-health-care", "foundations", "nutrition-dietetics", "informatics", "emergency-disaster", "quality-safety", "management-teaching", "home-health", "reproductive-health", "advanced-clinical", "mental-health", "microbiology-infection", "health-economics"] as const;
export type Course = typeof COURSES[number];

// Legacy source labels are accepted at the boundary, with one canonical course everywhere else.
export function canonicalCourse(course:string):string {return course==='maternal-child'?'reproductive-health':course;}
export function mergeCourseCounts(counts:Record<string,number>):Record<string,number> {
 const merged:Record<string,number>={};for(const [course,n] of Object.entries(counts)){const key=canonicalCourse(course);merged[key]=(merged[key]||0)+Number(n);}return merged;
}

const COURSE_LABELS:Record<string,string>={
  'anatomy-physiology':'Anatomy & Physiology',
  'pharmacology':'Pharmacology',
  'research-statistics':'Research & Statistics',
  'medical-surgical':'Medical-Surgical',
  'community-health':'Community Health',
  'primary-health-care':'Primary Health Care',
  'foundations':'Foundations of Nursing',
  'nutrition-dietetics':'Nutrition & Dietetics',
  'informatics':'Health Informatics',
  'emergency-disaster':'Emergency & Disaster',
  'quality-safety':'Quality & Patient Safety',
  'management-teaching':'Management & Teaching',
  'home-health':'Home Health',
  'reproductive-health':'Reproductive Health',
  'advanced-clinical':'Advanced Clinical',
  'mental-health':'Mental Health',
  'microbiology-infection':'Microbiology & Infection',
  'health-economics':'Health Economics',
};

export function courseLabel(course:string):string {
  const key=canonicalCourse(course);
  return COURSE_LABELS[key]||key.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
}
