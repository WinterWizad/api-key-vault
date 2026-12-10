import { useState, useEffect } from 'react';
import { Plus, Check, Mail, Key, ChevronDown, ChevronRight, Server, AlertCircle, ExternalLink, Save } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../utils/api';
import Card, { CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';

const categoryIcons = {
  llm: '🧠',
  embedding: '📐',
  image: '🎨',
  audio: '🔊',
  other: '⚡',
};

const categoryColors = {
  llm: 'bg-blue-50 text-blue-700 border-blue-200',
  embedding: 'bg-purple-50 text-purple-700 border-purple-200',
  image: 'bg-pink-50 text-pink-700 border-pink-200',
  audio: 'bg-green-50 text-green-700 border-green-200',
  other: 'bg-gray-50 text-gray-700 border-gray-200',
};

const statusStyles = {
  active: 'bg-green-100 text-green-700 border-green-300',
  inactive: 'bg-gray-100 text-gray-500 border-gray-300',
  shared: 'bg-amber-100 text-amber-700 border-amber-300',
  expired: 'bg-red-100 text-red-700 border-red-300',
};

export default function MyApis() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [connected, setConnected] = useState([]);
  const [empty, setEmpty] = useState([]);
  const [totalProviders, setTotalProviders] = useState(0);
  const [totalKeys, setTotalKeys] = useState(0);
  const [accounts, setAccounts] = useState([]);
  const [activeAccountId, setActiveAccountId] = useState(() => {
    const v = searchParams.get('account');
    return v ? Number(v) : null;
  });
  const [loading, setLoading] = useState(true);
  const [expandedProvider, setExpandedProvider] = useState(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  // Inline add-key state
  const [addModal, setAddModal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [form, setForm] = useState({ account_id: '', key_value: '', account_name: '' });

  useEffect(() => { fetchData(); }, [activeAccountId]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [myRes, accRes] = await Promise.all([
        api.get('/my-apis', { params: { account_id: activeAccountId || undefined } }),
        api.get('/accounts')
      ]);
      setConnected(myRes.data.connected);
      setEmpty(myRes.data.empty);
      setTotalProviders(myRes.data.total_providers);
      setTotalKeys(myRes.data.total_keys);
      setAccounts(accRes.data.accounts);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const selectAccount = (id) => {
    setExpandedProvider(null);
    if (id) {
      setSearchParams({ account: String(id) });
      setActiveAccountId(id);
    } else {
      setSearchParams({});
      setActiveAccountId(null);
    }
  };

  const toggleExpand = (id) => {
    setExpandedProvider(prev => prev === id ? null : id);
  };

  const openAddModal = (provider) => {
    setForm({ account_id: activeAccountId ? String(activeAccountId) : '', key_value: '', account_name: '' });
    setSaveError('');
    setAddModal(provider);
  };

  const handleAddKey = async (e) => {
    e.preventDefault();
    if (!addModal) return;
    setSaving(true);
    setSaveError('');
    try {
      await api.post('/keys', {
        provider_id: addModal.id,
        account_id: Number(form.account_id),
        key_value: form.key_value,
        account_name: form.account_name
      });
      setAddModal(null);
      fetchData();
    } catch (err) {
      setSaveError(err.response?.data?.error || 'Failed to add key');
    } finally {
      setSaving(false);
    }
  };

  const activeAccount = accounts.find(a => a.id === activeAccountId);

  const filteredEmpty = empty.filter(p => {
    if (filter !== 'all' && p.category !== filter) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const filteredConnected = connected.filter(p => {
    if (filter !== 'all' && p.category !== filter) return false;
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const categories = ['all', 'llm', 'embedding', 'image', 'audio'];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-medium tracking-tight">My APIs</h1>
          <p className="text-muted mt-1">
            {totalKeys} keys across {connected.length} of {totalProviders} providers
            {activeAccount && <span className="text-brand font-medium"> · {activeAccount.email}</span>}
          </p>
        </div>
        <Link to="/keys">
          <Button>
            <Plus size={18} className="mr-2" />
            Add API Key
          </Button>
        </Link>
      </div>

      {/* Account switcher */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-mono uppercase tracking-wider text-muted flex items-center gap-1.5 mr-1">
          <Mail size={14} /> Account
        </span>
        <button
          onClick={() => selectAccount(null)}
          className={`px-3 py-2 text-sm font-medium border transition-colors ${
            !activeAccountId ? 'bg-ink text-white border-ink' : 'bg-white text-ink border-hairline hover:bg-hairline'
          }`}
        >
          All Accounts
        </button>
        {accounts.map(a => (
          <button
            key={a.id}
            onClick={() => selectAccount(a.id)}
            className={`px-3 py-2 text-sm font-medium border transition-colors max-w-[200px] truncate ${
              activeAccountId === a.id ? 'bg-ink text-white border-ink' : 'bg-white text-ink border-hairline hover:bg-hairline'
            }`}
            title={a.email}
          >
            {a.name || a.email.split('@')[0]} ({a.key_count})
          </button>
        ))}
        <Link to="/accounts" className="text-xs font-medium text-brand hover:opacity-80 px-2">
          Manage accounts →
        </Link>
      </div>

      {/* Stats bar */}
      <div className="flex flex-wrap gap-3">
        <div className="flex items-center gap-2 px-4 py-2 bg-white border border-hairline">
          <Server size={16} className="text-brand" />
          <span className="text-sm font-medium">{totalProviders} Providers</span>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 bg-white border border-hairline">
          <Key size={16} className="text-green-600" />
          <span className="text-sm font-medium">{totalKeys} Keys</span>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 bg-white border border-hairline">
          <Check size={16} className="text-blue-600" />
          <span className="text-sm font-medium">{connected.length} Connected</span>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 bg-white border border-hairline">
          <AlertCircle size={16} className="text-muted" />
          <span className="text-sm font-medium">{empty.length} Available</span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search providers..."
          className="px-4 py-2 border border-hairline bg-white text-ink placeholder-muted focus:outline-none focus:border-ink flex-1"
        />
        <div className="flex gap-1">
          {categories.map(cat => (
            <button
              key={cat}
              onClick={() => setFilter(cat)}
              className={`px-3 py-2 text-sm font-medium border transition-colors ${
                filter === cat
                  ? 'bg-ink text-white border-ink'
                  : 'bg-white text-ink border-hairline hover:bg-hairline'
              }`}
            >
              {cat === 'all' ? 'All' : cat.charAt(0).toUpperCase() + cat.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="text-muted py-12 text-center">Loading...</div>
      )}

      {!loading && (
        <>
        {/* Connected providers */}
        {filteredConnected.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-medium flex items-center gap-2">
              <Check size={20} className="text-green-600" />
              Connected ({filteredConnected.length})
            </h2>
            {filteredConnected.map(provider => (
              <Card key={provider.id} className="border-l-4 border-l-green-500">
                <div
                  className="flex items-center justify-between cursor-pointer"
                  onClick={() => toggleExpand(provider.id)}
                >
                  <div className="flex items-center gap-4 flex-1">
                    <div className={`w-10 h-10 flex items-center justify-center text-lg border ${categoryColors[provider.category] || categoryColors.other}`}>
                      {categoryIcons[provider.category] || '⚡'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-medium">{provider.name}</h3>
                        <Badge variant="active">Connected</Badge>
                      </div>
                      <div className="flex items-center gap-4 mt-1 text-sm text-muted">
                        <span className="flex items-center gap-1">
                          <Key size={12} />
                          {provider.key_count} {provider.key_count === 1 ? 'key' : 'keys'}
                        </span>
                        <span className="flex items-center gap-1">
                          <Mail size={12} />
                          {provider.account_count} {provider.account_count === 1 ? 'account' : 'accounts'}
                        </span>
                        <span className="text-xs font-mono uppercase tracking-wider">
                          {provider.category}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {activeAccountId && provider.api_key_url && (
                      <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); window.open(provider.api_key_url, '_blank', 'noopener,noreferrer'); }}>
                        <ExternalLink size={14} className="mr-1" /> Manage
                      </Button>
                    )}
                    {expandedProvider === provider.id ? (
                      <ChevronDown size={18} className="text-muted" />
                    ) : (
                      <ChevronRight size={18} className="text-muted" />
                    )}
                  </div>
                </div>

                {/* Expanded key list */}
                {expandedProvider === provider.id && (
                  <div className="mt-4 pt-4 border-t border-hairline space-y-2">
                    {provider.keys.map(key => (
                      <div key={key.id} className="flex items-center justify-between py-2 px-3 bg-canvas border border-hairline">
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-sm">{key.key_prefix}••••••••</span>
                          <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium border ${statusStyles[key.status] || statusStyles.active}`}>
                            {key.status}
                          </span>
                        </div>
                        <div className="flex items-center gap-4 text-sm text-muted">
                          <span>{key.account_email}</span>
                          {key.account_name && <span>({key.account_name})</span>}
                          {key.creator_name && <span>by {key.creator_name}</span>}
                          <span>{key.last_used_at ? `Used ${new Date(key.last_used_at).toLocaleDateString()}` : 'Never used'}</span>
                        </div>
                      </div>
                    ))}
                    <Button variant="ghost" size="sm" onClick={() => openAddModal(provider)}>
                      <Plus size={14} className="mr-1" />
                      Add another key
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}

        {/* Empty providers */}
        {filteredEmpty.length > 0 && (
          <div className="space-y-4">
            <h2 className="text-lg font-medium flex items-center gap-2">
              <AlertCircle size={20} className="text-muted" />
              {activeAccountId ? `Not connected for ${activeAccount.email}` : 'Available'} ({filteredEmpty.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredEmpty.map(provider => (
                <Card key={provider.id}>
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 flex items-center justify-center text-lg border ${categoryColors[provider.category] || categoryColors.other}`}>
                      {categoryIcons[provider.category] || '⚡'}
                    </div>
                    <div className="flex-1">
                      <h3 className="font-medium text-sm">{provider.name}</h3>
                      <span className="text-xs font-mono uppercase tracking-wider text-muted">
                        {provider.category}
                      </span>
                    </div>
                  </div>
                  <div className="mt-4 flex gap-2">
                    {provider.api_key_url && (
                      <Button
                        variant="brand"
                        size="sm"
                        className="flex-1"
                        onClick={() => window.open(provider.api_key_url, '_blank', 'noopener,noreferrer')}
                        title={`Open ${provider.name} to create an API key`}
                      >
                        <ExternalLink size={14} className="mr-1.5" />
                        Get API Key
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="sm"
                      className="flex-1"
                      onClick={() => openAddModal(provider)}
                    >
                      <Plus size={14} className="mr-1.5" />
                      Add Key
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* No results */}
        {filteredConnected.length === 0 && filteredEmpty.length === 0 && (
          <Card>
            <CardContent className="text-center py-12">
              <AlertCircle className="mx-auto text-muted mb-4" size={48} />
              <p className="text-muted mb-4">No providers found matching your search</p>
              <Button variant="secondary" onClick={() => { setSearch(''); setFilter('all'); }}>
                Clear filters
              </Button>
            </CardContent>
          </Card>
        )}
        </>
      )}

      {/* Inline Add Key Modal */}
      <Modal
        isOpen={!!addModal}
        onClose={() => setAddModal(null)}
        title={`Add ${addModal?.name || ''} Key`}
      >
        {addModal && (
          <form onSubmit={handleAddKey} className="space-y-4">
            {addModal.api_key_url && (
              <p className="text-sm text-muted flex items-start gap-2 bg-canvas border border-hairline p-3">
                <ExternalLink size={16} className="shrink-0 mt-0.5 text-brand" />
                <span>
                  Don't have a key yet?{' '}
                  <a
                    href={addModal.api_key_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-brand underline hover:opacity-80 font-medium"
                  >
                    Get one from {addModal.name}
                  </a>{' '}
                  in a new tab, then paste it below.
                </span>
              </p>
            )}

            <div className="space-y-1">
              <label className="block text-sm font-medium text-ink">Account</label>
              <select
                required
                value={form.account_id}
                onChange={(e) => setForm({ ...form, account_id: e.target.value })}
                className="w-full px-3 py-2 border border-hairline bg-white text-ink focus:outline-none focus:border-ink"
              >
                <option value="">Select an account</option>
                {accounts.map(a => (
                  <option key={a.id} value={a.id}>
                    {a.email}{a.name ? ` (${a.name})` : ''}
                  </option>
                ))}
              </select>
              {activeAccountId && (
                <p className="text-xs text-muted">Pre-selected from the account filter. Keys will be saved under this account.</p>
              )}
            </div>

            <Input
              label="API Key"
              required
              autoFocus
              type="password"
              value={form.key_value}
              onChange={(e) => setForm({ ...form, key_value: e.target.value })}
              placeholder="Paste your API key here..."
            />

            <Input
              label="Account Name (optional)"
              value={form.account_name}
              onChange={(e) => setForm({ ...form, account_name: e.target.value })}
              placeholder="e.g., My Work Account"
            />

            {saveError && (
              <p className="text-sm text-error bg-error/5 border border-error/20 p-2">{saveError}</p>
            )}

            <div className="flex gap-2 pt-2">
              <Button type="submit" className="flex-1" disabled={saving}>
                <Save size={16} className="mr-2" />
                {saving ? 'Saving...' : 'Save Key'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setAddModal(null)}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}