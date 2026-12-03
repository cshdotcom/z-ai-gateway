'use client';

import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from '@/components/admin/auth-provider';
import LoginForm from '@/components/admin/login-form';
import Sidebar from '@/components/admin/sidebar';
import Dashboard from '@/components/admin/dashboard';
import SdkConfigs from '@/components/admin/sdk-configs';
import ApiKeys from '@/components/admin/api-keys';
import UsageLogs from '@/components/admin/usage-logs';
import ApiTester from '@/components/admin/api-tester';
import ApiDocs from '@/components/admin/api-docs';
import ModelCheck from '@/components/admin/model-check';
import UserGroups from '@/components/admin/user-groups';
import AdminSettings from '@/components/admin/admin-settings';

type Page = 'dashboard' | 'sdk-configs' | 'api-keys' | 'user-groups' | 'admin-settings' | 'usage-logs' | 'api-tester' | 'api-docs' | 'model-check';

function AppContent() {
  const { isAuthenticated } = useAuth();
  const [currentPage, setCurrentPage] = useState<Page>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Listen for navigation events from API Docs "Try it" button
  useEffect(() => {
    const handleNavigateToTester = () => {
      setCurrentPage('api-tester');
    };
    window.addEventListener('navigate-to-tester', handleNavigateToTester);
    return () => window.removeEventListener('navigate-to-tester', handleNavigateToTester);
  }, []);

  if (!isAuthenticated) {
    return <LoginForm />;
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard': return <Dashboard />;
      case 'sdk-configs': return <SdkConfigs />;
      case 'api-keys': return <ApiKeys />;
      case 'usage-logs': return <UsageLogs />;
      case 'api-tester': return <ApiTester />;
      case 'api-docs': return <ApiDocs />;
      case 'model-check': return <ModelCheck />;
      case 'user-groups': return <UserGroups />;
      case 'admin-settings': return <AdminSettings />;
      default: return <Dashboard />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-900">
      <Sidebar
        currentPage={currentPage}
        onPageChange={setCurrentPage}
        mobileOpen={mobileMenuOpen}
        onMobileOpen={() => setMobileMenuOpen(true)}
        onMobileClose={() => setMobileMenuOpen(false)}
      />
      {/* Main content: ml-64 on desktop, pt-14 on mobile for top bar */}
      <main className="md:ml-64 pt-14 md:pt-0 p-4 md:p-8 min-h-screen">
        {renderPage()}
      </main>
    </div>
  );
}

export default function Home() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
