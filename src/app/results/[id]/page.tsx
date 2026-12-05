import Results from '@/components/Results';
export const dynamic='force-dynamic';
export default async function ResultsPage({params}:{params:Promise<{id:string}>}){const {id}=await params;return <Results id={id}/>;}
