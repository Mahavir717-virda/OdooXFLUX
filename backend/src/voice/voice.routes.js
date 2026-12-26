import express, { Router } from 'express';
import twilio from 'twilio';
import { handleCallStatus, handleIncomingCall } from './voice.controller.js';

const router = Router();

// Basic in-memory rate limiter for Twilio voice webhooks
const rateWindowMs = 60 * 1000;
const maxRequestsPerMinute = 120;
const requestLog = new Map();

function voiceRateLimit(req, res, next) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const timestamps = (requestLog.get(key) || []).filter((ts) => now - ts < rateWindowMs);
  if (timestamps.length >= maxRequestsPerMinute) {
    return res.status(429).send('Too many requests');
  }
  timestamps.push(now);
  requestLog.set(key, timestamps);
  return next();
}

function validateTwilioSignature(req, res, next) {
  if (process.env.NODE_ENV === 'test') {
    return next();
  }

  const authToken = process.env.TWILIO_AUTH_TOKEN;
  if (!authToken) {
    console.error('[Voice] TWILIO_AUTH_TOKEN is missing; rejecting webhook.');
    return res.status(503).send('Voice service not configured');
  }

  const signature = req.get('x-twilio-signature');
  if (!signature) {
    return res.status(403).send('Missing Twilio signature');
  }

  const baseUrl = process.env.PUBLIC_BASE_URL
    ? process.env.PUBLIC_BASE_URL.replace(/\/+$/, '')
    : `${req.get('x-forwarded-proto') || req.protocol}://${req.get('host')}`;
  const fullUrl = `${baseUrl}${req.originalUrl}`;

  const isValid = twilio.validateRequest(authToken, signature, fullUrl, req.body || {});
  if (!isValid) {
    return res.status(403).send('Invalid Twilio signature');
  }
  return next();
}

router.use(express.urlencoded({ extended: false }));
router.use(voiceRateLimit);
router.use(validateTwilioSignature);

router.post('/incoming', handleIncomingCall);
router.post('/status', handleCallStatus);

export default router;
