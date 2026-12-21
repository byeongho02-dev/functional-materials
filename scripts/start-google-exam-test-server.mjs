// Local synthetic provider fixture; never used by the application or private Site build.
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../server/exam/sqlite.mjs';
import {createExamServer} from '../server/exam/server.mjs';
import {importBank,provisionUser} from '../server/exam/service.mjs';
import {testBank,testUsers} from '../tests/exam/fixture.mjs';
import {seedTestMfa,testMfaKey} from '../tests/exam/mfa-fixture.mjs';
import {googleFixture,googleTestClientId} from '../tests/exam/google-fixture.mjs';
import {operatingExamOptions} from '../server/exam/operating-policy.mjs';
const folder=mkdtempSync(join(tmpdir(),'materials-google-browser-')),db=openDatabase(join(folder,'exam.sqlite'));
await importBank(db,testBank);const admin=await provisionUser(db,testUsers[2]);await seedTestMfa(db,admin,['GOOGLECH','GOOGLEWK','MOBGCH','MOBGWK','LIVEGCH','LIVEGWK']);
await provisionUser(db,testUsers[0]);
await provisionUser(db,{loginId:'other-admin-test',password:'OtherAdministrator!2026',name:'다른 관리자 역할',classId:'class-a',role:'admin',mustChangePassword:false});
await db.prepare('INSERT INTO exam_google_settings(class_id,google_client_id,updated_at,updated_by) VALUES(?,?,?,?)').bind('class-a',googleTestClientId,Date.now(),admin).run();
const proof=await googleFixture(),server=createExamServer(db,operatingExamOptions({rosterClassId:'class-a',googleVerifier:proof.verify,ownerAdminId:admin,mfaEncryptionKey:testMfaKey},{entry:'google',attempts:'limited'}));
const application=server.listeners('request')[0];server.removeAllListeners('request');
server.on('request',async(req,res)=>{
  if(req.url==='/__test__/google-token'&&req.method==='POST'){
    let raw='';for await(const chunk of req)raw+=chunk;
    try{const {nonce,claims}=JSON.parse(raw);res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({credential:await proof.sign(nonce,claims)}));}catch{res.writeHead(400);res.end('{}');}return;
  }
  application(req,res);
});
server.listen(4186,'127.0.0.1',()=>console.log('Synthetic Google exam fixture ready on 4186'));
const stop=()=>server.close(()=>{db.close();rmSync(folder,{recursive:true,force:true});process.exit(0);});process.on('SIGTERM',stop);process.on('SIGINT',stop);
