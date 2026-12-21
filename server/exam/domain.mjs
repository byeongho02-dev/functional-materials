export const THEMES = [
  ['fundamentals', '재료과학 기초와 금속재료'], ['biomaterials', '생체재료'],
  ['sma', '형상기억합금'], ['hydrogen', '수소저장합금'],
  ['nano', '전자기 기능성 재료'], ['mof', 'MOF · 금속–유기 골격체'],
];

export function validateBank(bank) {
  if (!bank || typeof bank.version !== 'string' || !bank.version || !Array.isArray(bank.questions) || bank.questions.length !== 15) throw new Error('문제은행에는 버전과 15문항이 필요합니다.');
  const ids = new Set();
  const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(id) && !['__proto__','prototype','constructor'].includes(id);
  for (const q of bank.questions) {
    if (!validId(q.id) || ids.has(q.id) || !THEMES.some(([id]) => id === q.theme) || !['beginner', 'intermediate'].includes(q.level)) throw new Error('문항 ID·테마·난이도를 확인하세요.');
    ids.add(q.id);
    if (![q.prompt, q.concept, q.explanation].every(v => typeof v === 'string' && v.trim()) || !Array.isArray(q.options) || q.options.length !== 4) throw new Error('질문·개념·해설과 보기 4개가 필요합니다.');
    const optionIds = new Set(q.options.map(o => o.id));
    if (optionIds.size !== 4 || !validId(q.correctId) || !optionIds.has(q.correctId) || !q.options.every(o => validId(o.id) && typeof o.text === 'string' && o.text.trim() && typeof q.feedback?.[o.id] === 'string' && q.feedback[o.id].trim())) throw new Error('보기 ID·정답·보기별 해설을 확인하세요.');
    if (!Array.isArray(q.sources) || !q.sources.length || !q.sources.every(s => typeof s === 'string' && s.trim())) throw new Error('검토 근거를 기록하세요.');
  }
  if (!THEMES.every(([id]) => bank.questions.some(q => q.theme === id))) throw new Error('6개 테마가 모두 포함되어야 합니다.');
  return bank;
}

export function shuffle(values) {
  const out = [...values];
  for (let i = out.length - 1; i > 0; i--) {
    // Rejection sampling avoids modulo bias; ordering never changes the question set.
    const max = 0x100000000 - (0x100000000 % (i + 1));
    let value;
    do { value = crypto.getRandomValues(new Uint32Array(1))[0]; } while (value >= max);
    const j = value % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function snapshotBank(bank) {
  return { version: bank.version, questions: shuffle(bank.questions).map(q => ({ ...q, options: shuffle(q.options) })) };
}

export function publicAttempt(row) {
  const bank = JSON.parse(row.bank_json);
  return {
    id: row.id, version: row.version, status: row.status, reason: row.reason,
    participant: row.participant_json ? JSON.parse(row.participant_json) : null, identityConfirmedAt: row.identity_confirmed_at ?? null,
    revision: row.revision, startedAt: row.started_at, closedAt: row.closed_at,
    departureCount: row.departure_count, departureLimit: row.departure_limit,
    answers: JSON.parse(row.answers_json),
    questions: bank.questions.map(({ id, theme, level, prompt, options }) => ({ id, theme, level, prompt, options })),
  };
}

export function grade(row) {
  if (row.status === 'active') throw new Error('진행 중인 시험은 채점 결과를 공개하지 않습니다.');
  const bank = JSON.parse(row.bank_json), answers = JSON.parse(row.answers_json);
  const questions = bank.questions.map(q => {
    const selectedId = answers[q.id] ?? null;
    return { id: q.id, theme: q.theme, concept: q.concept, prompt: q.prompt, options: q.options,
      selectedId, correctId: q.correctId, correct: selectedId === q.correctId,
      feedback: selectedId === null ? '답을 선택하지 않은 문항입니다.' : q.feedback[selectedId], explanation: q.explanation };
  });
  const correct = questions.filter(q => q.correct).length;
  const unanswered = questions.filter(q => q.selectedId === null).length;
  return { id: row.id, version: row.version, status: row.status, reason: row.reason,
    participant: row.participant_json ? JSON.parse(row.participant_json) : null, identityConfirmedAt: row.identity_confirmed_at ?? null,
    startedAt: row.started_at, closedAt: row.closed_at, departureCount: row.departure_count,
    total: questions.length, correct, incorrect: questions.length - correct - unanswered, unanswered,
    score: Math.round(correct * 1000 / questions.length) / 10,
    themes: THEMES.map(([id, name]) => {
      const items = questions.filter(q => q.theme === id);
      return { id, name, total: items.length, correct: items.filter(q => q.correct).length };
    }), questions };
}

const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const unhex = str => Uint8Array.from(str.match(/../g) || [], h => parseInt(h, 16));
export const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export async function digest(value) { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))); }
export async function passwordHash(password, salt, iterations = 600000) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: unhex(salt), iterations, hash: 'SHA-256' }, key, 256)));
}
export function equalHash(a, b) {
  if (typeof a !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
