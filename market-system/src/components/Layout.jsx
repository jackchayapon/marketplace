import React, { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  Menu,
  X,
  LogOut,
  ChevronDown,
  Home,
  Users,
  Building,
  Calendar,
  ShoppingCart,
  Ticket,
  FileText,
  Share2,
  Settings,
  BarChart3,
  CheckCircle,
  Clock,
} from 'lucide-react';
import { useAuth } from '../lib/auth-context';
import { Button } from './ui';

// Navigation items per role
const navigationByRole = {
  admin: [
    { label: 'Dashboard', icon: Home, href: '/' },
    { label: 'User Management', icon: Users, href: '/users' },
    { label: 'Zones & Stalls', icon: Building, href: '/zones' },
    { label: 'Market Days', icon: Calendar, href: '/market-days' },
    { label: 'Audit Log', icon: FileText, href: '/audit-log' },
    { label: 'Settings', icon: Settings, href: '/settings' },
  ],
  manager: [
    { label: 'Dashboard', icon: Home, href: '/' },
    { label: 'Market Days', icon: Calendar, href: '/market-days' },
    { label: 'Bookings', icon: ShoppingCart, href: '/bookings' },
    { label: 'Entitlements', icon: CheckCircle, href: '/entitlements' },
    { label: 'Verification', icon: Clock, href: '/verification' },
    { label: 'Invoices', icon: FileText, href: '/invoices' },
    { label: 'Reports', icon: BarChart3, href: '/reports' },
  ],
  merchant: [
    { label: 'Dashboard', icon: Home, href: '/' },
    { label: 'My Bookings', icon: ShoppingCart, href: '/bookings' },
    { label: 'My Tickets', icon: Ticket, href: '/tickets' },
    { label: 'My Invoices', icon: FileText, href: '/invoices' },
    { label: 'Referrals', icon: Share2, href: '/referrals' },
    { label: 'Settings', icon: Settings, href: '/settings' },
  ],
  visitor: [
    { label: 'Dashboard', icon: Home, href: '/' },
    { label: 'Browse Market', icon: ShoppingCart, href: '/browse' },
    { label: 'My Tickets', icon: Ticket, href: '/tickets' },
    { label: 'My Invoices', icon: FileText, href: '/invoices' },
  ],
};

// Sidebar color classes per role
const roleColors = {
  admin: {
    bg: 'bg-gradient-to-b from-indigo-600 to-indigo-700',
    accent: 'text-indigo-100',
    hover: 'hover:bg-indigo-600',
    active: 'bg-indigo-800 text-white border-l-4 border-white',
  },
  manager: {
    bg: 'bg-gradient-to-b from-emerald-600 to-emerald-700',
    accent: 'text-emerald-100',
    hover: 'hover:bg-emerald-600',
    active: 'bg-emerald-800 text-white border-l-4 border-white',
  },
  merchant: {
    bg: 'bg-gradient-to-b from-blue-600 to-blue-700',
    accent: 'text-blue-100',
    hover: 'hover:bg-blue-600',
    active: 'bg-blue-800 text-white border-l-4 border-white',
  },
  visitor: {
    bg: 'bg-gradient-to-b from-gray-600 to-gray-700',
    accent: 'text-gray-100',
    hover: 'hover:bg-gray-600',
    active: 'bg-gray-800 text-white border-l-4 border-white',
  },
};

// Sidebar Navigation Component
function Sidebar({ isOpen, onClose, user, roleColor, navigation }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuth();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleNavigation = (href) => {
    navigate(href);
    onClose();
  };

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 md:hidden z-40"
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <div
        className={`fixed left-0 top-0 h-screen w-64 ${roleColor.bg} text-white transform transition-transform duration-300 md:relative md:translate-x-0 z-40 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Logo/Header */}
          <div className="p-6 border-b border-opacity-20 border-white">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold">Market System</h1>
                <p className={`text-xs ${roleColor.accent} mt-1`}>
                  {user?.role?.charAt(0).toUpperCase() + user?.role?.slice(1)}
                </p>
              </div>
              <button
                onClick={onClose}
                className="md:hidden text-white hover:opacity-80"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-1">
            {navigation.map((item) => {
              const isActive = location.pathname === item.href;
              const Icon = item.icon;

              return (
                <button
                  key={item.href}
                  onClick={() => handleNavigation(item.href)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors text-left text-sm font-medium ${
                    isActive
                      ? roleColor.active
                      : `text-white ${roleColor.hover}`
                  }`}
                >
                  <Icon size={20} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Logout Button */}
          <div className="p-4 border-t border-opacity-20 border-white">
            <Button
              onClick={handleLogout}
              variant="ghost"
              size="md"
              className={`w-full text-white hover:bg-white hover:bg-opacity-10 justify-center gap-2`}
            >
              <LogOut size={18} />
              <span>Logout</span>
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}

// Main Layout Component
export function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  // Show loading state
  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-50">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-gray-200 border-t-blue-600 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!user) {
    navigate('/login');
    return null;
  }

  const userRole = user.role || 'visitor';
  const roleColor = roleColors[userRole] || roleColors.visitor;
  const navigation = navigationByRole[userRole] || [];

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* Sidebar */}
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        user={user}
        roleColor={roleColor}
        navigation={navigation}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          {/* Left: Menu Button & Title */}
          <div className="flex items-center gap-4">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="md:hidden text-gray-600 hover:text-gray-900 transition-colors"
            >
              {sidebarOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
            <h2 className="text-xl font-semibold text-gray-900">
              Market Management System
            </h2>
          </div>

          {/* Right: User Info */}
          <div className="flex items-center gap-4">
            <div className="hidden sm:block text-right">
              <p className="text-sm font-medium text-gray-900">
                {user?.name || user?.email}
              </p>
              <p className="text-xs text-gray-500">
                {user?.role?.charAt(0).toUpperCase() + user?.role?.slice(1)}
              </p>
            </div>

            {/* User Avatar */}
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center text-white font-bold ${roleColor.bg}`}
            >
              {user?.name?.charAt(0) || user?.email?.charAt(0) || 'U'}
            </div>
          </div>
        </header>

        {/* Content Area */}
        <main className="flex-1 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default Layout;
