import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Copy, Check, AlertCircle, Clock, Key } from 'lucide-react';
import axios from 'axios';
import Card, { CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';

export default function SharedKey() {
  const { token } = useParams();
  const [keyData, setKeyData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    redeemToken();
  }, [token]);

  const redeemToken = async () => {
    try {
      const res = await axios.get(`/api/sharing/redeem/${token}`);
      setKeyData(res.data);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to redeem token');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(keyData.key);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="text-muted">Loading shared key...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardContent className="text-center py-8">
            <AlertCircle className="mx-auto text-error mb-4" size={48} />
            <h2 className="text-xl font-medium mb-2">Invalid or Expired Link</h2>
            <p className="text-muted">{error}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-medium tracking-tight">
            <span className="text-brand">API</span> Key Vault
          </h1>
          <p className="text-sm text-muted mt-2 font-mono uppercase tracking-widest">
            Shared Key
          </p>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Shared API Key</CardTitle>
              <Badge variant="active">Active</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3 p-4 bg-canvas border border-hairline">
              <Key size={20} className="text-muted" />
              <div className="flex-1 font-mono text-sm break-all">
                {keyData.key}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-muted">Provider</p>
                <p className="font-medium">{keyData.provider}</p>
              </div>
              <div>
                <p className="text-muted">Expires</p>
                <p className="font-medium flex items-center gap-1">
                  <Clock size={14} />
                  {new Date(keyData.expires_at).toLocaleString()}
                </p>
              </div>
            </div>

            <Button className="w-full" onClick={handleCopy}>
              {copied ? (
                <>
                  <Check size={18} className="mr-2" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy size={18} className="mr-2" />
                  Copy Key
                </>
              )}
            </Button>

            <p className="text-xs text-muted text-center">
              This key was shared via a secure link. Copy it before it expires.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}