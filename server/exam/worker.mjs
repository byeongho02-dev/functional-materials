import { handleExam } from './service.mjs';
import {operatingExamOptions} from './operating-policy.mjs';
import {examClientAddress} from './gateway-address.mjs';

// Optional same-origin Worker API. Supply a migrated D1 binding; this file does not deploy itself.
export default {
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/exam')) return new Response('Not found', { status: 404 });
    return handleExam(request, operatingExamOptions({ db: env.DB, secureCookies: true,
      departureLimit: 3, setupToken: env.EXAM_SETUP_TOKEN, rosterClassId: env.EXAM_CLASS_ID || env.EXAM_ROSTER_CLASS_ID || null,
      mfaEncryptionKey:env.EXAM_MFA_ENCRYPTION_KEY,googleClientId:env.EXAM_GOOGLE_CLIENT_ID,ownerAdminId:env.EXAM_OWNER_ADMIN_ID,clientAddress:await examClientAddress(request,env.EXAM_GATEWAY_TOKEN) }));
  },
};
