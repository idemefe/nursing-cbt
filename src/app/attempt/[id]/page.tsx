import Attempt from '@/components/Attempt';
export const dynamic='force-dynamic';
export default async function AttemptPage({params}:{params:Promise<{id:string}>}){const {id}=await params;return <Attempt id={id}/>;}
