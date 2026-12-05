export const COURSES = ["anatomy-physiology", "pharmacology", "research-statistics", "medical-surgical", "community-health", "primary-health-care", "foundations", "nutrition-dietetics", "informatics", "emergency-disaster", "quality-safety", "management-teaching", "home-health", "reproductive-health", "advanced-clinical", "mental-health", "microbiology-infection", "health-economics"] as const;
export type Course = typeof COURSES[number];

// Legacy source labels are accepted at the boundary, with one canonical course everywhere else.
export function canonicalCourse(course:string):string {return course==='maternal-child'?'reproductive-health':course;}
export function mergeCourseCounts(counts:Record<string,number>):Record<string,number> {
 const merged:Record<string,number>={};for(const [course,n] of Object.entries(counts)){const key=canonicalCourse(course);merged[key]=(merged[key]||0)+Number(n);}return merged;
}
