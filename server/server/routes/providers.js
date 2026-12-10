import express from 'express';
import { getDb, saveDatabase } from '../db.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Get all providers
router.get('/', authenticateToken, (req, res) => {
  try {
    const db = getDb();
    const providers = db.prepare(`
      SELECT p.*, COUNT(ak.id) as key_count 
      FROM providers p 
      LEFT JOIN api_keys ak ON p.id = ak.provider_id 
      GROUP BY p.id 
      ORDER BY p.name
    `).all();
    
    res.json({ providers });
  } catch (error) {
    console.error('Get providers error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create provider
router.post('/', authenticateToken, (req, res) => {
  try {
    const { name, base_url, docs_url, logo_url, category } = req.body;
    
    if (!name) {
      return res.status(400).json({ error: 'Provider name is required' });
    }

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const db = getDb();
    
    const existing = db.prepare('SELECT id FROM providers WHERE slug = ?').get(slug);
    if (existing) {
      return res.status(400).json({ error: 'Provider already exists' });
    }

    const result = db.prepare(`
      INSERT INTO providers (name, slug, base_url, docs_url, logo_url, category) 
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(name, slug, base_url, docs_url, logo_url, category || 'llm');
    saveDatabase();
    
    res.status(201).json({ 
      id: result.lastInsertRowid, 
      name, 
      slug,
      message: 'Provider created successfully' 
    });
  } catch (error) {
    console.error('Create provider error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update provider
router.put('/:id', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const { name, base_url, docs_url, logo_url, category } = req.body;
    
    const db = getDb();
    const result = db.prepare(`
      UPDATE providers 
      SET name = COALESCE(?, name), 
          base_url = COALESCE(?, base_url), 
          docs_url = COALESCE(?, docs_url), 
          logo_url = COALESCE(?, logo_url), 
          category = COALESCE(?, category)
      WHERE id = ?
    `).run(name, base_url, docs_url, logo_url, category, id);
    
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Provider not found' });
    }
    saveDatabase();

    res.json({ message: 'Provider updated successfully' });
  } catch (error) {
    console.error('Update provider error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete provider
router.delete('/:id', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const db = getDb();
    
    // Check if provider has keys
    const keyCount = db.prepare('SELECT COUNT(*) as count FROM api_keys WHERE provider_id = ?').get(id);
    if (keyCount.count > 0) {
      return res.status(400).json({ error: 'Cannot delete provider with existing keys' });
    }

    const result = db.prepare('DELETE FROM providers WHERE id = ?').run(id);
    
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Provider not found' });
    }
    saveDatabase();

    res.json({ message: 'Provider deleted successfully' });
  } catch (error) {
    console.error('Delete provider error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;