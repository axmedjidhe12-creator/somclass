// The check after a release (specification 14.2, step 4): the API answers, the
// demo school signs in, its dashboard opens, and a payment is recorded, its
// receipt read and the payment cancelled again.
//
//   npm run smoke                            the API of this server
//   npm run smoke -- https://api.somclass.com
//
// It signs in as "maamule" of the school DEMO (npm run db:demo) with
// SMOKE_PASSWORD. Without SMOKE_PASSWORD it only asks /api/health. It never
// signs in to another school: each check leaves a cancelled receipt behind.
const { randomUUID } = require('crypto');
const { env } = require('../config/env');
const { alert } = require('../utils/alert');

const SCHOOL = 'DEMO';
const base = (process.argv[2] ?? `http://127.0.0.1:${env.PORT}`).replace(/\/$/, '');

async function main() {
  let token;
  const call = async (method, path, body) => {
    const res = await fetch(`${base}/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Origin: env.CORS_ORIGIN[0],
        'X-Requested-With': 'XMLHttpRequest',
        ...(method === 'POST' && { 'Idempotency-Key': randomUUID() }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${data.code ?? ''}`.trim());
    return data;
  };
  const step = async (name, work) => {
    const began = Date.now();
    const result = await work();
    console.log(`ok  ${name} (${Date.now() - began} ms)`);
    return result;
  };

  const health = await step('the API answers', () => call('GET', '/health'));
  console.log(`    release ${health.release ?? 'unknown'}`);
  if (!env.SMOKE_PASSWORD) {
    console.log('SMOKE_PASSWORD is not set: only /api/health was checked.');
    return;
  }

  ({ accessToken: token } = await step(`sign in to ${SCHOOL}`, () =>
    call('POST', '/auth/login', { schoolCode: SCHOOL, identifier: 'maamule', password: env.SMOKE_PASSWORD })
  ));
  await step('the dashboard', () => call('GET', '/dashboard/overview'));
  const { data: [student] = [] } = await call('GET', '/students?limit=1');
  if (!student) throw new Error(`${SCHOOL} has no students: npm run db:demo makes them`);
  const payment = await step('record a payment', () =>
    call('POST', '/fees/payments', { student_id: student.id, amount: '1', method: 'cash', note: 'Release check' })
  );
  await step(`its receipt ${payment.receipt_no}`, () => call('GET', `/fees/payments/${payment.id}/receipt`));
  await step('cancel it again', () =>
    call('POST', `/fees/payments/${payment.id}/cancel`, { reason: 'Release check: recorded and cancelled at once' })
  );
}

main().then(
  () => console.log('The release works.'),
  async (err) => {
    console.error(`NOT WORKING: ${err.message}`);
    await alert(`Release check failed: ${err.message}`);
    process.exitCode = 1;
  }
);
