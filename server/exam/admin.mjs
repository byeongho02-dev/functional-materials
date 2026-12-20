import { readFile } from 'node:fs/promises';
import { openDatabase } from './sqlite.mjs';
import { privateDatabasePath } from './server.mjs';
import { importBank, provisionUser } from './service.mjs';
import { randomToken, passwordHash } from './domain.mjs';

const db = openDatabase(privateDatabasePath());
try {
  const command = process.argv[2];
  if (command === 'import-bank' && process.argv[3]) {
    await importBank(db, JSON.parse(await readFile(process.argv[3], 'utf8')));
    console.log('문제은행의 새 버전을 등록했습니다.');
  } else if (command === 'add-user') {
    let input = ''; for await (const chunk of process.stdin) input += chunk;
    const id = await provisionUser(db, JSON.parse(input)); console.log(`계정을 만들었습니다: ${id}`);
  } else if (command === 'reset-password') {
    let input = ''; for await (const chunk of process.stdin) input += chunk;
    const { loginId, newPassword } = JSON.parse(input);
    if (typeof newPassword !== 'string' || newPassword.length < 12 || newPassword.length > 128) throw new Error('새 비밀번호를 12~128자로 지정하세요.');
    const user = await db.prepare('SELECT id FROM exam_users WHERE login_id=?').bind(loginId).first();
    if (!user) throw new Error('계정을 찾을 수 없습니다.');
    const salt = randomToken();
    await db.batch([
      db.prepare('UPDATE exam_users SET salt=?,password_hash=?,password_iterations=600000,must_change=1,password_expires_at=? WHERE id=?').bind(salt, await passwordHash(newPassword, salt), Date.now()+7*24*60*60*1000, user.id),
      db.prepare('DELETE FROM exam_sessions WHERE user_id=?').bind(user.id),
    ]); console.log('비밀번호를 재설정하고 기존 로그인을 종료했습니다.');
  } else throw new Error('사용법: admin.mjs import-bank <비공개 JSON 경로> | add-user < 계정정보.json | reset-password < 재설정정보.json');
} catch (err) { console.error(err.message); process.exitCode = 1; }
finally { db.close(); }
