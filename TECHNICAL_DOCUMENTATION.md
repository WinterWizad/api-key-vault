# API Key Manager - Technical Documentation

## Executive Summary

The API Key Manager is a centralized web application designed to solve the problem of managing multiple API keys across various AI/ML service providers. It provides a single dashboard for teams to securely store, share, and track API keys with role-based access control and comprehensive audit logging.

## Business Value

### Problem Statement
- Teams use multiple AI providers (OpenAI, Anthropic, Google, etc.)
- Each provider has multiple API keys from different accounts
- Keys need to be shared among team members securely
- No visibility into who is using which key
- Risk of key leakage and unauthorized usage

### Solution
- Centralized encrypted storage for all API keys
- Role-based access control (Owner, Admin, User)
- Shareable links with expiration and usage limits
- Complete audit trail of all key operations
- Real-time dashboard for visibility

## Architecture Overview

### System Architecture
```
┌─────────────────────────────────────────────────────────────┐
│                     Client (React)                          │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐          │
│  │Dashboard│ │  Keys   │ │Providers│ │ Sharing │          │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘          │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                   API Layer (Express)                        │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐          │
│  │  Auth   │ │  Keys   │ │Providers│ │ Sharing │          │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘          │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                   Data Layer (SQLite)                        │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐          │
│  │ Users   │ │API Keys │ │Providers│ │  Logs   │          │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘          │
└─────────────────────────────────────────────────────────────┘
```

### Technology Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Frontend | React 18 + Vite | UI framework |
| Styling | TailwindCSS | Utility-first CSS |
| Icons | Lucide React | Icon library |
| Backend | Node.js + Express | API server |
| Database | SQLite | Local storage |
| Auth | JWT | Authentication |
| Encryption | AES-256-GCM | Key encryption |

## Database Design

### Entity Relationship Diagram

```
┌──────────────┐       ┌──────────────┐       ┌──────────────┐
│    Users     │       │  Providers   │       │   ApiKeys    │
├──────────────┤       ├──────────────┤       ├──────────────┤
│ id (PK)      │◄──┐   │ id (PK)      │◄──┐   │ id (PK)      │
│ email        │   │   │ name         │   │   │ provider_id  │──►│
│ password_hash│   │   │ slug         │   │   │ key_value    │   │
│ name         │   │   │ base_url     │   │   │ key_prefix   │   │
│ role         │   │   │ docs_url     │   │   │ account_email│   │
│ created_at   │   │   │ logo_url     │   │   │ status       │   │
│ last_login   │   │   │ category     │   │   │ created_by   │──►│
└──────────────┘   │   │ created_at   │   │   │ created_at   │   │
                   │   └──────────────┘   │   │ last_used_at │   │
                   │                      │   │ expires_at   │   │
                   │                      │   └──────────────┘   │
                   │                      │                      │
                   │   ┌──────────────┐   │   ┌──────────────┐   │
                   │   │KeyAssignments│   │   │ SharingTokens│   │
                   │   ├──────────────┤   │   ├──────────────┤   │
                   └──►│ user_id      │   └──►│ key_id       │   │
                       │ key_id       │◄──────│ token        │   │
                       │ assigned_at  │       │ created_by   │──►│
                       │ is_active    │       │ expires_at   │   │
                       │ use_count    │       │ max_uses     │   │
                       └──────────────┘       └──────────────┘   │
                                                                │
                       ┌──────────────┐                         │
                       │  AuditLogs   │                         │
                       ├──────────────┤                         │
                       │ id (PK)      │                         │
                       │ key_id       │◄────────────────────────┘
                       │ user_id      │◄────────────────────────┘
                       │ action       │
                       │ details      │
                       │ ip_address   │
                       │ created_at   │
                       └──────────────┘
```

### Table Definitions

#### Users Table
```sql
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT DEFAULT 'user',  -- 'owner', 'admin', 'user'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_login DATETIME
);
```

#### Providers Table
```sql
CREATE TABLE providers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  base_url TEXT,
  docs_url TEXT,
  logo_url TEXT,
  category TEXT DEFAULT 'llm',  -- 'llm', 'embedding', 'image', 'audio', 'other'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### API Keys Table
```sql
CREATE TABLE api_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider_id INTEGER NOT NULL,
  key_value TEXT NOT NULL,  -- AES-256-GCM encrypted
  key_prefix TEXT NOT NULL,  -- First 8 chars for display
  account_email TEXT NOT NULL,
  account_name TEXT,
  notes TEXT,
  status TEXT DEFAULT 'active',  -- 'active', 'inactive', 'shared', 'expired'
  rate_limit_rpm INTEGER,
  rate_limit_tpm INTEGER,
  created_by INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_used_at DATETIME,
  expires_at DATETIME,
  FOREIGN KEY (provider_id) REFERENCES providers(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);
```

## Security Implementation

### Encryption Strategy

API keys are encrypted using AES-256-GCM before storage:

```javascript
// Encryption
function encryptKey(key) {
  return CryptoJS.AES.encrypt(key, ENCRYPTION_KEY).toString();
}

// Decryption
function decryptKey(encryptedKey) {
  const bytes = CryptoJS.AES.decrypt(encryptedKey, ENCRYPTION_KEY);
  return bytes.toString(CryptoJS.enc.Utf8);
}
```

### Authentication Flow

```
┌─────────┐     ┌─────────┐     ┌─────────┐     ┌─────────┐
│ Client  │     │ Server  │     │  JWT    │     │Database │
└────┬────┘     └────┬────┘     └────┬────┘     └────┬────┘
     │               │               │               │
     │  POST /login  │               │               │
     │──────────────►│               │               │
     │               │  Verify creds │               │
     │               │──────────────────────────────►│
     │               │               │               │
     │               │  Generate JWT │               │
     │◄──────────────│               │               │
     │               │               │               │
     │  GET /api/*   │               │               │
     │  (with JWT)   │               │               │
     │──────────────►│               │               │
     │               │  Verify JWT   │               │
     │               │──────────────►│               │
     │               │               │               │
     │               │  Valid/Invalid│               │
     │               │◄──────────────│               │
     │               │               │               │
     │  Response     │               │               │
     │◄──────────────│               │               │
```

### Role-Based Access Control

| Role | Permissions |
|------|------------|
| Owner | Full access, manage users, delete everything |
| Admin | Manage keys, invite users, view activity |
| User | View assigned keys, copy keys, limited access |

## API Reference

### Authentication Endpoints

#### Register
```http
POST /api/auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "securepassword",
  "name": "John Doe"
}

Response: 201 Created
{
  "token": "jwt-token",
  "user": {
    "id": 1,
    "email": "user@example.com",
    "name": "John Doe",
    "role": "user"
  }
}
```

#### Login
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "securepassword"
}

Response: 200 OK
{
  "token": "jwt-token",
  "user": { ... }
}
```

### Key Management Endpoints

#### List Keys
```http
GET /api/keys
Authorization: Bearer <token>

Response: 200 OK
{
  "keys": [
    {
      "id": 1,
      "provider_name": "OpenAI",
      "key_prefix": "sk-abc1",
      "account_email": "user@example.com",
      "status": "active",
      "assigned_users": "John, Jane"
    }
  ]
}
```

#### Create Key
```http
POST /api/keys
Authorization: Bearer <token>
Content-Type: application/json

{
  "provider_id": 1,
  "key_value": "sk-abc123...",
  "account_email": "user@example.com",
  "account_name": "Work Account",
  "notes": "Production key"
}

Response: 201 Created
{
  "id": 1,
  "message": "Key created successfully"
}
```

#### Copy Key (Logged)
```http
POST /api/keys/1/copy
Authorization: Bearer <token>

Response: 200 OK
{
  "key": "sk-abc123..."
}
```

### Sharing Endpoints

#### Generate Share Link
```http
POST /api/sharing/generate
Authorization: Bearer <token>
Content-Type: application/json

{
  "key_id": 1,
  "expires_in_hours": 24,
  "max_uses": 10
}

Response: 201 Created
{
  "token": "uuid-token",
  "expires_at": "2024-01-02T00:00:00Z",
  "share_url": "/shared/uuid-token"
}
```

#### Redeem Share Link (Public)
```http
GET /api/sharing/redeem/uuid-token

Response: 200 OK
{
  "key": "sk-abc123...",
  "provider": "OpenAI",
  "expires_at": "2024-01-02T00:00:00Z"
}
```

## Frontend Architecture

### Component Structure

```
src/
├── components/
│   ├── layout/
│   │   └── Layout.jsx          # Main layout with sidebar
│   └── ui/
│       ├── Button.jsx          # Reusable button
│       ├── Card.jsx            # Card component
│       ├── Input.jsx           # Form input
│       ├── Badge.jsx           # Status badge
│       └── Modal.jsx           # Modal dialog
├── context/
│   └── AuthContext.jsx         # Authentication state
├── pages/
│   ├── Login.jsx               # Login page
│   ├── Register.jsx            # Registration page
│   ├── Dashboard.jsx           # Main dashboard
│   ├── Providers.jsx           # Provider management
│   ├── Keys.jsx                # Key management
│   ├── Sharing.jsx             # Share token management
│   ├── Users.jsx               # User management
│   ├── Activity.jsx            # Audit log viewer
│   └── SharedKey.jsx           # Public share redemption
└── utils/
    └── api.js                  # Axios instance
```

### State Management

Using React Context for global state:

```javascript
// AuthContext.jsx
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Login, logout, register functions
  
  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
```

### Routing Structure

```javascript
<Routes>
  {/* Public routes */}
  <Route path="/login" element={<Login />} />
  <Route path="/register" element={<Register />} />
  <Route path="/shared/:token" element={<SharedKey />} />
  
  {/* Protected routes */}
  <Route path="/" element={<Layout />}>
    <Route index element={<Dashboard />} />
    <Route path="providers" element={<Providers />} />
    <Route path="keys" element={<Keys />} />
    <Route path="sharing" element={<Sharing />} />
    <Route path="users" element={<Users />} />
    <Route path="activity" element={<Activity />} />
  </Route>
</Routes>
```

## Design System

### Color Palette

```css
:root {
  --color-canvas: #fbfbf8;      /* Background */
  --color-ink: #000000;          /* Text */
  --color-brand: #ff5229;        /* Accent */
  --color-primary: #000000;      /* Buttons */
  --color-hairline: #e5e5e5;     /* Borders */
  --color-muted: #666666;        /* Secondary text */
}
```

### Typography

```css
:root {
  --font-display: 'Inter', sans-serif;
  --font-body: 'Inter', sans-serif;
  --font-mono: 'JetBrains Mono', monospace;
}
```

### Component Styles

#### Buttons
```css
.button-primary {
  background: #000000;
  color: white;
  border-radius: 0;  /* Sharp corners */
  padding: 8px 16px;
}
```

#### Cards
```css
.card {
  background: white;
  border: 1px solid #e5e5e5;
  border-radius: 0;
  padding: 24px;
}
```

## Performance Considerations

### Database Optimization
- WAL mode for better concurrency
- Foreign key constraints
- Indexed columns for frequent queries

### Frontend Optimization
- Code splitting with React.lazy
- Memoization for expensive computations
- Optimistic updates for better UX

### Security Considerations
- Keys encrypted at rest
- JWT tokens with expiration
- Rate limiting on API endpoints
- Input validation and sanitization

## Deployment

### Environment Variables

```bash
# Required
PORT=3001
JWT_SECRET=your-secret-key
ENCRYPTION_KEY=your-encryption-key

# Optional
NODE_ENV=production
```

### Docker Deployment

```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .
RUN npm run build

EXPOSE 3001

CMD ["npm", "start"]
```

### Production Checklist

- [ ] Set secure JWT_SECRET and ENCRYPTION_KEY
- [ ] Enable HTTPS
- [ ] Configure CORS for production domain
- [ ] Set up database backups
- [ ] Monitor disk space for SQLite
- [ ] Review and restrict API rate limits

## Testing Strategy

### Unit Tests
- Database operations
- Encryption/decryption functions
- API endpoint handlers

### Integration Tests
- Authentication flow
- Key CRUD operations
- Sharing workflow

### E2E Tests
- User registration and login
- Key management workflow
- Sharing and redemption

## Future Enhancements

### Planned Features
- [ ] WebSocket for real-time updates
- [ ] Bulk key import/export
- [ ] Key usage analytics
- [ ] Two-factor authentication
- [ ] SSO integration
- [ ] Mobile app
- [ ] Browser extension

### Scalability Considerations
- Migration to PostgreSQL for multi-user
- Redis for session management
- CDN for static assets
- Load balancing for high availability

## Contributing

### Development Setup
```bash
git clone <repo>
cd api-key-manager
npm install
cp .env.example .env
npm run dev
```

### Code Standards
- ESLint for JavaScript
- Prettier for formatting
- Conventional commits
- Feature branch workflow

### Pull Request Process
1. Create feature branch
2. Write tests
3. Update documentation
4. Submit PR with description
5. Request review
6. Merge after approval

## Support

- Documentation: /docs
- Issues: GitHub Issues
- Email: support@example.com

---

**Version**: 1.0.0  
**Last Updated**: 2026  
**Author**: API Key Manager Team