import { useState, useEffect } from 'react';
import { Plus, Trash2, Shield, User } from 'lucide-react';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import Card, { CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';

export default function Users() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteData, setInviteData] = useState({ name: '', email: '', role: 'user' });
  const [tempPassword, setTempPassword] = useState(null);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const res = await api.get('/users');
      setUsers(res.data.users);
    } catch (error) {
      console.error('Failed to fetch users:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/users/invite', inviteData);
      setTempPassword(res.data.temp_password);
      fetchUsers();
    } catch (error) {
      console.error('Failed to invite user:', error);
    }
  };

  const handleRoleChange = async (userId, role) => {
    try {
      await api.put(`/users/${userId}/role`, { role });
      fetchUsers();
    } catch (error) {
      console.error('Failed to update role:', error);
    }
  };

  const handleDelete = async (userId) => {
    if (!confirm('Are you sure you want to remove this user?')) return;
    try {
      await api.delete(`/users/${userId}`);
      fetchUsers();
    } catch (error) {
      console.error('Failed to delete user:', error);
    }
  };

  const getRoleBadge = (role) => {
    switch (role) {
      case 'owner':
        return <Badge variant="shared">Owner</Badge>;
      case 'admin':
        return <Badge variant="active">Admin</Badge>;
      default:
        return <Badge variant="default">User</Badge>;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-muted">Loading users...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-medium tracking-tight">Users</h1>
          <p className="text-muted mt-1">Manage team members and access</p>
        </div>
        {(currentUser.role === 'owner' || currentUser.role === 'admin') && (
          <Button onClick={() => setShowInviteModal(true)}>
            <Plus size={18} className="mr-2" />
            Invite User
          </Button>
        )}
      </div>

      {/* Users list */}
      {users.length > 0 ? (
        <div className="space-y-4">
          {users.map((user) => (
            <Card key={user.id}>
              <CardContent className="flex flex-col md:flex-row md:items-center gap-4">
                {/* User info */}
                <div className="flex items-center gap-4 flex-1">
                  <div className="w-12 h-12 bg-brand flex items-center justify-center text-white text-lg font-medium">
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-medium">{user.name}</h3>
                      {getRoleBadge(user.role)}
                      {user.id === currentUser.id && (
                        <span className="text-xs text-muted">(You)</span>
                      )}
                    </div>
                    <p className="text-sm text-muted">{user.email}</p>
                    <div className="flex items-center gap-4 mt-1 text-xs text-muted">
                      <span>Keys created: {user.key_count}</span>
                      <span>Keys assigned: {user.assigned_count}</span>
                      <span>Joined {new Date(user.created_at).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>

                {/* Actions */}
                {currentUser.role === 'owner' && user.id !== currentUser.id && (
                  <div className="flex items-center gap-2">
                    <select
                      value={user.role}
                      onChange={(e) => handleRoleChange(user.id, e.target.value)}
                      className="px-2 py-1 text-sm border border-hairline bg-white"
                    >
                      <option value="user">User</option>
                      <option value="admin">Admin</option>
                      <option value="owner">Owner</option>
                    </select>
                    
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(user.id)}
                      title="Remove user"
                      className="text-muted hover:text-error"
                    >
                      <Trash2 size={16} />
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="text-center py-12">
            <p className="text-muted mb-4">No users yet</p>
            <Button onClick={() => setShowInviteModal(true)}>
              <Plus size={18} className="mr-2" />
              Invite Your First Team Member
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Invite Modal */}
      <Modal
        isOpen={showInviteModal}
        onClose={() => {
          setShowInviteModal(false);
          setInviteData({ name: '', email: '', role: 'user' });
          setTempPassword(null);
        }}
        title={tempPassword ? 'User Invited' : 'Invite User'}
      >
        {tempPassword ? (
          <div className="space-y-4">
            <div className="p-4 bg-green-50 border border-green-200 text-green-700 text-sm">
              User invited successfully! Share this temporary password with them:
            </div>
            <div className="p-4 bg-canvas border border-hairline font-mono text-lg text-center">
              {tempPassword}
            </div>
            <p className="text-sm text-muted">
              The user should change this password after their first login.
            </p>
            <Button 
              className="w-full"
              onClick={() => {
                navigator.clipboard.writeText(tempPassword);
                alert('Password copied to clipboard!');
              }}
            >
              Copy Password
            </Button>
          </div>
        ) : (
          <form onSubmit={handleInvite} className="space-y-4">
            <Input
              label="Name"
              value={inviteData.name}
              onChange={(e) => setInviteData({ ...inviteData, name: e.target.value })}
              required
              placeholder="Team member's name"
            />
            
            <Input
              label="Email"
              type="email"
              value={inviteData.email}
              onChange={(e) => setInviteData({ ...inviteData, email: e.target.value })}
              required
              placeholder="colleague@example.com"
            />
            
            <div className="space-y-1">
              <label className="block text-sm font-medium text-ink">Role</label>
              <select
                value={inviteData.role}
                onChange={(e) => setInviteData({ ...inviteData, role: e.target.value })}
                className="w-full px-3 py-2 border border-hairline bg-white text-ink focus:outline-none focus:border-ink"
              >
                <option value="user">User - Can view and copy assigned keys</option>
                <option value="admin">Admin - Can manage keys and invite users</option>
              </select>
            </div>

            <div className="flex gap-2 pt-4">
              <Button type="submit" className="flex-1">
                Send Invitation
              </Button>
              <Button 
                type="button" 
                variant="secondary"
                onClick={() => {
                  setShowInviteModal(false);
                  setInviteData({ name: '', email: '', role: 'user' });
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}