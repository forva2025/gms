import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Trash2, Eye, EyeOff, Loader } from 'lucide-react';
import '../styles/global.css';

export default function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ username: 'admin', password: 'admin123' });
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);

  // Already logged in
  React.useEffect(() => {
    if (user) navigate('/dashboard');
  }, [user, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    const result = await login(form.username, form.password);
    setLoading(false);
    if (result.success) {
      const redirects = {
        driver: '/my-tasks',
        citizen: '/reports',
      };
      navigate(redirects[result.user.role] || '/dashboard');
    }
  };

  return (
    <div className="login-page">
      <div className="login-card">
        {/* Logo */}
        <div className="login-logo">
          <div className="login-logo__icon">
            <Trash2 size={22} />
          </div>
          <div>
            <div className="login-logo__text">GMS</div>
            <div className="login-logo__sub">CITY GARBAGE MANAGEMENT</div>
          </div>
        </div>

        <h1 className="login-title">Sign in to your account</h1>
        <p className="login-sub">Enter your credentials to access the system</p>

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Username</label>
            <input
              className="form-input"
              type="text"
              value={form.username}
              onChange={e => setForm(f => ({ ...f, username: e.target.value }))}
              placeholder="Enter username"
              required
              autoFocus
            />
          </div>

          <div className="form-group">
            <label className="form-label">Password</label>
            <div style={{ position: 'relative' }}>
              <input
                className="form-input w-full"
                type={showPw ? 'text' : 'password'}
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                placeholder="Enter password"
                required
                style={{ paddingRight: '40px' }}
              />
              <button
                type="button"
                onClick={() => setShowPw(!showPw)}
                style={{
                  position: 'absolute', right: '10px', top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none', border: 'none',
                  color: 'var(--text-muted)', cursor: 'pointer',
                }}
              >
                {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button
            className="btn btn--primary"
            type="submit"
            disabled={loading}
            style={{ justifyContent: 'center', padding: '10px' }}
          >
            {loading ? <Loader size={16} className="spinner--sm" /> : 'Sign In'}
          </button>
        </form>

        <div className="login-hint">
          <div style={{ marginBottom: 6, color: 'var(--text-muted)', fontWeight: 600, fontSize: '0.7rem', letterSpacing: '0.5px', textTransform: 'uppercase' }}>Demo Credentials</div>
          <div><strong>admin</strong> / admin123 — Full admin access</div>
          <div><strong>dispatcher1</strong> / pass123 — Dispatcher role</div>
          <div><strong>driver1</strong> / pass123 — Driver mobile view</div>
        </div>
      </div>
    </div>
  );
}
