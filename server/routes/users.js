import express from 'express';
import bcrypt from 'bcryptjs';
import { getDb, saveDatabase } from '../db.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';

const router = express.Router();

// Get all users
router.get('/', authenticateToken, (req, res) => {
  try {
    const db = getDb();
    const users = db.prepare(`
      SELECT u.id, u.email, u.name, u.role, u.created_at, u.last_login,
        (SELECT COUNT(*) FROM api_keys ak WHERE ak.created_by = u.id) as key_count,
        (SELECT COUNT(*) FROM key_assignments ka WHERE ka.user_id = u.id) as assigned_count
      FROM users u
      ORDER BY u.created_at DESC
    `).all();

    res.json({ users });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Invite user (creates user with temporary password)
router.post('/invite', authenticateToken, requireRole('admin'), (req, res) => {
  try {
    const { email, name, role = 'user' } = req.body;
    
    if (!email || !name) {
      return res.status(400).json({ error: 'Email and name are required' });
    }

    const db = getDb();
    const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered' });
    }

    // Generate temporary password
    const tempPassword = Math.random().toString(36).slice(-8);
    const passwordHash = bcrypt.hashSync(tempPassword, 10);

    const result = db.prepare(`
      INSERT INTO users (email, password_hash, name, role)
      VALUES (?, ?, ?, ?)
    `).run(email, passwordHash, name, role);

    // Log invitation
    db.prepare(`
      INSERT INTO audit_logs (user_id, action, details)
      VALUES (?, 'invite', ?)
    `).run(req.user.userId, `Invited ${email} as ${role}`);
    saveDatabase();

    res.status(201).json({ 
      id: result.lastInsertRowid,
      temp_password: tempPassword,
      message: 'User invited successfully' 
    });
  } catch (error) {
    console.error('Invite user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update user role
router.put('/:id/role', authenticateToken, requireRole('owner'), (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    
    if (!['owner', 'admin', 'user'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    const db = getDb();
    const result = db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
    
    if (result.changes === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Log role change
    db.prepare(`
      INSERT INTO audit_logs (user_id, action, details)
      VALUES (?, 'role_change', ?)
    `).run(req.user.userId, `Changed user ${id} role to ${role}`);
    saveDatabase();

    res.json({ message: 'User role updated' });
  } catch (error) {
    console.error('Update user role error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete user
router.delete('/:id', authenticateToken, requireRole('owner'), (req, res) => {
  try {
    const { id } = req.params;
    
    if (parseInt(id) === req.user.userId) {
      return res.status(400).json({ error: 'Cannot delete yourself' });
    }

    const db = getDb();
    
    // Delete user's assignments
    db.prepare('DELETE FROM key_assignments WHERE user_id = ?').run(id);
    
    // Delete user's sharing tokens
    db.prepare('DELETE FROM sharing_tokens WHERE created_by = ?').run(id);
    
    // Delete the user
    const result = db.prepare('DELETE FROM users WHERE id = ?').run(id);
    
    if (result.changes === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    saveDatabase();

    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user usage stats
router.get('/:id/usage', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const db = getDb();

    const stats = db.prepare(`
      SELECT 
        COUNT(DISTINCT ka.key_id) as assigned_keys,
        SUM(ka.use_count) as total_uses,
        MAX(ka.last_used_at) as last_used
      FROM key_assignments ka
      WHERE ka.user_id = ?
    `).get(id);

    const recentActivity = db.prepare(`
      SELECT al.*, ak.key_prefix, p.name as provider_name
      FROM audit_logs al
      LEFT JOIN api_keys ak ON al.key_id = ak.id
      LEFT JOIN providers p ON ak.provider_id = p.id
      WHERE al.user_id = ?
      ORDER BY al.created_at DESC
      LIMIT 10
    `).all(id);

    res.json({ stats, recentActivity });
  } catch (error) {
    console.error('Get user usage error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;