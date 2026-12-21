// Ephemeral synthetic bank and accounts; never used in the published backend.
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../server/exam/sqlite.mjs';
import {createExamServer} from '../server/exam/server.mjs';
import {importBank,provisionUser} from '../server/exam/service.mjs';
import {operatingExamOptions} from '../server/exam/operating-policy.mjs';
import {poolBank} from '../tests/exam/pool-fixture.mjs';
import {testUsers} from '../tests/exam/fixture.mjs';
import {seedTestMfa,testMfaKey} from '../tests/exam/mfa-fixture.mjs';
const folder=mkdtempSync(join(tmpdir(),'materials-random-exam-')),db=openDatabase(join(folder,'exam.sqlite'));
await importBank(db,poolBank);const owner=await provisionUser(db,testUsers[2]);await seedTestMfa(db,owner,['POOLCH','POOLWK']);
const server=createExamServer(db,operatingExamOptions({rosterClassId:'class-a',ownerAdminId:owner,mfaEncryptionKey:testMfaKey}));
server.listen(4188,'127.0.0.1',()=>console.log('Random exam fixture ready on 4188'));
const stop=()=>server.close(()=>{db.close();rmSync(folder,{recursive:true,force:true});process.exit(0);});process.on('SIGTERM',stop);process.on('SIGINT',stop);
