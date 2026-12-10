import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import authRoutes from './routes/auth.js';
import providerRoutes from './routes/providers.js';
import keyRoutes from './routes/keys.js';
import sharingRoutes from './routes/sharing.js';
import userRoutes from './routes/users.js';
import dashboardRoutes from './routes/dashboard.js';
import { initDatabase, saveDatabase } from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());

// Start server after database initialization
async function start() {
  try {
    await initDatabase();
    
    // Routes
    app.use('/api/auth', authRoutes);
    app.use('/api/providers', providerRoutes);
    app.use('/api/keys', keyRoutes);
    app.use('/api/sharing', sharingRoutes);
    app.use('/api/users', userRoutes);
    app.use('/api/dashboard', dashboardRoutes);

    // Serve static files in production
    if (process.env.NODE_ENV === 'production') {
      app.use(express.static(join(__dirname, '../dist')));
      app.get('*', (req, res) => {
        res.sendFile(join(__dirname, '../dist/index.html'));
      });
    }

    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
process.on('SIGINT', () => {
  console.log('Shutting down...');
  saveDatabase();
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('Shutting down...');
  saveDatabase();
  process.exit(0);
});

start();

export default app;