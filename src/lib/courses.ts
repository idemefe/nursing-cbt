export const COURSES = ["anatomy-physiology", "pharmacology", "research-statistics", "medical-surgical", "community-health", "primary-health-care", "foundations", "nutrition-dietetics", "informatics", "emergency-disaster", "quality-safety", "management-teaching", "home-health", "reproductive-health", "advanced-clinical", "mental-health", "microbiology-infection", "health-economics"] as const;
export type Course = typeof COURSES[number];

// Legacy source labels are accepted at the boundary, with one canonical course everywhere else.
export function canonicalCourse(course:string):string {return course==='maternal-child'?'reproductive-health':course;}
export function mergeCourseCounts(counts:Record<string,number>):Record<string,number> {
 const merged:Record<string,number>={};for(const [course,n] of Object.entries(counts)){const key=canonicalCourse(course);merged[key]=(merged[key]||0)+Number(n);}return merged;
}

const COURSE_LABELS:Record<string,string>={
  'anatomy-physiology':'Anatomy & Physiology',
  'pharmacology':'Pharmacology & Therapeutics',
  'research-statistics':'Nursing Research & Biostatistics',
  'medical-surgical':'Medical-Surgical Nursing',
  'community-health':'Community Health Nursing',
  'primary-health-care':'Primary Health Care',
  'foundations':'Foundations of Nursing',
  'nutrition-dietetics':'Nutrition & Dietetics',
  'informatics':'Nursing Informatics',
  'emergency-disaster':'Emergency & Disaster Nursing',
  'quality-safety':'Quality Assurance & Patient Safety',
  'management-teaching':'Nursing Management & Education',
  'home-health':'Home Health Nursing',
  'reproductive-health':'Reproductive, Maternal & Child Health',
  'advanced-clinical':'Advanced Clinical Practice',
  'mental-health':'Mental Health & Psychiatric Nursing',
  'microbiology-infection':'Microbiology & Infection Control',
  'health-economics':'Health Economics',
};

export function courseLabel(course:string):string {
  const key=canonicalCourse(course);
  return COURSE_LABELS[key]||key.replace(/-/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
}
