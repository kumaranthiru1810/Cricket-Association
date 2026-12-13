import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import AdminDashboardScreen from '../../screens/admin/AdminDashboardScreen';
import AdminGuard from '../admin/AdminGuard';

export default function SuperAdminAssignRoute() {
  const params = useLocalSearchParams();
  return (
    <AdminGuard requireSuperAdmin={true}>
      {(onExit) => <AdminDashboardScreen onExit={onExit} initialParams={{ ...params, tab: 'assign', activeTab: 'assign' }} isSuperAdminMode={true} />}
    </AdminGuard>
  );
}
