import { useState, useEffect } from 'react';
import { Plus, Copy, Eye, EyeOff, Trash2, Share2, Check } from 'lucide-react';
import api from '../utils/api';
import Card, { CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';

export default function Keys() {
  const [keys, setKeys] = useState([]);
  const [providers, setProviders] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [selectedKey, setSelectedKey] = useState(null);
  const [visibleKeys, setVisibleKeys] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const [shareExpiry, setShareExpiry] = useState(24);
  const [shareMaxUses, setShareMaxUses] = useState('');
  
  const [newKey, setNewKey] = useState({
    provider_id: '',
    account_id: '',
    key_value: '',
    account_name: '',
    notes: ''
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [keysRes, providersRes, accountsRes, usersRes] = await Promise.all([
        api.get('/keys'),
        api.get('/providers'),
        api.get('/accounts'),
        api.get('/users')
      ]);
      setKeys(keysRes.data.keys);
      setProviders(providersRes.data.providers);
      setAccounts(accountsRes.data.accounts);
      setUsers(usersRes.data.users);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAddKey = async (e) => {
    e.preventDefault();
    try {
      await api.post('/keys', newKey);
      setShowAddModal(false);
      setNewKey({ provider_id: '', account_id: '', key_value: '', account_name: '', notes: '' });
      fetchData();
    } catch (error) {
      console.error('Failed to add key:', error);
    }
  };

  const handleCopyKey = async (id) => {
    try {
      const res = await api.post(`/keys/${id}/copy`);
      await navigator.clipboard.writeText(res.data.key);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (error) {
      console.error('Failed to copy key:', error);
    }
  };

  const handleViewKey = async (id) => {
    try {
      const res = await api.get(`/keys/${id}`);
      setSelectedKey(res.data.key);
      setShowKeyModal(true);
    } catch (error) {
      console.error('Failed to fetch key:', error);
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await api.put(`/keys/${id}/status`, { status });
      fetchData();
    } catch (error) {
      console.error('Failed to update status:', error);
    }
  };

  const handleShare = async () => {
    if (!selectedKey) return;
    try {
      const res = await api.post('/sharing/generate', {
        key_id: selectedKey.id,
        expires_in_hours: parseInt(shareExpiry),
        max_uses: shareMaxUses ? parseInt(shareMaxUses) : undefined
      });
      const shareUrl = `${window.location.origin}/shared/${res.data.token}`;
      await navigator.clipboard.writeText(shareUrl);
      alert('Share link copied to clipboard!');
      setShowShareModal(false);
    } catch (error) {
      console.error('Failed to generate share:', error);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this key?')) return;
    try {
      await api.delete(`/keys/${id}`);
      fetchData();
    } catch (error) {
      console.error('Failed to delete key:', error);
    }
  };

  const toggleKeyVisibility = (id) => {
    setVisibleKeys(prev => ({ ...prev, [id]: !prev[id] }));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted">Loading keys...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-medium tracking-tight">API Keys</h1>
          <p className="text-muted mt-1">Manage your API keys across providers</p>
        </div>
        <Button onClick={() => setShowAddModal(true)}>
          <Plus size={18} className="mr-2" />
          Add Key
        </Button>
      </div>

      {/* Keys list */}
      {keys.length > 0 ? (
        <div className="space-y-4">
          {keys.map((key) => (
            <Card key={key.id}>
              <CardContent className="flex flex-col md:flex-row md:items-center gap-4">
                {/* Provider info */}
                <div className="flex-1">
                  <div className="flex items-center gap-3">
                    <Badge variant={key.status}>{key.status}</Badge>
                    <h3 className="font-medium">{key.provider_name}</h3>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-muted">
                    <span>{key.key_prefix}••••••••</span>
                    <span>{key.account_email}</span>
                    {key.account_name && <span>({key.account_name})</span>}
                    {key.assigned_users && (
                      <span>Assigned: {key.assigned_users}</span>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2">
                  <select
                    value={key.status}
                    onChange={(e) => handleStatusChange(key.id, e.target.value)}
                    className="px-2 py-1 text-sm border border-hairline bg-white"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="shared">Shared</option>
                  </select>
                  
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleCopyKey(key.id)}
                    title="Copy key"
                  >
                    {copiedId === key.id ? (
                      <Check size={16} className="text-green-600" />
                    ) : (
                      <Copy size={16} />
                    )}
                  </Button>
                  
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleViewKey(key.id)}
                    title="View key"
                  >
                    <Eye size={16} />
                  </Button>
                  
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelectedKey(key);
                      setShowShareModal(true);
                    }}
                    title="Share key"
                  >
                    <Share2 size={16} />
                  </Button>
                  
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(key.id)}
                    title="Delete key"
                    className="text-muted hover:text-error"
                  >
                    <Trash2 size={16} />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="text-center py-12">
            <p className="text-muted mb-4">No API keys added yet</p>
            <Button onClick={() => setShowAddModal(true)}>
              <Plus size={18} className="mr-2" />
              Add Your First Key
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Add Key Modal */}
      <Modal
        isOpen={showAddModal}
        onClose={() => {
          setShowAddModal(false);
          setNewKey({ provider_id: '', account_id: '', key_value: '', account_name: '', notes: '' });
        }}
        title="Add API Key"
      >
        <form onSubmit={handleAddKey} className="space-y-4">
          <div className="space-y-1">
            <label className="block text-sm font-medium text-ink">Provider</label>
            <select
              value={newKey.provider_id}
              onChange={(e) => setNewKey({ ...newKey, provider_id: e.target.value })}
              required
              className="w-full px-3 py-2 border border-hairline bg-white text-ink focus:outline-none focus:border-ink"
            >
              <option value="">Select a provider</option>
              {providers.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-sm font-medium text-ink">Account</label>
            <select
              value={newKey.account_id}
              onChange={(e) => setNewKey({ ...newKey, account_id: e.target.value })}
              required
              className="w-full px-3 py-2 border border-hairline bg-white text-ink focus:outline-none focus:border-ink"
            >
              <option value="">Select an account</option>
              {accounts.length === 0 && (
                <option value="" disabled>No accounts yet — add one first</option>
              )}
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.email}{account.name ? ` (${account.name})` : ''}
                </option>
              ))}
            </select>
          </div>
          
          <Input
            label="API Key"
            type="password"
            value={newKey.key_value}
            onChange={(e) => setNewKey({ ...newKey, key_value: e.target.value })}
            required
            placeholder="sk-..."
          />
          
          <Input
            label="Account Name (optional)"
            value={newKey.account_name}
            onChange={(e) => setNewKey({ ...newKey, account_name: e.target.value })}
            placeholder="My Work Account"
          />
          
          <div className="space-y-1">
            <label className="block text-sm font-medium text-ink">Notes (optional)</label>
            <textarea
              value={newKey.notes}
              onChange={(e) => setNewKey({ ...newKey, notes: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 border border-hairline bg-white text-ink placeholder-muted focus:outline-none focus:border-ink"
              placeholder="Any additional notes..."
            />
          </div>

          <div className="flex gap-2 pt-4">
            <Button type="submit" className="flex-1">
              Add Key
            </Button>
            <Button 
              type="button" 
              variant="secondary"
              onClick={() => {
                setShowAddModal(false);
                setNewKey({ provider_id: '', account_id: '', key_value: '', account_name: '', notes: '' });
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Key Modal */}
      <Modal
        isOpen={showKeyModal}
        onClose={() => {
          setShowKeyModal(false);
          setSelectedKey(null);
        }}
        title="API Key Details"
      >
        {selectedKey && (
          <div className="space-y-4">
            <div className="p-4 bg-canvas border border-hairline font-mono text-sm break-all">
              {selectedKey.key_value}
            </div>
            
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-muted">Provider</p>
                <p className="font-medium">{selectedKey.provider_name}</p>
              </div>
              <div>
                <p className="text-muted">Status</p>
                <Badge variant={selectedKey.status}>{selectedKey.status}</Badge>
              </div>
              <div>
                <p className="text-muted">Account</p>
                <p className="font-medium">{selectedKey.account_email}</p>
              </div>
              <div>
                <p className="text-muted">Created</p>
                <p className="font-medium">{new Date(selectedKey.created_at).toLocaleDateString()}</p>
              </div>
            </div>

            <div className="flex gap-2 pt-4">
              <Button 
                className="flex-1"
                onClick={() => {
                  navigator.clipboard.writeText(selectedKey.key_value);
                  alert('Key copied to clipboard!');
                }}
              >
                <Copy size={16} className="mr-2" />
                Copy Key
              </Button>
              <Button 
                variant="secondary"
                onClick={() => {
                  setShowKeyModal(false);
                  setSelectedKey(null);
                }}
              >
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Share Modal */}
      <Modal
        isOpen={showShareModal}
        onClose={() => {
          setShowShareModal(false);
          setSelectedKey(null);
          setShareExpiry(24);
          setShareMaxUses('');
        }}
        title="Share API Key"
      >
        {selectedKey && (
          <div className="space-y-4">
            <p className="text-sm text-muted">
              Generate a shareable link for this key. The link will expire after the specified time.
            </p>
            
            <div className="space-y-1">
              <label className="block text-sm font-medium text-ink">Expires in (hours)</label>
              <select
                value={shareExpiry}
                onChange={(e) => setShareExpiry(e.target.value)}
                className="w-full px-3 py-2 border border-hairline bg-white text-ink focus:outline-none focus:border-ink"
              >
                <option value="1">1 hour</option>
                <option value="6">6 hours</option>
                <option value="24">24 hours</option>
                <option value="72">3 days</option>
                <option value="168">7 days</option>
              </select>
            </div>
            
            <Input
              label="Max Uses (optional)"
              type="number"
              value={shareMaxUses}
              onChange={(e) => setShareMaxUses(e.target.value)}
              placeholder="Unlimited"
              min="1"
            />

            <div className="flex gap-2 pt-4">
              <Button className="flex-1" onClick={handleShare}>
                Generate Share Link
              </Button>
              <Button 
                variant="secondary"
                onClick={() => {
                  setShowShareModal(false);
                  setSelectedKey(null);
                  setShareExpiry(24);
                  setShareMaxUses('');
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}