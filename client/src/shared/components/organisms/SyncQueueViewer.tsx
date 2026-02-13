/**
 * Sync Queue Viewer
 * Displays all pending operations in the sync queue with management controls
 */

import { type FC, useState, useEffect } from 'react';
import { queueManager, type QueuedOperation, type QueueStatus } from '@/offline/queueManager';
import { Button } from '../atoms/Button';
import { Badge } from '../atoms/Badge';
import { Spinner } from '../atoms/Spinner';
import { useToast } from '@/shared/context/ToastContext';

export const SyncQueueViewer: FC = () => {
  const [operations, setOperations] = useState<QueuedOperation[]>([]);
  const [status, setStatus] = useState<QueueStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const { showToast } = useToast();

  const loadQueueData = async () => {
    try {
      setLoading(true);
      const [ops, queueStatus] = await Promise.all([
        queueManager.getAllOperations(),
        queueManager.getQueueStatus(),
      ]);
      setOperations(ops);
      setStatus(queueStatus);
    } catch (error) {
      console.error('Failed to load queue data:', error);
      showToast('Failed to load queue data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueueData();
  }, []);

  const handleRetryOperation = async (id: number) => {
    try {
      setProcessing(true);
      await queueManager.retryOperation(id);
      showToast('Operation retried successfully', 'success');
      await loadQueueData();
    } catch (error: any) {
      showToast(error.message || 'Failed to retry operation', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleDeleteOperation = async (id: number) => {
    if (!confirm('Are you sure you want to delete this operation?')) {
      return;
    }

    try {
      setProcessing(true);
      await queueManager.deleteOperation(id);
      showToast('Operation deleted', 'success');
      await loadQueueData();
    } catch (error) {
      showToast('Failed to delete operation', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleRetryAll = async () => {
    try {
      setProcessing(true);
      await queueManager.retryFailedOperations();
      showToast('All failed operations retried', 'success');
      await loadQueueData();
    } catch (error) {
      showToast('Failed to retry operations', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleClearQueue = async () => {
    if (!confirm('Are you sure you want to clear all pending and failed operations?')) {
      return;
    }

    try {
      setProcessing(true);
      await queueManager.clearQueue(false);
      showToast('Queue cleared', 'success');
      await loadQueueData();
    } catch (error) {
      showToast('Failed to clear queue', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleProcessQueue = async () => {
    try {
      setProcessing(true);
      await queueManager.processQueue();
      showToast('Queue processed', 'success');
      await loadQueueData();
    } catch (error) {
      showToast('Failed to process queue', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const getStatusBadgeVariant = (status: QueuedOperation['status']) => {
    switch (status) {
      case 'completed':
        return 'success';
      case 'failed':
        return 'error';
      case 'processing':
        return 'warning';
      case 'pending':
      default:
        return 'info';
    }
  };

  const formatTimestamp = (timestamp: string) => {
    return new Date(timestamp).toLocaleString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Queue Statistics */}
      {status && (
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="text-lg font-semibold mb-3">Queue Statistics</h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div>
              <div className="text-sm text-gray-600">Total</div>
              <div className="text-2xl font-bold">{status.total}</div>
            </div>
            <div>
              <div className="text-sm text-gray-600">Pending</div>
              <div className="text-2xl font-bold text-blue-600">{status.pending}</div>
            </div>
            <div>
              <div className="text-sm text-gray-600">Processing</div>
              <div className="text-2xl font-bold text-yellow-600">{status.processing}</div>
            </div>
            <div>
              <div className="text-sm text-gray-600">Failed</div>
              <div className="text-2xl font-bold text-red-600">{status.failed}</div>
            </div>
            <div>
              <div className="text-sm text-gray-600">Completed</div>
              <div className="text-2xl font-bold text-green-600">{status.completed}</div>
            </div>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="flex flex-wrap gap-2">
        <Button
          onClick={handleProcessQueue}
          disabled={processing || !status?.pending}
          variant="primary"
        >
          {processing ? 'Processing...' : 'Process Queue'}
        </Button>
        <Button
          onClick={handleRetryAll}
          disabled={processing || !status?.failed}
          variant="secondary"
        >
          Retry All Failed
        </Button>
        <Button
          onClick={handleClearQueue}
          disabled={processing || (!status?.pending && !status?.failed)}
          variant="danger"
        >
          Clear Queue
        </Button>
        <Button
          onClick={loadQueueData}
          disabled={processing}
          variant="ghost"
        >
          Refresh
        </Button>
      </div>

      {/* Operations List */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Type
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Operation
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Timestamp
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Retries
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {operations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                    No operations in queue
                  </td>
                </tr>
              ) : (
                operations.map((op) => (
                  <tr key={op.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-sm font-medium text-gray-900 capitalize">
                        {op.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-sm text-gray-900 capitalize">
                        {op.operation}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <Badge variant={getStatusBadgeVariant(op.status)}>
                        {op.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                      {formatTimestamp(op.timestamp)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                      {op.retryCount} / {op.maxRetries}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm">
                      <div className="flex gap-2">
                        {(op.status === 'failed' || op.status === 'pending') && (
                          <button
                            onClick={() => handleRetryOperation(op.id!)}
                            disabled={processing}
                            className="text-blue-600 hover:text-blue-800 disabled:opacity-50"
                            aria-label={`Retry operation ${op.id}`}
                          >
                            Retry
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteOperation(op.id!)}
                          disabled={processing}
                          className="text-red-600 hover:text-red-800 disabled:opacity-50"
                          aria-label={`Delete operation ${op.id}`}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Error Details */}
      {operations.some(op => op.error) && (
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="text-lg font-semibold mb-3 text-red-600">Error Details</h3>
          <div className="space-y-2">
            {operations
              .filter(op => op.error)
              .map(op => (
                <div key={op.id} className="text-sm">
                  <span className="font-medium">Operation {op.id}:</span>{' '}
                  <span className="text-red-600">{op.error}</span>
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};
