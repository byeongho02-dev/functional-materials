// Ephemeral test database only; not included in the Site build.
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../server/exam/sqlite.mjs';
import {createExamServer} from '../server/exam/server.mjs';
import {importBank,provisionUser} from '../server/exam/service.mjs';
import {operatingExamOptions} from '../server/exam/operating-policy.mjs';
import {testBank,testUsers} from '../tests/exam/fixture.mjs';
import {seedTestMfa,testMfaKey} from '../tests/exam/mfa-fixture.mjs';
const folder=mkdtempSync(join(tmpdir(),'materials-registration-')),db=openDatabase(join(folder,'exam.sqlite'));
await importBank(db,testBank);const owner=await provisionUser(db,testUsers[2]);await seedTestMfa(db,owner,['REGCH','REGWK']);await provisionUser(db,testUsers[0]);
const server=createExamServer(db,operatingExamOptions({rosterClassId:'class-a',ownerAdminId:owner,mfaEncryptionKey:testMfaKey},{attempts:'limited'}));
server.listen(4187,'127.0.0.1',()=>console.log('Registration exam fixture ready on 4187'));
const stop=()=>server.close(()=>{db.close();rmSync(folder,{recursive:true,force:true});process.exit(0);});process.on('SIGTERM',stop);process.on('SIGINT',stop);
