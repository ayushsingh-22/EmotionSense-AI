import { shouldTriggerEmergencyAlert } from './safetyHelper.js';
import { sendEmergencyAlert, skipped } from './emergencyEmail.js';
import { logSafetyAlert } from '../storage-service/index.js';
import prisma from '../lib/prisma.js';
import config from '../config/index.js';
import logger from './logger.js';

// Hold flagged replies until the complete output can be checked, including
// contacts split across stream chunks. Do the same check after translation.
export function safeReply(text, showSupport) {
  if (!showSupport) return text;
  if (!text?.trim() || /\p{N}|helpline|hotline|crisis line|aasra|icall|vandrevala|tele[ -]?manas|samaritans|lifeline|(?:zero|one|two|three|four|five|six|seven|eight|nine)(?:[ -]+(?:zero|one|two|three|four|five|six|seven|eight|nine)){2}/iu.test(text)) {
    return 'Please reach out using the support options shown above.';
  }
  return text;
}

export async function evaluateAlert(userId, emotion, text, riskLevel) {
  if (!riskLevel) return skipped('NO_RISK');
  let contact, sent = false;
  try {
    contact = await prisma.emergencyContact.findUnique({
      where: { userId },
      select: { id: true, notifyEnabled: true, contactEmail: true, user: { select: { fullName: true } } }
    });
    if (!config.safety.enableEmergencyAlerts) skipped('ALERTS_DISABLED');
    else if (!shouldTriggerEmergencyAlert(emotion, riskLevel)) skipped('BELOW_THRESHOLD');
    else if (!contact) skipped('CONTACT_MISSING');
    else if (!contact.notifyEnabled) skipped('NOTIFY_DISABLED');
    else if (!contact.contactEmail) skipped('CONTACT_ADDRESS_MISSING');
    else sent = await sendEmergencyAlert({ id: userId, full_name: contact.user.fullName },
      { contact_email: contact.contactEmail });
  } catch {
    skipped(contact ? 'DISPATCH_FAILED' : 'CONTACT_LOOKUP_FAILED');
  }
  if (!await logSafetyAlert(userId, emotion, text, contact?.id ?? null, sent)) {
    logger.error({ event: 'emergency audit failed' });
  }
  return sent;
}
