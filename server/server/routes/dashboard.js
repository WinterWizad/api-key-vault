import express from 'express';
import { getDb } from '../db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Get dashboard stats
router.get('/stats', authenticateToken, (req, res) => {
  try {
    const db = getDb();
    
    const stats = {
      total_keys: db.prepare('SELECT COUNT(*) as count FROM api_keys').get().count,
      active_keys: db.prepare("SELECT COUNT(*) as count FROM api_keys WHERE status = 'active'").get().count,
      inactive_keys: db.prepare("SELECT COUNT(*) as count FROM api_keys WHERE status = 'inactive'").get().count,
      shared_keys: db.prepare("SELECT COUNT(*) as count FROM api_keys WHERE status = 'shared'").get().count,
      expired_keys: db.prepare("SELECT COUNT(*) as count FROM api_keys WHERE status = 'expired'").get().count,
      total_providers: db.prepare('SELECT COUNT(*) as count FROM providers').get().count,
      total_users: db.prepare('SELECT COUNT(*) as count FROM users').get().count,
      total_shares: db.prepare('SELECT COUNT(*) as count FROM sharing_tokens').get().count,
      keys_by_provider: db.prepare(`
        SELECT p.name, COUNT(ak.id) as count
        FROM providers p
        LEFT JOIN api_keys ak ON p.id = ak.provider_id
        GROUP BY p.id
        ORDER BY count DESC
        LIMIT 10
      `).all(),
      recent_keys: db.prepare(`
        SELECT ak.*, p.name as provider_name, u.name as creator_name
        FROM api_keys ak
        JOIN providers p ON ak.provider_id = p.id
        JOIN users u ON ak.created_by = u.id
        ORDER BY ak.created_at DESC
        LIMIT 5
      `).all()
    };

    res.json({ stats });
  } catch (error) {
    console.error('Get dashboard stats error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get activity log
router.get('/activity', authenticateToken, (req, res) => {
  try {
    const { limit = 20, offset = 0 } = req.query;
    const db = getDb();

    const activities = db.prepare(`
      SELECT al.*, u.name as user_name, ak.key_prefix, p.name as provider_name
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      LEFT JOIN api_keys ak ON al.key_id = ak.id
      LEFT JOIN providers p ON ak.provider_id = p.id
      ORDER BY al.created_at DESC
      LIMIT ? OFFSET ?
    `).all(parseInt(limit), parseInt(offset));

    const total = db.prepare('SELECT COUNT(*) as count FROM audit_logs').get().count;

    res.json({ activities, total });
  } catch (error) {
    console.error('Get activity error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;