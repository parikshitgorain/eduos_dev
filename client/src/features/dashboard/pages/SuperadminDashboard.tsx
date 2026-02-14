import { useTranslation } from 'react-i18next';
import { StatsCard } from '../components/StatsCard';
import { QuickActions } from '../components/QuickActions';

/**
 * SuperadminDashboard component
 * Dashboard for website owners/superadmins
 * Shows platform-wide statistics and management tools
 */
export function SuperadminDashboard() {
  const { t } = useTranslation();
  
  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">
        Superadmin Dashboard
      </h1>
      
      {/* Platform-wide Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <StatsCard
          title="Total Tenants"
          value="156"
          icon={
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          }
          trend={{ value: 8, direction: 'up' }}
          color="primary"
        />
        <StatsCard
          title="Total Users"
          value="45,234"
          icon={
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
            </svg>
          }
          trend={{ value: 12.5, direction: 'up' }}
          color="success"
        />
        <StatsCard
          title="Active Subscriptions"
          value="142"
          icon={
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
          trend={{ value: 5.2, direction: 'up' }}
          color="info"
        />
        <StatsCard
          title="Monthly Revenue"
          value="₹12.5L"
          icon={
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
          trend={{ value: 18.3, direction: 'up' }}
          color="warning"
        />
      </div>
      
      {/* Superadmin Quick Actions */}
      <h2 className="text-xl font-semibold text-gray-900 mb-4">Platform Management</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <button className="p-6 bg-white rounded-lg border border-gray-200 hover:border-primary-500 hover:shadow-md transition-all text-left">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-primary-100 rounded-lg">
              <svg className="h-6 w-6 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
              </svg>
            </div>
            <h3 className="font-semibold text-gray-900">Manage Tenants</h3>
          </div>
          <p className="text-sm text-gray-600">View and manage all tenant organizations</p>
        </button>
        
        <button className="p-6 bg-white rounded-lg border border-gray-200 hover:border-primary-500 hover:shadow-md transition-all text-left">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-success-100 rounded-lg">
              <svg className="h-6 w-6 text-success-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
              </svg>
            </div>
            <h3 className="font-semibold text-gray-900">System Health</h3>
          </div>
          <p className="text-sm text-gray-600">Monitor platform performance and uptime</p>
        </button>
        
        <button className="p-6 bg-white rounded-lg border border-gray-200 hover:border-primary-500 hover:shadow-md transition-all text-left">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-warning-100 rounded-lg">
              <svg className="h-6 w-6 text-warning-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h3 className="font-semibold text-gray-900">Billing & Subscriptions</h3>
          </div>
          <p className="text-sm text-gray-600">Manage subscriptions and payments</p>
        </button>
        
        <button className="p-6 bg-white rounded-lg border border-gray-200 hover:border-primary-500 hover:shadow-md transition-all text-left">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-info-100 rounded-lg">
              <svg className="h-6 w-6 text-info-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            </div>
            <h3 className="font-semibold text-gray-900">Platform Settings</h3>
          </div>
          <p className="text-sm text-gray-600">Configure global platform settings</p>
        </button>
        
        <button className="p-6 bg-white rounded-lg border border-gray-200 hover:border-primary-500 hover:shadow-md transition-all text-left">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-error-100 rounded-lg">
              <svg className="h-6 w-6 text-error-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <h3 className="font-semibold text-gray-900">Audit Logs</h3>
          </div>
          <p className="text-sm text-gray-600">View platform-wide audit logs</p>
        </button>
        
        <button className="p-6 bg-white rounded-lg border border-gray-200 hover:border-primary-500 hover:shadow-md transition-all text-left">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-purple-100 rounded-lg">
              <svg className="h-6 w-6 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <h3 className="font-semibold text-gray-900">Analytics</h3>
          </div>
          <p className="text-sm text-gray-600">View platform usage analytics</p>
        </button>
      </div>
    </div>
  );
}
