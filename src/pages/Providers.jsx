import { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, ExternalLink } from 'lucide-react';
import api from '../utils/api';
import Card, { CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Modal from '../components/ui/Modal';

const defaultProviders = [
  { name: 'OpenAI', base_url: 'https://api.openai.com/v1', docs_url: 'https://platform.openai.com/docs' },
  { name: 'Anthropic', base_url: 'https://api.anthropic.com', docs_url: 'https://docs.anthropic.com' },
  { name: 'Google', base_url: 'https://generativelanguage.googleapis.com', docs_url: 'https://ai.google.dev/docs' },
  { name: 'Groq', base_url: 'https://api.groq.com/openai/v1', docs_url: 'https://console.groq.com/docs' },
  { name: 'Mistral', base_url: 'https://api.mistral.ai/v1', docs_url: 'https://docs.mistral.ai' },
  { name: 'Cohere', base_url: 'https://api.cohere.ai/v1', docs_url: 'https://docs.cohere.com' },
  { name: 'HuggingFace', base_url: 'https://api-inference.huggingface.co', docs_url: 'https://huggingface.co/docs/api-inference' },
  { name: 'OpenRouter', base_url: 'https://openrouter.ai/api/v1', docs_url: 'https://openrouter.ai/docs' },
];

export default function Providers() {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingProvider, setEditingProvider] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    base_url: '',
    docs_url: '',
    api_key_url: '',
    category: 'llm'
  });

  useEffect(() => {
    fetchProviders();
  }, []);

  const fetchProviders = async () => {
    try {
      const res = await api.get('/providers');
      setProviders(res.data.providers);
    } catch (error) {
      console.error('Failed to fetch providers:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingProvider) {
        await api.put(`/providers/${editingProvider.id}`, formData);
      } else {
        await api.post('/providers', formData);
      }
      setShowModal(false);
      setEditingProvider(null);
      setFormData({ name: '', base_url: '', docs_url: '', api_key_url: '', category: 'llm' });
      fetchProviders();
    } catch (error) {
      console.error('Failed to save provider:', error);
    }
  };

  const handleEdit = (provider) => {
    setEditingProvider(provider);
    setFormData({
      name: provider.name,
      base_url: provider.base_url || '',
      docs_url: provider.docs_url || '',
      api_key_url: provider.api_key_url || '',
      category: provider.category || 'llm'
    });
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this provider?')) return;
    try {
      await api.delete(`/providers/${id}`);
      fetchProviders();
    } catch (error) {
      console.error('Failed to delete provider:', error);
    }
  };

  const addDefaultProviders = async () => {
    for (const provider of defaultProviders) {
      try {
        await api.post('/providers', provider);
      } catch (error) {
        // Ignore duplicates
      }
    }
    fetchProviders();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted">Loading providers...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-medium tracking-tight">Providers</h1>
          <p className="text-muted mt-1">Manage your API providers</p>
        </div>
        <div className="flex gap-2">
          {providers.length === 0 && (
            <Button variant="secondary" onClick={addDefaultProviders}>
              Add Defaults
            </Button>
          )}
          <Button onClick={() => setShowModal(true)}>
            <Plus size={18} className="mr-2" />
            Add Provider
          </Button>
        </div>
      </div>

      {/* Providers grid */}
      {providers.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {providers.map((provider) => (
            <Card key={provider.id}>
              <CardHeader className="flex items-start justify-between">
                <div>
                  <CardTitle>{provider.name}</CardTitle>
                  <p className="text-xs text-muted font-mono uppercase tracking-wider mt-1">
                    {provider.category}
                  </p>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => handleEdit(provider)}
                    className="p-2 hover:bg-hairline transition-colors"
                  >
                    <Edit2 size={16} />
                  </button>
                  <button
                    onClick={() => handleDelete(provider.id)}
                    className="p-2 hover:bg-hairline transition-colors text-muted hover:text-error"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">Keys:</span>
                    <span className="text-sm">{provider.key_count}</span>
                  </div>
                  {provider.base_url && (
                    <div className="flex items-center gap-2 text-sm text-muted">
                      <ExternalLink size={14} />
                      <span className="truncate">{provider.base_url}</span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="text-center py-12">
            <p className="text-muted mb-4">No providers added yet</p>
            <Button onClick={() => setShowModal(true)}>
              <Plus size={18} className="mr-2" />
              Add Your First Provider
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Add/Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => {
          setShowModal(false);
          setEditingProvider(null);
          setFormData({ name: '', base_url: '', docs_url: '', category: 'llm' });
        }}
        title={editingProvider ? 'Edit Provider' : 'Add Provider'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Name"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            required
            placeholder="e.g., OpenAI"
          />
          
          <Input
            label="Base URL"
            value={formData.base_url}
            onChange={(e) => setFormData({ ...formData, base_url: e.target.value })}
            placeholder="https://api.openai.com/v1"
          />
          
          <Input
            label="Documentation URL"
            value={formData.docs_url}
            onChange={(e) => setFormData({ ...formData, docs_url: e.target.value })}
            placeholder="https://platform.openai.com/docs"
          />
          
          <Input
            label="API Key Generation URL"
            value={formData.api_key_url}
            onChange={(e) => setFormData({ ...formData, api_key_url: e.target.value })}
            placeholder="https://platform.openai.com/api-keys"
          />
          
          <div className="space-y-1">
            <label className="block text-sm font-medium text-ink">Category</label>
            <select
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              className="w-full px-3 py-2 border border-hairline bg-white text-ink focus:outline-none focus:border-ink"
            >
              <option value="llm">LLM</option>
              <option value="embedding">Embedding</option>
              <option value="image">Image</option>
              <option value="audio">Audio</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div className="flex gap-2 pt-4">
            <Button type="submit" className="flex-1">
              {editingProvider ? 'Save Changes' : 'Add Provider'}
            </Button>
            <Button 
              type="button" 
              variant="secondary"
              onClick={() => {
                setShowModal(false);
                setEditingProvider(null);
                setFormData({ name: '', base_url: '', docs_url: '', category: 'llm' });
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}