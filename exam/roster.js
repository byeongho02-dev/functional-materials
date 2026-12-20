// Excel-compatible CSV parsing; only the ID/name columns are accepted.
export function parseRosterCSV(text){
  if(typeof text!=='string'||text.length>100000)throw new Error('CSV 파일은 100KB 이하로 준비해 주세요.');
  text=text.replace(/^\uFEFF/,'');const rows=[];let row=[],field='',quoted=false,closed=false;
  for(let i=0;i<text.length;i++){
    const char=text[i];
    if(quoted){if(char==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=char;continue;}
    if(char==='"'){if(field||closed)throw new Error('CSV 따옴표 형식을 확인해 주세요.');quoted=true;continue;}
    if(char===','||char==='\n'||char==='\r'){
      row.push(field);field='';closed=false;
      if(char!==','){if(row.some(value=>value.trim()))rows.push(row);row=[];if(char==='\r'&&text[i+1]==='\n')i++;}
    }else{if(closed&&!/\s/.test(char))throw new Error('CSV 따옴표 뒤의 내용을 확인해 주세요.');if(!closed)field+=char;}
  }
  if(quoted)throw new Error('CSV 따옴표가 닫히지 않았습니다.');
  row.push(field);if(row.some(value=>value.trim()))rows.push(row);
  if(rows.length<2||rows.length>101)throw new Error('제목 행과 1~100명의 응시자 정보를 넣어 주세요.');
  const headers=rows.shift().map(value=>value.trim().toLowerCase());
  const id=headers.findIndex(value=>['학번','학번/id','응시자id','응시자 id','studentcode','loginid','id'].includes(value));
  const name=headers.findIndex(value=>['이름','성명','name'].includes(value));
  if(headers.length!==2||id<0||name<0||id===name)throw new Error('CSV 첫 줄은 학번,이름으로 작성해 주세요.');
  const seen=new Set();
  return rows.map((values,index)=>{
    const studentCode=values[id]?.trim(),displayName=values[name]?.normalize('NFC').trim();
    if(values.length!==2||!studentCode||!/^[a-zA-Z0-9_-]{1,80}$/.test(studentCode)||!displayName||displayName.length>80||/[\u0000-\u001f\u007f]/.test(displayName))throw new Error(`${index+2}행의 ID 또는 이름을 확인해 주세요.`);
    if(seen.has(studentCode.toLowerCase()))throw new Error(`${index+2}행에 중복 ID가 있습니다.`);seen.add(studentCode.toLowerCase());
    return {studentCode,name:displayName};
  });
}
export function credentialsCSV(records){
  const cell=value=>{let text=String(value??'');if(/^[=+\-@\t\r]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
  return '\uFEFF'+[['학번/ID','이름','임시 비밀번호','만료 시각'],...records.map(row=>[row.studentCode||row.loginId,row.name,row.temporaryPassword,new Date(row.expiresAt).toISOString()])].map(row=>row.map(cell).join(',')).join('\r\n');
}
