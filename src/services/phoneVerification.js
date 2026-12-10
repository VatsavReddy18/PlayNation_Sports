export function createTwilioVerifyAdapter({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const { TWILIO_ACCOUNT_SID: accountSid, TWILIO_AUTH_TOKEN: authToken, TWILIO_VERIFY_SERVICE_SID: serviceSid } = env;
  const configured = Boolean(accountSid && authToken && serviceSid && fetchImpl);

  async function post(action, values) {
    if (!configured) {
      throw Object.assign(new Error('Phone verification is not configured.'), { status: 503, code: 'PHONE_PROVIDER_UNAVAILABLE' });
    }
    const endpoint = `https://verify.twilio.com/v2/Services/${encodeURIComponent(serviceSid)}/${action}`;
    let response;
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json'
        },
        body: new URLSearchParams(values)
      });
    } catch {
      throw Object.assign(new Error('Phone verification is temporarily unavailable.'), { status: 503, code: 'PHONE_PROVIDER_UNAVAILABLE' });
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw Object.assign(new Error('Phone verification is temporarily unavailable.'), { status: 503, code: 'PHONE_PROVIDER_UNAVAILABLE' });
    }
    return result;
  }

  return {
    configured,
    async send({ to }) {
      const result = await post('Verifications', { To: to, Channel: 'sms' });
      if (!result.sid || result.status !== 'pending') {
        throw Object.assign(new Error('Phone verification could not be started.'), { status: 503, code: 'PHONE_PROVIDER_UNAVAILABLE' });
      }
      return { reference: result.sid, status: result.status };
    },
    async check({ to, code }) {
      const result = await post('VerificationCheck', { To: to, Code: code });
      return { approved: result.status === 'approved', status: result.status };
    }
  };
}
