/**
 * ZoomService — handles Zoom OAuth, token management, and meeting metadata retrieval.
 * Also validates and processes incoming Zoom Webhooks.
 */
const axios = require('axios');
const crypto = require('crypto');

const ZOOM_CLIENT_ID = process.env.ZOOM_CLIENT_ID || '';
const ZOOM_CLIENT_SECRET = process.env.ZOOM_CLIENT_SECRET || '';
const ZOOM_REDIRECT_URI = process.env.ZOOM_REDIRECT_URI || 'http://localhost:5001/api/zoom/callback';
const ZOOM_WEBHOOK_SECRET = process.env.ZOOM_WEBHOOK_SECRET || '';

// In-memory token store — replace with DB persistence in production
const tokenStore = new Map(); // userId -> { accessToken, refreshToken, expiresAt }

const getOAuthUrl = () => {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: ZOOM_CLIENT_ID,
    redirect_uri: ZOOM_REDIRECT_URI,
  });
  return `https://zoom.us/oauth/authorize?${params.toString()}`;
};

const exchangeCodeForTokens = async (code) => {
  const credentials = Buffer.from(`${ZOOM_CLIENT_ID}:${ZOOM_CLIENT_SECRET}`).toString('base64');
  const res = await axios.post('https://zoom.us/oauth/token', null, {
    params: { grant_type: 'authorization_code', code, redirect_uri: ZOOM_REDIRECT_URI },
    headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  return res.data;
};

const refreshAccessToken = async (refreshToken) => {
  const credentials = Buffer.from(`${ZOOM_CLIENT_ID}:${ZOOM_CLIENT_SECRET}`).toString('base64');
  const res = await axios.post('https://zoom.us/oauth/token', null, {
    params: { grant_type: 'refresh_token', refresh_token: refreshToken },
    headers: { Authorization: `Basic ${credentials}` },
  });
  return res.data;
};

const storeTokens = (userId, tokenData) => {
  tokenStore.set(String(userId), {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token,
    expiresAt: Date.now() + (tokenData.expires_in - 60) * 1000,
  });
};

const getValidAccessToken = async (userId) => {
  const stored = tokenStore.get(String(userId));
  if (!stored) throw new Error('User not authenticated with Zoom. Please authorize first.');
  if (Date.now() >= stored.expiresAt) {
    const refreshed = await refreshAccessToken(stored.refreshToken);
    storeTokens(userId, refreshed);
    return refreshed.access_token;
  }
  return stored.accessToken;
};

const getMeetingInfo = async (zoomMeetingId, accessToken) => {
  const res = await axios.get(`https://api.zoom.us/v2/meetings/${zoomMeetingId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return res.data;
};

const getMeetingParticipants = async (zoomMeetingId, accessToken) => {
  try {
    const res = await axios.get(`https://api.zoom.us/v2/metrics/meetings/${zoomMeetingId}/participants`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      params: { type: 'live', page_size: 300 },
    });
    return res.data.participants || [];
  } catch (err) {
    console.warn('[ZoomService] Could not fetch live participants:', err.message);
    return [];
  }
};

/**
 * Validates a Zoom webhook request using HMAC SHA-256 signature.
 * Returns true if valid.
 */
const validateWebhook = (req) => {
  if (!ZOOM_WEBHOOK_SECRET) return true; // Skip if no secret configured

  const message = `v0:${req.headers['x-zm-request-timestamp']}:${JSON.stringify(req.body)}`;
  const expectedSig = 'v0=' + crypto.createHmac('sha256', ZOOM_WEBHOOK_SECRET).update(message).digest('hex');
  return req.headers['x-zm-signature'] === expectedSig;
};

/**
 * Parse Zoom webhook payload and return a normalized event.
 */
const parseWebhookEvent = (body) => {
  const eventType = body.event;
  const payload = body.payload;
  return { eventType, payload, meetingId: payload?.object?.id, participant: payload?.object?.participant };
};

// Generate a server-side JWT for Zoom Meeting SDK (if SDK credentials are set)
const generateSDKJwt = (meetingNumber, role = 0) => {
  const sdkKey = process.env.ZOOM_SDK_KEY || '';
  const sdkSecret = process.env.ZOOM_SDK_SECRET || '';
  if (!sdkKey || !sdkSecret) return null;

  const iat = Math.round(Date.now() / 1000) - 30;
  const exp = iat + 60 * 60 * 2; // 2 hours

  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ appKey: sdkKey, sdkKey, mn: meetingNumber, role, iat, exp, tokenExp: exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', sdkSecret).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${sig}`;
};

module.exports = {
  getOAuthUrl,
  exchangeCodeForTokens,
  storeTokens,
  getValidAccessToken,
  getMeetingInfo,
  getMeetingParticipants,
  validateWebhook,
  parseWebhookEvent,
  generateSDKJwt,
};
