import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/layout/Layout';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import MyApis from './pages/MyApis';
import Providers from './pages/Providers';
import Keys from './pages/Keys';
import Sharing from './pages/Sharing';
import Users from './pages/Users';
import Activity from './pages/Activity';
import SharedKey from './pages/SharedKey';
import Accounts from './pages/Accounts';

function PrivateRoute({ children }) {
  const { user, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="text-muted">Loading...</div>
      </div>
    );
  }
  
  return user ? children : <Navigate to="/login" />;
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="text-muted">Loading...</div>
      </div>
    );
  }
  
  return user ? <Navigate to="/" /> : children;
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          {/* Public routes */}
          <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
          <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
          <Route path="/shared/:token" element={<SharedKey />} />
          
          {/* Private routes */}
          <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
            <Route index element={<Dashboard />} />
            <Route path="my-apis" element={<MyApis />} />
            <Route path="accounts" element={<Accounts />} />
            <Route path="providers" element={<Providers />} />
            <Route path="keys" element={<Keys />} />
            <Route path="sharing" element={<Sharing />} />
            <Route path="users" element={<Users />} />
            <Route path="activity" element={<Activity />} />
          </Route>
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;