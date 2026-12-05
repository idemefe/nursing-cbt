import { NextResponse } from 'next/server';
import { database,databaseConfigured } from '@/lib/server/db';

export const dynamic='force-dynamic';

export async function GET(){
  if(!databaseConfigured()){
    return NextResponse.json({ok:false,db:'unconfigured'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
  try{
    await database().query('select 1');
    return NextResponse.json(
      {ok:true,db:'connected',ts:new Date().toISOString()},
      {status:200,headers:{'Cache-Control':'no-store'}}
    );
  }catch{
    return NextResponse.json({ok:false,db:'unreachable'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
}
