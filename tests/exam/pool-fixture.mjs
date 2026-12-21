import {THEMES} from '../../server/exam/domain.mjs';
// Synthetic content only. Actual exam questions and keys stay in the private backend.
export const poolBank={version:'synthetic-pool-v3',questions:THEMES.flatMap(([theme],t)=>Array.from({length:t%2?17:18},(_,i)=>({
 id:'pool-test-'+theme+'-'+i,theme,level:i<12?'beginner':'intermediate',
 concept:'합성 검증 개념 '+i,prompt:'합성 추첨 검증 문항 '+theme+' '+i,
 options:Array.from({length:4},(_,n)=>({id:'o-'+n,text:'합성 보기 '+n})),correctId:'o-'+((i+t)%4),
 feedback:Object.fromEntries(Array.from({length:4},(_,n)=>['o-'+n,'합성 보기별 피드백 '+n])),
 explanation:'합성 검증 해설 '+i,sources:['synthetic fixture; not teaching content']
})))};
