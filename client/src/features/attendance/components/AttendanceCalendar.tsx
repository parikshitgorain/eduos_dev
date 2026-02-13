/**
 * AttendanceCalendar Component
 * Calendar view of attendance sessions
 * Click date to view/edit attendance
 */

import { type FC, useState } from 'react';
import { useAttendanceSessions } from '../hooks/useAttendance';
import { Badge } from '@/shared/components/atoms/Badge';
import { Spinner } from '@/shared/components/atoms/Spinner';
import type { AttendanceSession } from '../types/attendance.types';

interface AttendanceCalendarProps {
  classId?: string;
  onDateClick?: (date: string, sessions: AttendanceSession[]) => void;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export const AttendanceCalendar: FC<AttendanceCalendarProps> = ({
  classId,
  onDateClick,
}) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  
  // Get first and last day of the month
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  
  // Calculate date range for API query
  const dateFrom = new Date(year, month, 1).toISOString().split('T')[0];
  const dateTo = new Date(year, month + 1, 0).toISOString().split('T')[0];
  
  // Fetch sessions for the month
  const { data: sessions = [], isLoading } = useAttendanceSessions({
    classId,
    dateFrom,
    dateTo,
  });
  
  // Group sessions by date
  const sessionsByDate = sessions.reduce((acc, session) => {
    const date = session.date;
    if (!acc[date]) {
      acc[date] = [];
    }
    acc[date].push(session);
    return acc;
  }, {} as Record<string, AttendanceSession[]>);
  
  // Generate calendar days
  const calendarDays: (Date | null)[] = [];
  
  // Add empty cells for days before the first day of the month
  const firstDayOfWeek = firstDay.getDay();
  for (let i = 0; i < firstDayOfWeek; i++) {
    calendarDays.push(null);
  }
  
  // Add all days of the month
  for (let day = 1; day <= lastDay.getDate(); day++) {
    calendarDays.push(new Date(year, month, day));
  }
  
  const goToPreviousMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };
  
  const goToNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };
  
  const goToToday = () => {
    setCurrentDate(new Date());
  };
  
  const handleDateClick = (date: Date) => {
    const dateStr = date.toISOString().split('T')[0];
    const dateSessions = sessionsByDate[dateStr] || [];
    onDateClick?.(dateStr, dateSessions);
  };
  
  const getDateStatus = (date: Date): 'completed' | 'in_progress' | 'pending' | null => {
    const dateStr = date.toISOString().split('T')[0];
    const dateSessions = sessionsByDate[dateStr];
    
    if (!dateSessions || dateSessions.length === 0) {
      return null;
    }
    
    const allCompleted = dateSessions.every(s => s.status === 'completed');
    const anyInProgress = dateSessions.some(s => s.status === 'in_progress');
    
    if (allCompleted) return 'completed';
    if (anyInProgress) return 'in_progress';
    return 'pending';
  };
  
  const isToday = (date: Date): boolean => {
    const today = new Date();
    return (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  };
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Spinner size="lg" />
      </div>
    );
  }
  
  return (
    <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
      {/* Calendar Header */}
      <div className="bg-gray-50 px-6 py-4 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">
            {MONTHS[month]} {year}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goToPreviousMonth}
              className="p-2 text-gray-600 hover:bg-gray-100 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
              aria-label="Previous month"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              onClick={goToToday}
              className="px-3 py-1 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              Today
            </button>
            <button
              type="button"
              onClick={goToNextMonth}
              className="p-2 text-gray-600 hover:bg-gray-100 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500"
              aria-label="Next month"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>
      </div>
      
      {/* Calendar Grid */}
      <div className="p-4">
        {/* Day headers */}
        <div className="grid grid-cols-7 gap-2 mb-2">
          {DAYS.map((day) => (
            <div
              key={day}
              className="text-center text-xs font-semibold text-gray-600 uppercase py-2"
            >
              {day}
            </div>
          ))}
        </div>
        
        {/* Calendar days */}
        <div className="grid grid-cols-7 gap-2">
          {calendarDays.map((date, index) => {
            if (!date) {
              return <div key={`empty-${index}`} className="aspect-square" />;
            }
            
            const dateStr = date.toISOString().split('T')[0];
            const dateSessions = sessionsByDate[dateStr] || [];
            const status = getDateStatus(date);
            const today = isToday(date);
            
            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => handleDateClick(date)}
                className={`
                  aspect-square p-2 rounded-lg border-2 transition-all
                  focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2
                  ${today ? 'border-primary-500 bg-primary-50' : 'border-gray-200'}
                  ${dateSessions.length > 0 ? 'hover:bg-gray-50 cursor-pointer' : 'cursor-default'}
                  ${status === 'completed' ? 'bg-green-50 border-green-300' : ''}
                  ${status === 'in_progress' ? 'bg-yellow-50 border-yellow-300' : ''}
                  ${status === 'pending' ? 'bg-red-50 border-red-300' : ''}
                `}
                disabled={dateSessions.length === 0}
                aria-label={`${date.getDate()} ${MONTHS[month]}, ${dateSessions.length} sessions`}
              >
                <div className="flex flex-col items-center justify-center h-full">
                  <span
                    className={`
                      text-sm font-medium
                      ${today ? 'text-primary-700' : 'text-gray-900'}
                      ${status === 'completed' ? 'text-green-700' : ''}
                      ${status === 'in_progress' ? 'text-yellow-700' : ''}
                      ${status === 'pending' ? 'text-red-700' : ''}
                    `}
                  >
                    {date.getDate()}
                  </span>
                  {dateSessions.length > 0 && (
                    <span className="text-xs text-gray-500 mt-1">
                      {dateSessions.length} {dateSessions.length === 1 ? 'session' : 'sessions'}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
      
      {/* Legend */}
      <div className="bg-gray-50 px-6 py-4 border-t border-gray-200">
        <div className="flex items-center gap-6 text-sm">
          <span className="font-medium text-gray-700">Status:</span>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-green-50 border-2 border-green-300" />
            <span className="text-gray-600">Completed</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-yellow-50 border-2 border-yellow-300" />
            <span className="text-gray-600">In Progress</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-red-50 border-2 border-red-300" />
            <span className="text-gray-600">Pending</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-primary-50 border-2 border-primary-500" />
            <span className="text-gray-600">Today</span>
          </div>
        </div>
      </div>
    </div>
  );
};
