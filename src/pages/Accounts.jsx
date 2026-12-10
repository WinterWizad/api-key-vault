import { useState, useEffect } from 'react';
import { Plus, Mail, Key, Server, Eye, Edit2, Trash2, ExternalLink } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../utils/api';
import Card, { CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';

export default function Accounts() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ email: '', name: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => { fetchAccounts(); }, []);

  const fetchAccounts = async () => {
    try {
      const res = await api.get('/accounts');
      setAccounts(res.data.accounts);
    } catch (e) {
      console.error('Failed to fetch accounts:', e);
    } finally {
      setLoading(false);
    }
  };

  const openAdd = () => {
    setEditing(null);
    setForm({ email: '', name: '', notes: '' });
    setError('');
    setShowModal(true);
  };

  const openEdit = (account) => {
    setEditing(account);
    setForm({ email: account.email, name: account.name || '', notes: account.notes || '' });
    setError('');
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await api.put(`/accounts/${editing.id}`, { name: form.name, notes: form.notes });
      } else {
        await api.post('/accounts', { email: form.email, name: form.name, notes: form.notes });
      }
      setShowModal(false);
      fetchAccounts();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save account');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (account) => {
    if (!confirm(`Delete account ${account.email}?`)) return;
    try {
      await api.delete(`/accounts/${account.id}`);
      fetchAccounts();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to delete account');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted">Loading accounts...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-medium tracking-tight">Accounts</h1>
          <p className="text-muted mt-1">
            Your Gmail accounts and the API keys connected to each
          </p>
        </div>
        <Button onClick={openAdd}>
          <Plus size={18} className="mr-2" />
          Add Account
        </Button>
      </div>

      {accounts.length === 0 ? (
        <Card>
          <CardContent className="text-center py-12">
            <Mail className="mx-auto text-muted mb-4" size={48} />
            <p className="text-muted mb-4">
              No accounts yet. Add a Gmail to start tracking which APIs are connected to it.
            </p>
            <Button onClick={openAdd}>
              <Plus size={18} className="mr-2" />
              Add Your First Account
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map(account => (
            <Card key={account.id}>
              <CardHeader className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-brand flex items-center justify-center text-white font-medium">
                    {(account.name || account.email).charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <CardTitle>{account.name || account.email.split('@')[0]}</CardTitle>
                    <p className="text-xs text-muted font-mono break-all">{account.email}</p>
                  </div>
                </div>
                <div className="flex gap-1">
                  <button className="p-2 hover:bg-hairline transition-colors" onClick={() => openEdit(account)} title="Edit">
                    <Edit2 size={16} />
                  </button>
                  <button
                    className="p-2 hover:bg-hairline transition-colors text-muted hover:text-error"
                    onClick={() => handleDelete(account)}
                    title="Delete"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-3">
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-canvas border border-hairline text-sm">
                    <Key size={14} className="text-green-600" />
                    <span className="font-medium">{account.key_count}</span>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-1.5 bg-canvas border border-hairline text-sm">
                    <Server size={14} className="text-brand" />
                    <span className="font-medium">{account.provider_count}</span>
                  </div>
                  {account.last_used_at && (
                    <span className="text-xs text-muted self-center">
                      Used {new Date(account.last_used_at).toLocaleDateString()}
                    </span>
                  )}
                </div>

                {account.providers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {account.providers.slice(0, 6).map(p => (
                      <span key={p.id} className="text-xs px-2 py-0.5 bg-hairline border border-hairline font-medium">
                        {p.name}
                      </span>
                    ))}
                    {account.providers.length > 6 && (
                      <span className="text-xs px-2 py-0.5 border border-hairline text-muted">
                        +{account.providers.length - 6}
                      </span>
                    )}
                  </div>
                )}

                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  onClick={() => navigate(`/my-apis?account=${account.id}`)}
                >
                  <Eye size={14} className="mr-1.5" />
                  View APIs for this account
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? 'Edit Account' : 'Add Account'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Gmail Address"
            type="email"
            required
            disabled={!!editing}
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="yourname@gmail.com"
          />
          <Input
            label="Label (optional)"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="e.g., Work, Second Account"
          />
          <div className="space-y-1">
            <label className="block text-sm font-medium text-ink">Notes (optional)</label>
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border border-hairline bg-white text-ink placeholder-muted focus:outline-none focus:border-ink"
              placeholder="Anything to remember about this account..."
            />
          </div>
          {error && <p className="text-sm text-error bg-error/5 border border-error/20 p-2">{error}</p>}
          <div className="flex gap-2 pt-2">
            <Button type="submit" className="flex-1" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Account'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}