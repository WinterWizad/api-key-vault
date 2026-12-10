import express from 'express';
import CryptoJS from 'crypto-js';
import { getDb, saveDatabase } from '../db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'your-encryption-key-change-in-production';

// Encrypt key
function encryptKey(key) {
  return CryptoJS.AES.encrypt(key, ENCRYPTION_KEY).toString();
}

// Decrypt key
function decryptKey(encryptedKey) {
  const bytes = CryptoJS.AES.decrypt(encryptedKey, ENCRYPTION_KEY);
  return bytes.toString(CryptoJS.enc.Utf8);
}

// Get all keys
router.get('/', authenticateToken, (req, res) => {
  try {
    const db = getDb();
    const keys = db.prepare(`
      SELECT ak.*, p.name as provider_name, p.slug as provider_slug, u.name as creator_name,
        (SELECT GROUP_CONCAT(u2.name) FROM key_assignments ka2 
         JOIN users u2 ON ka2.user_id = u2.id 
         WHERE ka2.key_id = ak.id AND ka2.is_active = 1) as assigned_users
      FROM api_keys ak
      JOIN providers p ON ak.provider_id = p.id
      JOIN users u ON ak.created_by = u.id
      ORDER BY ak.created_at DESC
    `).all();

    // Don't send full key values in list
    const sanitizedKeys = keys.map(key => ({
      ...key,
      key_value: undefined,
      key_display: key.key_prefix + '••••••••'
    }));

    res.json({ keys: sanitizedKeys });
  } catch (error) {
    console.error('Get keys error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get single key (with full value)
router.get('/:id', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const db = getDb();
    
    const key = db.prepare(`
      SELECT ak.*, p.name as provider_name, u.name as creator_name
      FROM api_keys ak
      JOIN providers p ON ak.provider_id = p.id
      JOIN users u ON ak.created_by = u.id
      WHERE ak.id = ?
    `).get(id);

    if (!key) {
      return res.status(404).json({ error: 'Key not found' });
    }

    // Log the view
    db.prepare(`
      INSERT INTO audit_logs (key_id, user_id, action, ip_address, user_agent)
      VALUES (?, ?, 'view', ?, ?)
    `).run(id, req.user.userId, req.ip, req.headers['user-agent']);
    saveDatabase();

    // Decrypt key for display
    const decryptedKey = decryptKey(key.key_value);
    
    res.json({ 
      key: { 
        ...key, 
        key_value: decryptedKey,
        key_display: key.key_prefix + '••••••••'
      } 
    });
  } catch (error) {
    console.error('Get key error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create key
router.post('/', authenticateToken, (req, res) => {
  try {
    const { provider_id, key_value, account_email, account_name, notes, rate_limit_rpm, rate_limit_tpm } = req.body;
    
    if (!provider_id || !key_value || !account_email) {
      return res.status(400).json({ error: 'Provider, key value, and account email are required' });
    }

    const encryptedKey = encryptKey(key_value);
    const keyPrefix = key_value.substring(0, 8);
    
    const db = getDb();
    const result = db.prepare(`
      INSERT INTO api_keys (provider_id, key_value, key_prefix, account_email, account_name, notes, created_by, rate_limit_rpm, rate_limit_tpm)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(provider_id, encryptedKey, keyPrefix, account_email, account_name, notes, req.user.userId, rate_limit_rpm, rate_limit_tpm);

    // Auto-assign to creator
    db.prepare(`
      INSERT INTO key_assignments (key_id, user_id)
      VALUES (?, ?)
    `).run(result.lastInsertRowid, req.user.userId);

    // Log creation
    db.prepare(`
      INSERT INTO audit_logs (key_id, user_id, action, details)
      VALUES (?, ?, 'create', ?)
    `).run(result.lastInsertRowid, req.user.userId, `Created key for ${account_email}`);
    saveDatabase();

    res.status(201).json({ 
      id: result.lastInsertRowid, 
      message: 'Key created successfully' 
    });
  } catch (error) {
    console.error('Create key error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update key status
router.put('/:id/status', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    
    if (!['active', 'inactive', 'shared', 'expired'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const db = getDb();
    const result = db.prepare('UPDATE api_keys SET status = ? WHERE id = ?').run(status, id);
    
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Key not found' });
    }

    // Log status change
    db.prepare(`
      INSERT INTO audit_logs (key_id, user_id, action, details)
      VALUES (?, ?, 'status_change', ?)
    `).run(id, req.user.userId, `Status changed to ${status}`);
    saveDatabase();

    res.json({ message: 'Key status updated' });
  } catch (error) {
    console.error('Update key status error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Copy key (logs the action)
router.post('/:id/copy', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const db = getDb();
    
    const key = db.prepare('SELECT key_value FROM api_keys WHERE id = ?').get(id);
    if (!key) {
      return res.status(404).json({ error: 'Key not found' });
    }

    // Log the copy
    db.prepare(`
      INSERT INTO audit_logs (key_id, user_id, action, ip_address, user_agent)
      VALUES (?, ?, 'copy', ?, ?)
    `).run(id, req.user.userId, req.ip, req.headers['user-agent']);

    // Update last used
    db.prepare('UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?').run(id);

    // Update assignment usage
    db.prepare(`
      UPDATE key_assignments 
      SET last_used_at = CURRENT_TIMESTAMP, use_count = use_count + 1
      WHERE key_id = ? AND user_id = ?
    `).run(id, req.user.userId);
    saveDatabase();

    const decryptedKey = decryptKey(key.key_value);
    res.json({ key: decryptedKey });
  } catch (error) {
    console.error('Copy key error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Assign key to user
router.post('/:id/assign', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const { user_id } = req.body;
    
    const db = getDb();
    
    // Check if already assigned
    const existing = db.prepare('SELECT id FROM key_assignments WHERE key_id = ? AND user_id = ?').get(id, user_id);
    if (existing) {
      return res.status(400).json({ error: 'Key already assigned to this user' });
    }

    db.prepare('INSERT INTO key_assignments (key_id, user_id) VALUES (?, ?)').run(id, user_id);
    
    // Log assignment
    db.prepare(`
      INSERT INTO audit_logs (key_id, user_id, action, details)
      VALUES (?, ?, 'assign', ?)
    `).run(id, req.user.userId, `Assigned to user ${user_id}`);
    saveDatabase();

    res.json({ message: 'Key assigned successfully' });
  } catch (error) {
    console.error('Assign key error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Unassign key from user
router.delete('/:id/assign/:userId', authenticateToken, (req, res) => {
  try {
    const { id, userId } = req.params;
    const db = getDb();
    
    db.prepare('DELETE FROM key_assignments WHERE key_id = ? AND user_id = ?').run(id, userId);
    
    // Log unassignment
    db.prepare(`
      INSERT INTO audit_logs (key_id, user_id, action, details)
      VALUES (?, ?, 'unassign', ?)
    `).run(id, req.user.userId, `Unassigned from user ${userId}`);
    saveDatabase();

    res.json({ message: 'Key unassigned successfully' });
  } catch (error) {
    console.error('Unassign key error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete key
router.delete('/:id', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const db = getDb();
    
    // Delete assignments first
    db.prepare('DELETE FROM key_assignments WHERE key_id = ?').run(id);
    
    // Delete sharing tokens
    db.prepare('DELETE FROM sharing_tokens WHERE key_id = ?').run(id);
    
    // Delete audit logs
    db.prepare('DELETE FROM audit_logs WHERE key_id = ?').run(id);
    
    // Delete the key
    const result = db.prepare('DELETE FROM api_keys WHERE id = ?').run(id);
    
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Key not found' });
    }
    saveDatabase();

    res.json({ message: 'Key deleted successfully' });
  } catch (error) {
    console.error('Delete key error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;