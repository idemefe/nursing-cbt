import { handle } from '@/lib/server/http';
import { listCbts } from '@/lib/server/attempts';
export const dynamic='force-dynamic';
export const GET=()=>handle(async()=>({cbts:await listCbts()}));
