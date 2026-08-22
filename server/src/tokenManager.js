import crypto from 'crypto';

/**
 * Generate a rotating token for a session based on secret key and time window
 * @param {string} sessionId
 * @param {string} secretKey
 * @param {number} intervalSeconds
 * @returns {object} { token, timeWindow, remainingSeconds, expiresAt }
 */
export function generateSessionToken(sessionId, secretKey, intervalSeconds = 8) {
  const now = Date.now();
  const timeWindow = Math.floor(now / (intervalSeconds * 1000));
  const remainingMs = (timeWindow + 1) * intervalSeconds * 1000 - now;
  const remainingSeconds = Math.max(1, Math.ceil(remainingMs / 1000));

  const hmac = crypto.createHmac('sha256', secretKey);
  hmac.update(`${sessionId}:${timeWindow}`);
  const hash = hmac.digest('hex').substring(0, 16);

  const token = `${sessionId}.${timeWindow}.${hash}`;

  return {
    token,
    timeWindow,
    remainingSeconds,
    intervalSeconds,
    expiresAt: now + remainingMs
  };
}

/**
 * Validate a student's scanned token
 * @param {string} rawToken
 * @param {string} expectedSessionId
 * @param {string} secretKey
 * @param {number} intervalSeconds
 * @returns {boolean}
 */
export function validateSessionToken(rawToken, expectedSessionId, secretKey, intervalSeconds = 8) {
  if (!rawToken || typeof rawToken !== 'string') return false;

  const parts = rawToken.split('.');
  if (parts.length !== 3) return false;

  const [tokenSessionId, tokenWindowStr, tokenHash] = parts;
  if (tokenSessionId !== expectedSessionId) return false;

  const tokenWindow = parseInt(tokenWindowStr, 10);
  if (isNaN(tokenWindow)) return false;

  const now = Date.now();
  const currentWindow = Math.floor(now / (intervalSeconds * 1000));

  // Allow current window OR 1 window in the past (grace period for network latency)
  const allowedWindows = [currentWindow, currentWindow - 1];

  if (!allowedWindows.includes(tokenWindow)) {
    return false;
  }

  // Verify HMAC hash
  const hmac = crypto.createHmac('sha256', secretKey);
  hmac.update(`${tokenSessionId}:${tokenWindow}`);
  const expectedHash = hmac.digest('hex').substring(0, 16);

  return tokenHash === expectedHash;
}
