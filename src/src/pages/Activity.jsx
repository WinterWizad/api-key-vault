import { useState, useEffect } from 'react';
import { Eye, Copy, Share2, Plus, Trash2, RefreshCw } from 'lucide-react';
import api from '../utils/api';
import Card, { CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';

const actionIcons = {
  view: Eye,
  copy: Copy,
  share: Share2,
  create: Plus,
  delete: Trash2,
  assign: RefreshCw,
  unassign: RefreshCw,
  status_change: RefreshCw,
  invite: Plus,
  role_change: RefreshCw,
};

const actionColors = {
  view: 'text-blue-600',
  copy: 'text-green-600',
  share: 'text-amber-600',
  create: 'text-brand',
  delete: 'text-red-600',
  assign: 'text-purple-600',
  unassign: 'text-purple-600',
  status_change: 'text-gray-600',
  invite: 'text-blue-600',
  role_change: 'text-gray-600',
};

export default function Activity() {
  const [activities, setActivities] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const limit = 20;

  useEffect(() => {
    fetchActivities();
  }, [page]);

  const fetchActivities = async () => {
    try {
      const res = await api.get(`/dashboard/activity?limit=${limit}&offset=${(page - 1) * limit}`);
      setActivities(res.data.activities);
      setTotal(res.data.total);
    } catch (error) {
      console.error('Failed to fetch activities:', error);
    } finally {
      setLoading(false);
    }
  };

  const totalPages = Math.ceil(total / limit);

  const formatAction = (action) => {
    return action.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };

  const formatTime = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted">Loading activity...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-medium tracking-tight">Activity</h1>
          <p className="text-muted mt-1">Audit trail of all key actions</p>
        </div>
        <Button variant="secondary" onClick={fetchActivities}>
          <RefreshCw size={16} className="mr-2" />
          Refresh
        </Button>
      </div>

      {/* Activity list */}
      {activities.length > 0 ? (
        <Card>
          <CardContent>
            <div className="space-y-4">
              {activities.map((activity) => {
                const Icon = actionIcons[activity.action] || RefreshCw;
                const iconColor = actionColors[activity.action] || 'text-gray-600';

                return (
                  <div key={activity.id} className="flex items-start gap-4 pb-4 border-b border-hairline last:border-0">
                    <div className={`p-2 bg-canvas ${iconColor}`}>
                      <Icon size={16} />
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{activity.user_name || 'System'}</span>
                        <span className="text-muted">{formatAction(activity.action).toLowerCase()}</span>
                        {activity.key_prefix && (
                          <span className="font-mono text-sm">{activity.key_prefix}••••</span>
                        )}
                        {activity.provider_name && (
                          <span className="text-muted">on {activity.provider_name}</span>
                        )}
                      </div>
                      {activity.details && (
                        <p className="text-sm text-muted mt-1">{activity.details}</p>
                      )}
                      <div className="flex items-center gap-4 mt-2 text-xs text-muted">
                        <span>{formatTime(activity.created_at)}</span>
                        {activity.ip_address && <span>IP: {activity.ip_address}</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="text-center py-12">
            <p className="text-muted">No activity recorded yet</p>
          </CardContent>
        </Card>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted">
            Showing {(page - 1) * limit + 1} to {Math.min(page * limit, total)} of {total} activities
          </p>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
            >
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}