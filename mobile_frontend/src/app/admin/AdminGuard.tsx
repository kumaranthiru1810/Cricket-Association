import React, { useState, useEffect } from 'react';
import { router, useLocalSearchParams, usePathname } from 'expo-router';
import { getCurrentUser } from '../../services/api';
import { getStoredAdminUser } from '../../admin/services/adminApi';
import { AdminLoginPage } from '../../admin/pages/AdminLoginPage';
import { SuperAdminLoginPage } from '../../admin/pages/SuperAdminLoginPage';

interface AdminGuardProps {
  children: (onExit: () => void) => React.ReactNode;
  requireSuperAdmin?: boolean;
}

export default function AdminGuard({ children, requireSuperAdmin = false }: AdminGuardProps) {
  const pathname = usePathname() || '';
  const searchParams = useLocalSearchParams();

  const getUser = () => getStoredAdminUser() || getCurrentUser();

  const checkIsSuperAdmin = (user: any) => {
    if (!user) return false;
    const role = (user.role || '').toUpperCase();
    return Boolean(user.is_super_admin || role === 'SUPER_ADMIN');
  };

  const checkIsAdmin = () => {
    const user = getUser();
    if (!user) return false;
    const role = (user.role || '').toUpperCase();
    if (requireSuperAdmin) {
      return checkIsSuperAdmin(user);
    }
    return role === 'ADMIN' || role === 'SUPER_ADMIN' || Boolean(user.is_super_admin);
  };

  const [isAdmin, setIsAdmin] = useState<boolean>(checkIsAdmin);
  const isSuperAdminUser = checkIsSuperAdmin(getUser());

  useEffect(() => {
    setIsAdmin(checkIsAdmin());
  }, [requireSuperAdmin]);

  useEffect(() => {
    if (!requireSuperAdmin && isAdmin && isSuperAdminUser && pathname.startsWith('/admin')) {
      const tabParam = typeof searchParams?.tab === 'string' ? searchParams.tab : undefined;
      const subPath = pathname.replace(/^\/admin\/?/, '');
      if (subPath && subPath !== 'login') {
        router.replace((`/super-admin/${subPath}${tabParam ? `?tab=${encodeURIComponent(tabParam)}` : ''}`) as any);
      } else {
        router.replace((`/super-admin${tabParam ? `?tab=${encodeURIComponent(tabParam)}` : ''}`) as any);
      }
    }
  }, [requireSuperAdmin, isAdmin, isSuperAdminUser, pathname, searchParams?.tab]);

  if (!requireSuperAdmin && isAdmin && isSuperAdminUser && pathname.startsWith('/admin')) {
    return null;
  }

  if (!isAdmin) {
    if (requireSuperAdmin) {
      return (
        <SuperAdminLoginPage
          onBackToHome={() => router.replace('/')}
          onGoToAdminLogin={() => router.replace('/admin-login')}
          onLoginSuccess={() => {
            setIsAdmin(true);
          }}
        />
      );
    }
    return (
      <AdminLoginPage
        onBackToHome={() => router.replace('/')}
        onLoginSuccess={() => {
          setIsAdmin(true);
        }}
      />
    );
  }

  return <>{children(() => setIsAdmin(false))}</>;
}

