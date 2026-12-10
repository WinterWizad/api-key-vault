import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { getDb, saveDatabase } from '../db.js';
import { authenticateToken } from '../middleware/auth.js';
import CryptoJS from 'crypto-js';

const router = express.Router();
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'your-encryption-key-change-in-production';

// Decrypt key
function decryptKey(encryptedKey) {
  const bytes = CryptoJS.AES.decrypt(encryptedKey, ENCRYPTION_KEY);
  return bytes.toString(CryptoJS.enc.Utf8);
}

// Generate share token
router.post('/generate', authenticateToken, (req, res) => {
  try {
    const { key_id, expires_in_hours = 24, max_uses } = req.body;
    
    if (!key_id) {
      return res.status(400).json({ error: 'Key ID is required' });
    }

    const db = getDb();
    const token = uuidv4();
    const expiresAt = new Date(Date.now() + expires_in_hours * 60 * 60 * 1000).toISOString();

    db.prepare(`
      INSERT INTO sharing_tokens (key_id, token, created_by, expires_at, max_uses)
      VALUES (?, ?, ?, ?, ?)
    `).run(key_id, token, req.user.userId, expiresAt, max_uses);

    // Log sharing
    db.prepare(`
      INSERT INTO audit_logs (key_id, user_id, action, details)
      VALUES (?, ?, 'share', ?)
    `).run(key_id, req.user.userId, `Generated share token expiring at ${expiresAt}`);
    saveDatabase();

    res.status(201).json({ 
      token, 
      expires_at: expiresAt,
      share_url: `/shared/${token}`
    });
  } catch (error) {
    console.error('Generate share token error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get all share tokens
router.get('/tokens', authenticateToken, (req, res) => {
  try {
    const db = getDb();
    const tokens = db.prepare(`
      SELECT st.*, ak.key_prefix, ak.account_email, p.name as provider_name, u.name as creator_name
      FROM sharing_tokens st
      JOIN api_keys ak ON st.key_id = ak.id
      JOIN providers p ON ak.provider_id = p.id
      JOIN users u ON st.created_by = u.id
      ORDER BY st.created_at DESC
    `).all();

    res.json({ tokens });
  } catch (error) {
    console.error('Get share tokens error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Redeem share token (public endpoint)
router.get('/redeem/:token', (req, res) => {
  try {
    const { token } = req.params;
    const db = getDb();

    const shareToken = db.prepare(`
      SELECT st.*, ak.key_value, ak.status as key_status, p.name as provider_name
      FROM sharing_tokens st
      JOIN api_keys ak ON st.key_id = ak.id
      JOIN providers p ON ak.provider_id = p.id
      WHERE st.token = ? AND st.expires_at > datetime('now')
    `).get(token);

    if (!shareToken) {
      return res.status(404).json({ error: 'Invalid or expired share token' });
    }

    // Check max uses
    if (shareToken.max_uses && shareToken.use_count >= shareToken.max_uses) {
      return res.status(403).json({ error: 'Share token has reached maximum uses' });
    }

    // Check key status
    if (shareToken.key_status !== 'active') {
      return res.status(403).json({ error: 'Key is not active' });
    }

    // Update use count
    db.prepare('UPDATE sharing_tokens SET use_count = use_count + 1 WHERE id = ?').run(shareToken.id);
    saveDatabase();

    // Decrypt key
    const decryptedKey = decryptKey(shareToken.key_value);

    res.json({ 
      key: decryptedKey,
      provider: shareToken.provider_name,
      expires_at: shareToken.expires_at
    });
  } catch (error) {
    console.error('Redeem share token error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete share token
router.delete('/tokens/:id', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const db = getDb();

    const result = db.prepare('DELETE FROM sharing_tokens WHERE id = ?').run(id);
    
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Token not found' });
    }
    saveDatabase();

    res.json({ message: 'Share token deleted' });
  } catch (error) {
    console.error('Delete share token error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;