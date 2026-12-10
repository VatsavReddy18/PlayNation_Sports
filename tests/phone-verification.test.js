import { createTwilioVerifyAdapter } from '../src/services/phoneVerification.js';

const credentials = {
  TWILIO_ACCOUNT_SID: 'AC-test',
  TWILIO_AUTH_TOKEN: 'test-secret',
  TWILIO_VERIFY_SERVICE_SID: 'VA-test'
};

describe('Twilio Verify adapter', () => {
  test('sends an SMS verification and checks the code through Verify', async () => {
    const requests = [];
    const adapter = createTwilioVerifyAdapter({
      env: credentials,
      fetchImpl: async (url, options) => {
        requests.push({ url, options });
        return { ok: true, json: async () => requests.length === 1
          ? { sid: 'VE-test', status: 'pending' }
          : { status: 'approved' } };
      }
    });

    expect(adapter.configured).toBe(true);
    await expect(adapter.send({ to: '+919876543210' })).resolves.toEqual({ reference: 'VE-test', status: 'pending' });
    await expect(adapter.check({ to: '+919876543210', code: '123456' })).resolves.toEqual({ approved: true, status: 'approved' });
    expect(requests.map(item => item.url)).toEqual([
      'https://verify.twilio.com/v2/Services/VA-test/Verifications',
      'https://verify.twilio.com/v2/Services/VA-test/VerificationCheck'
    ]);
    expect(requests[0].options.body.toString()).toContain('To=%2B919876543210');
    expect(requests[1].options.body.toString()).toContain('Code=123456');
    expect(requests[0].options.headers.Authorization).toMatch(/^Basic /);
  });

  test('fails closed without provider configuration and hides provider error detail', async () => {
    const unavailable = createTwilioVerifyAdapter({ env: {}, fetchImpl: async () => { throw new Error('should not fetch'); } });
    expect(unavailable.configured).toBe(false);
    await expect(unavailable.send({ to: '+12125550100' })).rejects.toMatchObject({ status: 503, code: 'PHONE_PROVIDER_UNAVAILABLE' });

    const rejected = createTwilioVerifyAdapter({
      env: credentials,
      fetchImpl: async () => ({ ok: false, json: async () => ({ message: 'secret provider internals' }) })
    });
    await expect(rejected.check({ to: '+12125550100', code: '123456' })).rejects.toMatchObject({ message: 'Phone verification is temporarily unavailable.' });
  });
});
