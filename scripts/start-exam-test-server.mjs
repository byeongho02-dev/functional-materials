import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../server/exam/sqlite.mjs';
import { provisionUser, importBank } from '../server/exam/service.mjs';
import { createExamServer } from '../server/exam/server.mjs';
import {seedTestMfa,testMfaKey} from '../tests/exam/mfa-fixture.mjs';
import { testBank, testUsers } from '../tests/exam/fixture.mjs';

const temp=mkdtempSync(join(tmpdir(),'materials-exam-browser-'));
const db=openDatabase(join(temp,'exam.sqlite'));
await importBank(db,testBank);
for(const user of testUsers){const id=await provisionUser(db,user);if(user.role==='professor')await seedTestMfa(db,id,['BROWSER','MOBANDUI','MOBIPHUI','MOBANDAP','MOBIPHAP']);}
await provisionUser(db,{loginId:'first-admin-test',password:'FirstAdminTest!2026',name:'최초 관리자',classId:'class-a',role:'admin',mustChangePassword:false});
await provisionUser(db,{loginId:'roster-browser',password:'RosterBrowser!2026',name:'홍길동',studentCode:'TEST-ROSTER',classId:'class-a',role:'student',mustChangePassword:true});
const server=createExamServer(db,{review:true,rosterClassId:'class-a',mfaEncryptionKey:testMfaKey,studentAuthMode:'accounts',allowReviewRestart:true});
server.listen(4182,'127.0.0.1',()=>console.log('Exam browser fixture ready on 4182'));
const stop=()=>server.close(()=>{db.close();rmSync(temp,{recursive:true,force:true});process.exit(0);});
process.on('SIGTERM',stop);process.on('SIGINT',stop);
