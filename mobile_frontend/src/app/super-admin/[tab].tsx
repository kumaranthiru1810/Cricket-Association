import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import AdminDashboardScreen from '../../screens/admin/AdminDashboardScreen';
import AdminGuard from '../admin/AdminGuard';

export default function SuperAdminDynamicSubRoute() {
  const params = useLocalSearchParams();
  const rawTab = typeof params.tab === 'string' ? params.tab : 'overview';
  const tab = rawTab.replace(/-/g, '_');

  return (
    <AdminGuard requireSuperAdmin={true}>
      {(onExit) => (
        <AdminDashboardScreen
          onExit={onExit}
          initialParams={{ ...params, tab, activeTab: tab }}
          isSuperAdminMode={true}
        />
      )}
    </AdminGuard>
  );
}
