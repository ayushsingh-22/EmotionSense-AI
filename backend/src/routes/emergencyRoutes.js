import safeLog from '../utils/logger.js';
/**
 * Emergency Contact Routes
 * Handles emergency contact management and setup
 */

import express from 'express';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  getEmergencyContact,
  createOrUpdateEmergencyContact,
  setEmergencyContactNotifications,
  deleteEmergencyContact,
  hasEmergencyContact
} from '../storage-service/index.js';
import { isEmailAlertsEnabled, getEmailConfigStatus } from '../utils/nodemailerHelper.js';
import { requireSelfParam, requireCronSecret } from '../middleware/auth.js';
import { validate, sensitiveWriteLimiter } from '../middleware/security.js';
import { emergencyContactBody } from '../middleware/schemas.js';

const router = express.Router();

// Any :userId path segment must equal the authenticated caller.
router.param('userId', requireSelfParam);
const contactWrite = [sensitiveWriteLimiter(), validate({ body: emergencyContactBody })];

router.put('/notifications', sensitiveWriteLimiter(), asyncHandler(async (req,res) => {
  if(typeof req.body?.notifyEnabled !== 'boolean') return res.status(400).json({success:false,error:'Invalid notification preference'});
  const contact=await setEmergencyContactNotifications(req.userId, req.body.notifyEnabled);
  if(!contact) return res.status(404).json({success:false,error:'No emergency contact found'});
  return res.json({success:true,data:contact});
}));

/**
 * POST /api/emergency/save
 * Save or create emergency contact for a user
 * 
 * Request body:
 * {
 *   "userId": "user-uuid",
 *   "contactName": "John Doe",
 *   "contactEmail": "john@example.com",
 *   "contactPhone": "+1234567890" (optional)
 * }
 */
router.post('/save', ...contactWrite, asyncHandler(async (req, res) => {
  const { userId, contactName, contactEmail, contactPhone, notifyEnabled } = req.body;

  // Validate required fields
  if (!userId) {
    return res.status(400).json({
      success: false,
      error: 'User ID is required'
    });
  }

  if (!contactName || typeof contactName !== 'string') {
    return res.status(400).json({
      success: false,
      error: 'Contact name is required and must be a string'
    });
  }

  if (!contactEmail || typeof contactEmail !== 'string') {
    return res.status(400).json({
      success: false,
      error: 'Contact email is required and must be a string'
    });
  }

  // Basic email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(contactEmail)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid email format'
    });
  }

  try {
    safeLog.log(`💾 Saving emergency contact for user: ${userId}`);

    const savedContact = await createOrUpdateEmergencyContact(
      userId,
      contactName.trim(),
      contactEmail.trim(),
      contactPhone ? contactPhone.trim() : null,
      notifyEnabled
    );

    return res.status(200).json({
      success: true,
      message: 'Emergency contact saved successfully',
      data: savedContact
    });
  } catch (error) {
    safeLog.error('Emergency operation failed');
    return res.status(500).json({
      success: false,
      error: 'Failed to save emergency contact',
    });
  }
}));

/**
 * GET /api/emergency/:userId
 * Fetch emergency contact for a user
 * 
 * Path params:
 * - userId: User UUID
 */
router.get('/:userId', asyncHandler(async (req, res) => {
  const { userId } = req.params;

  if (!userId) {
    return res.status(400).json({
      success: false,
      error: 'User ID is required'
    });
  }

  try {
    safeLog.log(`📋 Fetching emergency contact for user: ${userId}`);

    const contact = await getEmergencyContact(userId);

    if (!contact) {
      return res.status(404).json({
        success: false,
        error: 'No emergency contact found for this user'
      });
    }

    return res.status(200).json({
      success: true,
      data: contact
    });
  } catch (error) {
    // Handle missing emergency_contacts table
    if (error.message?.includes('emergency_contacts') || error.code === 'PGRST205') {
      safeLog.warn('⚠️ emergency_contacts table not found - returning 404');
      return res.status(404).json({
        success: false,
        error: 'No emergency contact found for this user'
      });
    }
    
    safeLog.error('Emergency operation failed');
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch emergency contact',
    });
  }
}));

/**
 * PUT /api/emergency/update
 * POST /api/emergency/update (alias for compatibility)
 * Update emergency contact information
 * 
 * Request body:
 * {
 *   "userId": "user-uuid",
 *   "contactName": "Jane Doe",
 *   "contactEmail": "jane@example.com",
 *   "contactPhone": "+1987654321" (optional)
 * }
 */
const updateHandler = asyncHandler(async (req, res) => {
  const { userId, contactName, contactEmail, contactPhone, notifyEnabled } = req.body;

  // Validate required fields
  if (!userId) {
    return res.status(400).json({
      success: false,
      error: 'User ID is required'
    });
  }

  if (!contactName || typeof contactName !== 'string') {
    return res.status(400).json({
      success: false,
      error: 'Contact name is required and must be a string'
    });
  }

  if (!contactEmail || typeof contactEmail !== 'string') {
    return res.status(400).json({
      success: false,
      error: 'Contact email is required and must be a string'
    });
  }

  // Basic email validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(contactEmail)) {
    return res.status(400).json({
      success: false,
      error: 'Invalid email format'
    });
  }

  try {
    safeLog.log(`✏️  Updating emergency contact for user: ${userId}`);

    const updatedContact = await createOrUpdateEmergencyContact(
      userId,
      contactName.trim(),
      contactEmail.trim(),
      contactPhone ? contactPhone.trim() : null,
      notifyEnabled
    );

    return res.status(200).json({
      success: true,
      message: 'Emergency contact updated successfully',
      data: updatedContact
    });
  } catch (error) {
    safeLog.error('Emergency operation failed');
    return res.status(500).json({
      success: false,
      error: 'Failed to update emergency contact',
    });
  }
});

// Support both PUT and POST for update (for backwards compatibility)
router.put('/update', ...contactWrite, updateHandler);
router.post('/update', ...contactWrite, updateHandler);

/**
 * GET /api/emergency/check/:userId
 * Check if user has an emergency contact
 * 
 * Path params:
 * - userId: User UUID
 */
router.get('/check/:userId', asyncHandler(async (req, res) => {
  const { userId } = req.params;

  if (!userId) {
    return res.status(400).json({
      success: false,
      error: 'User ID is required'
    });
  }

  try {
    safeLog.log(`🔍 Checking emergency contact for user: ${userId}`);

    const hasContact = await hasEmergencyContact(userId);

    return res.status(200).json({
      success: true,
      hasEmergencyContact: hasContact
    });
  } catch (error) {
    // Handle missing emergency_contacts table
    if (error.message?.includes('emergency_contacts') || error.code === 'PGRST205') {
      safeLog.warn('⚠️ emergency_contacts table not found - returning false');
      return res.status(200).json({
        success: true,
        hasEmergencyContact: false
      });
    }
    
    safeLog.error('Emergency operation failed');
    return res.status(500).json({
      success: false,
      error: 'Failed to check emergency contact',
    });
  }
}));

/**
 * DELETE /api/emergency/:userId
 * Delete emergency contact for a user
 * 
 * Path params:
 * - userId: User UUID
 */
router.delete('/:userId', asyncHandler(async (req, res) => {
  const { userId } = req.params;

  if (!userId) {
    return res.status(400).json({
      success: false,
      error: 'User ID is required'
    });
  }

  try {
    safeLog.log(`🗑️  Deleting emergency contact for user: ${userId}`);

    await deleteEmergencyContact(userId);

    return res.status(200).json({
      success: true,
      message: 'Emergency contact deleted successfully'
    });
  } catch (error) {
    safeLog.error('Emergency operation failed');
    return res.status(500).json({
      success: false,
      error: 'Failed to delete emergency contact',
    });
  }
}));

/**
 * GET /api/emergency/email/status
 * Get email service configuration status
 */
router.get('/email/status', requireCronSecret, asyncHandler(async (req, res) => {
  const emailStatus = getEmailConfigStatus();
  
  return res.status(200).json({
    success: true,
    data: emailStatus,
    message: 'Email service status retrieved successfully'
  });
}));

export default router;
