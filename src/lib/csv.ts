// RFC4180 quoting, including embedded newlines and escaped double quotes.
export function parseCsv(text:string):Record<string,string>[] {
  const rows:string[][]=[];let row:string[]=[],cell='',quoted=false;
  const input=text.replace(/^\uFEFF/,'');
  for(let i=0;i<input.length;i++){
    const ch=input[i];
    if(ch==='"'){
      if(quoted&&input[i+1]==='"'){cell+='"';i++;}
      else if(quoted)quoted=false;
      else if(cell==='')quoted=true;
      else throw new Error('Invalid CSV quoting');
    }else if(ch===','&&!quoted){row.push(cell);cell='';}
    else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&input[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v.trim()))rows.push(row);row=[];cell='';}
    else cell+=ch;
  }
  if(quoted)throw new Error('Unclosed CSV quote');
  if(cell||row.length){row.push(cell);rows.push(row);}
  const headers=rows.shift()?.map(x=>x.trim());if(!headers||new Set(headers).size!==headers.length)throw new Error('CSV headers required and must be unique');
  return rows.map(values=>{if(values.length!==headers.length)throw new Error('CSV column count mismatch');return Object.fromEntries(headers.map((h,i)=>[h,values[i]]));});
}
