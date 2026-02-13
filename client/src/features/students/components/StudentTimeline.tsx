/**
 * StudentTimeline component
 * Vertical timeline of student events (enrollment, grade changes, attendance issues, etc.)
 * Filterable by event type
 */

import { type FC, useState } from 'react';
import { Icon } from '@/shared/components/atoms/Icon';
import { Select } from '@/shared/components/atoms/Select';
import type { TimelineEvent } from '../types/student.types';

interface StudentTimelineProps {
  events: TimelineEvent[];
  isLoading?: boolean;
}

type EventTypeFilter = 'all' | TimelineEvent['eventType'];

export const StudentTimeline: FC<StudentTimelineProps> = ({
  events,
  isLoading = false,
}) => {
  const [filterType, setFilterType] = useState<EventTypeFilter>('all');

  const filteredEvents = filterType === 'all'
    ? events
    : events.filter(event => event.eventType === filterType);

  const getEventIcon = (eventType: TimelineEvent['eventType']): string => {
    switch (eventType) {
      case 'enrollment':
        return 'user-plus';
      case 'grade_change':
        return 'trending-up';
      case 'attendance_issue':
        return 'alert-circle';
      case 'status_change':
        return 'refresh-cw';
      case 'note':
        return 'file-text';
      default:
        return 'circle';
    }
  };

  const getEventColor = (eventType: TimelineEvent['eventType']): string => {
    switch (eventType) {
      case 'enrollment':
        return 'bg-green-500';
      case 'grade_change':
        return 'bg-blue-500';
      case 'attendance_issue':
        return 'bg-red-500';
      case 'status_change':
        return 'bg-yellow-500';
      case 'note':
        return 'bg-gray-500';
      default:
        return 'bg-gray-400';
    }
  };

  const formatEventType = (eventType: TimelineEvent['eventType']): string => {
    return eventType.split('_').map(word => 
      word.charAt(0).toUpperCase() + word.slice(1)
    ).join(' ');
  };

  const formatTimestamp = (timestamp: string): string => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffInMs = now.getTime() - date.getTime();
    const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24));

    if (diffInDays === 0) {
      return 'Today';
    } else if (diffInDays === 1) {
      return 'Yesterday';
    } else if (diffInDays < 7) {
      return `${diffInDays} days ago`;
    } else {
      return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Filter */}
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-gray-900">Timeline</h3>
        <div className="w-48">
          <Select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as EventTypeFilter)}
            options={[
              { value: 'all', label: 'All Events' },
              { value: 'enrollment', label: 'Enrollment' },
              { value: 'grade_change', label: 'Grade Changes' },
              { value: 'attendance_issue', label: 'Attendance Issues' },
              { value: 'status_change', label: 'Status Changes' },
              { value: 'note', label: 'Notes' },
            ]}
            aria-label="Filter timeline by event type"
          />
        </div>
      </div>

      {/* Timeline */}
      {filteredEvents.length === 0 ? (
        <div className="text-center py-12">
          <Icon name="calendar" className="w-12 h-12 text-gray-400 mx-auto mb-3" />
          <p className="text-gray-500">
            {filterType === 'all' 
              ? 'No timeline events yet'
              : `No ${formatEventType(filterType as TimelineEvent['eventType']).toLowerCase()} events`
            }
          </p>
        </div>
      ) : (
        <div className="relative">
          {/* Vertical line */}
          <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200" aria-hidden="true" />

          {/* Events */}
          <div className="space-y-6">
            {filteredEvents.map((event, index) => (
              <div key={event.id} className="relative flex gap-4">
                {/* Icon */}
                <div className="relative flex-shrink-0">
                  <div
                    className={`w-8 h-8 rounded-full ${getEventColor(event.eventType)} flex items-center justify-center ring-4 ring-white`}
                  >
                    <Icon
                      name={getEventIcon(event.eventType)}
                      className="w-4 h-4 text-white"
                    />
                  </div>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0 pb-6">
                  <div className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
                    {/* Header */}
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <h4 className="text-sm font-medium text-gray-900">
                          {event.title}
                        </h4>
                        <p className="text-xs text-gray-500 mt-1">
                          {formatTimestamp(event.timestamp)} • by {event.createdByName}
                        </p>
                      </div>
                      <span
                        className="inline-flex items-center px-2 py-1 rounded-md text-xs font-medium bg-gray-100 text-gray-700"
                      >
                        {formatEventType(event.eventType)}
                      </span>
                    </div>

                    {/* Description */}
                    <p className="text-sm text-gray-700 mt-2">
                      {event.description}
                    </p>

                    {/* Metadata */}
                    {event.metadata && Object.keys(event.metadata).length > 0 && (
                      <div className="mt-3 pt-3 border-t border-gray-100">
                        <dl className="grid grid-cols-2 gap-2 text-xs">
                          {Object.entries(event.metadata).map(([key, value]) => (
                            <div key={key}>
                              <dt className="text-gray-500 capitalize">
                                {key.replace(/_/g, ' ')}:
                              </dt>
                              <dd className="text-gray-900 font-medium">
                                {String(value)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
