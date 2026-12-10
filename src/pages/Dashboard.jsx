import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Key, Server, Users, Share2, Activity, ArrowRight } from 'lucide-react';
import api from '../utils/api';
import Card, { CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import Badge from '../components/ui/Badge';

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const res = await api.get('/dashboard/stats');
      setStats(res.data.stats);
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted">Loading dashboard...</div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-medium tracking-tight">Dashboard</h1>
        <p className="text-muted mt-1">Overview of your API key management</p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="flex items-center gap-4">
            <div className="p-3 bg-brand/10">
              <Key className="text-brand" size={24} />
            </div>
            <div>
              <p className="text-2xl font-medium">{stats?.total_keys || 0}</p>
              <p className="text-sm text-muted">Total Keys</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4">
            <div className="p-3 bg-green-100">
              <Server className="text-green-600" size={24} />
            </div>
            <div>
              <p className="text-2xl font-medium">{stats?.total_providers || 0}</p>
              <p className="text-sm text-muted">Providers</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4">
            <div className="p-3 bg-blue-100">
              <Users className="text-blue-600" size={24} />
            </div>
            <div>
              <p className="text-2xl font-medium">{stats?.total_users || 0}</p>
              <p className="text-sm text-muted">Team Members</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4">
            <div className="p-3 bg-amber-100">
              <Share2 className="text-amber-600" size={24} />
            </div>
            <div>
              <p className="text-2xl font-medium">{stats?.total_shares || 0}</p>
              <p className="text-sm text-muted">Active Shares</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Key status breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>Key Status</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="flex items-center gap-3">
              <Badge variant="active">Active</Badge>
              <span className="text-lg font-medium">{stats?.active_keys || 0}</span>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="inactive">Inactive</Badge>
              <span className="text-lg font-medium">{stats?.inactive_keys || 0}</span>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="shared">Shared</Badge>
              <span className="text-lg font-medium">{stats?.shared_keys || 0}</span>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="expired">Expired</Badge>
              <span className="text-lg font-medium">{stats?.expired_keys || 0}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Two column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Keys by provider */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Keys by Provider</CardTitle>
            <Link to="/providers" className="text-sm text-muted hover:text-ink flex items-center gap-1">
              View all <ArrowRight size={14} />
            </Link>
          </CardHeader>
          <CardContent>
            {stats?.keys_by_provider?.length > 0 ? (
              <div className="space-y-3">
                {stats.keys_by_provider.map((provider, index) => (
                  <div key={index} className="flex items-center justify-between">
                    <span className="text-sm">{provider.name}</span>
                    <div className="flex items-center gap-2">
                      <div className="w-32 h-2 bg-hairline">
                        <div 
                          className="h-full bg-brand"
                          style={{ 
                            width: `${(provider.count / Math.max(...stats.keys_by_provider.map(p => p.count))) * 100}%` 
                          }}
                        />
                      </div>
                      <span className="text-sm font-mono w-8 text-right">{provider.count}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">No keys added yet</p>
            )}
          </CardContent>
        </Card>

        {/* Recent keys */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Recent Keys</CardTitle>
            <Link to="/keys" className="text-sm text-muted hover:text-ink flex items-center gap-1">
              View all <ArrowRight size={14} />
            </Link>
          </CardHeader>
          <CardContent>
            {stats?.recent_keys?.length > 0 ? (
              <div className="space-y-3">
                {stats.recent_keys.map((key) => (
                  <div key={key.id} className="flex items-center justify-between py-2 border-b border-hairline last:border-0">
                    <div className="flex items-center gap-3">
                      <Badge variant={key.status}>{key.status}</Badge>
                      <div>
                        <p className="text-sm font-medium">{key.provider_name}</p>
                        <p className="text-xs text-muted">{key.key_prefix}••••••••</p>
                      </div>
                    </div>
                    <span className="text-xs text-muted">{key.account_email}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">No keys added yet</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quick actions */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link 
              to="/keys" 
              className="flex items-center gap-3 p-4 border border-hairline hover:bg-hairline transition-colors"
            >
              <Key size={20} className="text-brand" />
              <div>
                <p className="font-medium">Add API Key</p>
                <p className="text-sm text-muted">Add a new provider key</p>
              </div>
            </Link>
            
            <Link 
              to="/providers" 
              className="flex items-center gap-3 p-4 border border-hairline hover:bg-hairline transition-colors"
            >
              <Server size={20} className="text-brand" />
              <div>
                <p className="font-medium">Add Provider</p>
                <p className="text-sm text-muted">Register a new provider</p>
              </div>
            </Link>
            
            <Link 
              to="/sharing" 
              className="flex items-center gap-3 p-4 border border-hairline hover:bg-hairline transition-colors"
            >
              <Share2 size={20} className="text-brand" />
              <div>
                <p className="font-medium">Share Key</p>
                <p className="text-sm text-muted">Generate shareable link</p>
              </div>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}