import { useState, useEffect } from 'react';
import { Copy, Trash2, ExternalLink, Check } from 'lucide-react';
import api from '../utils/api';
import Card, { CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';

export default function Sharing() {
  const [tokens, setTokens] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    fetchTokens();
  }, []);

  const fetchTokens = async () => {
    try {
      const res = await api.get('/sharing/tokens');
      setTokens(res.data.tokens);
    } catch (error) {
      console.error('Failed to fetch tokens:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = (token, id) => {
    const shareUrl = `${window.location.origin}/shared/${token}`;
    navigator.clipboard.writeText(shareUrl);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to revoke this share token?')) return;
    try {
      await api.delete(`/sharing/tokens/${id}`);
      fetchTokens();
    } catch (error) {
      console.error('Failed to delete token:', error);
    }
  };

  const isExpired = (expiresAt) => {
    return new Date(expiresAt) < new Date();
  };

  const isMaxedOut = (token) => {
    return token.max_uses && token.use_count >= token.max_uses;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted">Loading shared tokens...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-medium tracking-tight">Sharing</h1>
        <p className="text-muted mt-1">Manage your shared API key links</p>
      </div>

      {/* Info card */}
      <Card>
        <CardContent className="flex items-start gap-4">
          <div className="p-3 bg-brand/10">
            <ExternalLink className="text-brand" size={24} />
          </div>
          <div>
            <h3 className="font-medium">How Sharing Works</h3>
            <p className="text-sm text-muted mt-1">
              Generate shareable links from the Keys page. Each link can have an expiration time and usage limit. 
              Recipients can view and copy the API key without needing an account.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Tokens list */}
      {tokens.length > 0 ? (
        <div className="space-y-4">
          {tokens.map((token) => {
            const expired = isExpired(token.expires_at);
            const maxedOut = isMaxedOut(token);
            const inactive = expired || maxedOut;

            return (
              <Card key={token.id} className={inactive ? 'opacity-60' : ''}>
                <CardContent className="flex flex-col md:flex-row md:items-center gap-4">
                  {/* Token info */}
                  <div className="flex-1">
                    <div className="flex items-center gap-3">
                      <Badge variant={expired ? 'expired' : maxedOut ? 'inactive' : 'active'}>
                        {expired ? 'Expired' : maxedOut ? 'Max Uses' : 'Active'}
                      </Badge>
                      <h3 className="font-medium">{token.provider_name}</h3>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-sm text-muted">
                      <span>{token.key_prefix}••••••••</span>
                      <span>Created by {token.creator_name}</span>
                      <span>Expires {new Date(token.expires_at).toLocaleString()}</span>
                      <span>Uses: {token.use_count}{token.max_uses ? `/${token.max_uses}` : ''}</span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCopyLink(token.token, token.id)}
                      disabled={inactive}
                      title="Copy share link"
                    >
                      {copiedId === token.id ? (
                        <Check size={16} className="text-green-600" />
                      ) : (
                        <Copy size={16} />
                      )}
                    </Button>
                    
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(token.id)}
                      title="Revoke link"
                      className="text-muted hover:text-error"
                    >
                      <Trash2 size={16} />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="text-center py-12">
            <p className="text-muted mb-4">No shared tokens yet</p>
            <p className="text-sm text-muted">
              Go to the Keys page and click the share icon on any key to generate a shareable link.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}