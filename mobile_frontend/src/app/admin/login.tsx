import React from 'react';
import { router } from 'expo-router';
import { AdminLoginPage } from '../../admin/pages/AdminLoginPage';
import { AdminAuthProvider } from '../../admin/context/AdminAuthContext';
import { getStoredAdminUser } from '../../admin/services/adminApi';

export default function AdminLoginSubRoute() {
  return (
    <AdminAuthProvider>
      <AdminLoginPage
        onBackToHome={() => router.replace('/')}
        onLoginSuccess={() => {
          const user = getStoredAdminUser();
          const isSuperAdmin = Boolean(user?.is_super_admin || (user?.role || '').toUpperCase() === 'SUPER_ADMIN');
          router.replace(isSuperAdmin ? '/super-admin' : '/admin');
        }}
      />
    </AdminAuthProvider>
  );
}

