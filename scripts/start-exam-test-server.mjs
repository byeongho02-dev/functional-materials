import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase } from '../server/exam/sqlite.mjs';
import { provisionUser, importBank } from '../server/exam/service.mjs';
import { createExamServer } from '../server/exam/server.mjs';
import { testBank, testUsers } from '../tests/exam/fixture.mjs';

const temp=mkdtempSync(join(tmpdir(),'materials-exam-browser-'));
const db=openDatabase(join(temp,'exam.sqlite'));
await importBank(db,testBank);
for(const user of testUsers)await provisionUser(db,user);
const server=createExamServer(db,{review:true});
server.listen(4182,'127.0.0.1',()=>console.log('Exam browser fixture ready on 4182'));
const stop=()=>server.close(()=>{db.close();rmSync(temp,{recursive:true,force:true});process.exit(0);});
process.on('SIGTERM',stop);process.on('SIGINT',stop);
