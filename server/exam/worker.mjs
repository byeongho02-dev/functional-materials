import { handleExam } from './service.mjs';

// Optional same-origin Worker API. Supply a migrated D1 binding; this file does not deploy itself.
export default {
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/exam')) return new Response('Not found', { status: 404 });
    return handleExam(request, { db: env.DB, review: env.EXAM_MODE !== 'production', secureCookies: true,
      departureLimit: 3, setupToken: env.EXAM_SETUP_TOKEN, rosterClassId: env.EXAM_CLASS_ID || env.EXAM_ROSTER_CLASS_ID || null,
      allowReviewRestart: env.EXAM_ALLOW_REVIEW_RESTART === '1',mfaEncryptionKey:env.EXAM_MFA_ENCRYPTION_KEY,googleClientId:env.EXAM_GOOGLE_CLIENT_ID,studentAuthMode:env.EXAM_STUDENT_AUTH_MODE,ownerAdminId:env.EXAM_OWNER_ADMIN_ID,restrictAdministrator:true,clientAddress:request.headers.get('CF-Connecting-IP') });
  },
};
