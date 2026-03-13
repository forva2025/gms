import React, { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import {
  LayoutDashboard, Map, Truck, Calendar, ClipboardList,
  MessageSquare, BarChart3, Settings, LogOut, Menu, X,
  Bell, Trash2, ChevronDown, User
} from 'lucide-react';

const NAV_ITEMS = [
  { path: '/dashboard',   label: 'Dashboard',       icon: LayoutDashboard, roles: ['admin','operations_manager','dispatcher','driver','citizen'] },
  { path: '/bins',        label: 'Bin Map',          icon: Map,             roles: ['admin','operations_manager','dispatcher','driver'] },
  { path: '/fleet',       label: 'Fleet & Drivers',  icon: Truck,           roles: ['admin','operations_manager','dispatcher'] },
  { path: '/scheduling',  label: 'Scheduling',       icon: Calendar,        roles: ['admin','operations_manager','dispatcher'] },
  { path: '/collections', label: 'Collections',      icon: ClipboardList,   roles: ['admin','operations_manager','dispatcher','driver'] },
  { path: '/reports',     label: 'Citizen Reports',  icon: MessageSquare,   roles: ['admin','operations_manager','dispatcher'] },
  { path: '/analytics',   label: 'Analytics',        icon: BarChart3,       roles: ['admin','operations_manager'] },
  { path: '/my-tasks',    label: 'My Tasks',         icon: ClipboardList,   roles: ['driver'] },
];

const ROLE_COLORS = {
  admin: '#10b981',
  operations_manager: '#3b82f6',
  dispatcher: '#8b5cf6',
  driver: '#f59e0b',
  citizen: '#6b7280',
};

const ROLE_LABELS = {
  admin: 'Administrator',
  operations_manager: 'Ops Manager',
  dispatcher: 'Dispatcher',
  driver: 'Driver',
  citizen: 'Citizen',
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter(item => item.roles.includes(user?.role));

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="layout">
      {/* Sidebar */}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar--open' : 'sidebar--collapsed'}`}>
        {/* Brand */}
        <div className="sidebar__brand">
          <div className="sidebar__logo">
            <Trash2 size={22} />
          </div>
          {sidebarOpen && (
            <div className="sidebar__brand-text">
              <span className="sidebar__brand-name">GMS</span>
              <span className="sidebar__brand-sub">City Management</span>
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav className="sidebar__nav">
          {visibleNav.map(item => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => `sidebar__nav-item ${isActive ? 'sidebar__nav-item--active' : ''}`}
              title={!sidebarOpen ? item.label : undefined}
            >
              <item.icon size={20} className="sidebar__nav-icon" />
              {sidebarOpen && <span className="sidebar__nav-label">{item.label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* User section */}
        {sidebarOpen && (
          <div className="sidebar__user">
            <div
              className="sidebar__user-info"
              onClick={() => setUserMenuOpen(!userMenuOpen)}
            >
              <div className="sidebar__avatar">
                {user?.full_name?.[0] || user?.username?.[0] || 'U'}
              </div>
              <div className="sidebar__user-details">
                <span className="sidebar__user-name">{user?.full_name || user?.username}</span>
                <span
                  className="sidebar__user-role"
                  style={{ color: ROLE_COLORS[user?.role] }}
                >
                  {ROLE_LABELS[user?.role] || user?.role}
                </span>
              </div>
              <ChevronDown size={14} className={`sidebar__chevron ${userMenuOpen ? 'rotate' : ''}`} />
            </div>
            {userMenuOpen && (
              <div className="sidebar__user-menu">
                <button className="sidebar__user-menu-item" onClick={handleLogout}>
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        )}
      </aside>

      {/* Main content */}
      <div className="main">
        {/* Top bar */}
        <header className="topbar">
          <button
            className="topbar__toggle"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="topbar__right">
            <button className="topbar__icon-btn">
              <Bell size={18} />
              <span className="topbar__badge">3</span>
            </button>
            <div className="topbar__divider" />
            <div className="topbar__user">
              <div className="topbar__avatar">
                {user?.full_name?.[0] || 'U'}
              </div>
              <span className="topbar__username">{user?.full_name || user?.username}</span>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
