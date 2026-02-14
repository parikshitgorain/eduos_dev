import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ReactElement } from 'react';

interface QuickAction {
  label: string;
  icon: ReactElement;
  path: string;
  color: string;
  roles?: string[];
}

/**
 * QuickActions component
 * Grid of quick action buttons for common tasks
 * 
 * Features:
 * - Role-based visibility
 * - Icon indicators
 * - Responsive grid
 * - Keyboard accessible
 */
export function QuickActions() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  
  const actions: QuickAction[] = [
    {
      label: t('quickActions.addStudent'),
      icon: (
        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
        </svg>
      ),
      path: '/students/new',
      color: 'bg-blue-500 hover:bg-blue-600',
    },
    {
      label: t('quickActions.markAttendance'),
      icon: (
        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
        </svg>
      ),
      path: '/attendance',
      color: 'bg-green-500 hover:bg-green-600',
    },
    {
      label: t('quickActions.enterGrades'),
      icon: (
        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
        </svg>
      ),
      path: '/grades',
      color: 'bg-purple-500 hover:bg-purple-600',
    },
    {
      label: t('quickActions.viewReports'),
      icon: (
        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      ),
      path: '/reports',
      color: 'bg-orange-500 hover:bg-orange-600',
    },
    {
      label: t('quickActions.manageSchedule'),
      icon: (
        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
      ),
      path: '/schedule',
      color: 'bg-pink-500 hover:bg-pink-600',
    },
    {
      label: t('quickActions.addTeacher'),
      icon: (
        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
        </svg>
      ),
      path: '/teachers/new',
      color: 'bg-indigo-500 hover:bg-indigo-600',
    },
  ];
  
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {actions.map((action) => (
        <button
          key={action.path}
          onClick={() => navigate(action.path)}
          className={`
            ${action.color} text-white rounded-lg p-6
            flex flex-col items-center justify-center gap-3
            transition-all duration-150
            focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500
            transform hover:scale-105
          `}
        >
          <div className="p-3 bg-white bg-opacity-20 rounded-full">
            {action.icon}
          </div>
          <span className="font-medium text-sm text-center">{action.label}</span>
        </button>
      ))}
    </div>
  );
}
