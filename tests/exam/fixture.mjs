import { THEMES } from '../../server/exam/domain.mjs';
// Synthetic fixtures only. These are not the private materials exam or its answer key.
export const testBank = { version: 'test-v1', questions: Array.from({ length: 15 }, (_, i) => ({
  id: `test-${i}`, theme: THEMES[i % 6][0], level: i < 10 ? 'beginner' : 'intermediate',
  concept: `검증 개념 ${i}`, prompt: `검증용 문항 ${i + 1}: 서버가 전달한 보기 중 하나를 선택하세요.`,
  options: Array.from({ length: 4 }, (_, j) => ({ id: `option-${j}`, text: `검증용 보기 ${j + 1}` })),
  correctId: `option-${i % 4}`, feedback: Object.fromEntries(Array.from({ length: 4 }, (_, j) => [`option-${j}`, `검증용 보기 ${j + 1}의 피드백`])),
  explanation: `검증용 해설 ${i}`, sources: ['synthetic test fixture; not teaching content'],
})) };
export const testUsers = [
  { loginId: 'student-test', password: 'StudentTest!2026', name: '검증 학생', studentCode: 'TEST-01', classId: 'class-a', role: 'student', mustChangePassword: false },
  { loginId: 'other-test', password: 'OtherTestPwd!2026', name: '다른 학생', studentCode: 'TEST-02', classId: 'class-b', role: 'student', mustChangePassword: false },
  { loginId: 'professor-test', password: 'TeacherTest!2026', name: '검증 교수', classId: 'class-a', role: 'professor', mustChangePassword: false },
];
