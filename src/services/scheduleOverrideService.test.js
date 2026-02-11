const scheduleOverrideService = require('./scheduleOverrideService');
const pool = require('../config/database');
const scheduleNotificationService = require('./scheduleNotificationService');

jest.mock('../config/database');
jest.mock('./scheduleNotificationService');

describe('ScheduleOverrideService', () => {
  let mockClient;

  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    pool.connect = jest.fn().mockResolvedValue(mockClient);
    jest.clearAllMocks();
  });

  describe('createOverride', () => {
    const validOverrideData = {
      tenant_id: '123e4567-e89b-12d3-a456-426614174000',
      slot_id: '123e4567-e89b-12d3-a456-426614174001',
      override_type: 'substitute_teacher',
      override_date: '2026-02-15',
      new_teacher_id: '123e4567-e89b-12d3-a456-426614174002',
      reason: 'Original teacher is on sick leave',
      created_by: '123e4567-e89b-12d3-a456-426614174003',
      requires_approval: true
    };

    it('should create a substitute teacher override successfully', async () => {
      const mockSlot = {
        slot_id: validOverrideData.slot_id,
        room_id: 'room-1',
        teacher_id: 'teacher-1',
        start_time: '09:00:00',
        end_time: '10:00:00'
      };

      const mockOverride = {
        override_id: 'override-123',
        ...validOverrideData,
        status: 'pending',
        created_at: new Date()
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [mockSlot] }) // SELECT slot
        .mockResolvedValueOnce({ rows: [] }) // Check existing override
        .mockResolvedValueOnce({ rows: [mockOverride] }) // INSERT override
        .mockResolvedValueOnce({}) // INSERT audit log
        .mockResolvedValueOnce({}); // COMMIT

      const result = await scheduleOverrideService.createOverride(validOverrideData);

      expect(result).toEqual(mockOverride);
      expect(mockClient.query).toHaveBeenCalledWith('BEGIN');
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
      expect(mockClient.release).toHaveBeenCalled();
    });

    it('should create a room change override successfully', async () => {
      const roomChangeData = {
        ...validOverrideData,
        override_type: 'room_change',
        new_room_id: 'room-2',
        new_teacher_id: null
      };

      const mockSlot = {
        slot_id: roomChangeData.slot_id,
        room_id: 'room-1',
        teacher_id: 'teacher-1',
        start_time: '09:00:00',
        end_time: '10:00:00'
      };

      const mockOverride = {
        override_id: 'override-123',
        ...roomChangeData,
        status: 'pending',
        created_at: new Date()
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [mockSlot] }) // SELECT slot
        .mockResolvedValueOnce({ rows: [] }) // Check existing override
        .mockResolvedValueOnce({ rows: [mockOverride] }) // INSERT override
        .mockResolvedValueOnce({}) // INSERT audit log
        .mockResolvedValueOnce({}); // COMMIT

      const result = await scheduleOverrideService.createOverride(roomChangeData);

      expect(result).toEqual(mockOverride);
    });

    it('should create a time shift override successfully', async () => {
      const timeShiftData = {
        ...validOverrideData,
        override_type: 'time_shift',
        new_start_time: '10:00:00',
        new_end_time: '11:00:00',
        new_teacher_id: null
      };

      const mockSlot = {
        slot_id: timeShiftData.slot_id,
        room_id: 'room-1',
        teacher_id: 'teacher-1',
        start_time: '09:00:00',
        end_time: '10:00:00'
      };

      const mockOverride = {
        override_id: 'override-123',
        ...timeShiftData,
        status: 'pending',
        created_at: new Date()
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [mockSlot] }) // SELECT slot
        .mockResolvedValueOnce({ rows: [] }) // Check existing override
        .mockResolvedValueOnce({ rows: [mockOverride] }) // INSERT override
        .mockResolvedValueOnce({}) // INSERT audit log
        .mockResolvedValueOnce({}); // COMMIT

      const result = await scheduleOverrideService.createOverride(timeShiftData);

      expect(result).toEqual(mockOverride);
    });

    it('should auto-approve when requires_approval is false', async () => {
      const autoApproveData = {
        ...validOverrideData,
        requires_approval: false
      };

      const mockSlot = {
        slot_id: autoApproveData.slot_id,
        room_id: 'room-1',
        teacher_id: 'teacher-1',
        start_time: '09:00:00',
        end_time: '10:00:00'
      };

      const mockOverride = {
        override_id: 'override-123',
        ...autoApproveData,
        status: 'approved',
        approved_by: autoApproveData.created_by,
        approved_at: expect.any(Date),
        created_at: new Date()
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [mockSlot] }) // SELECT slot
        .mockResolvedValueOnce({ rows: [] }) // Check existing override
        .mockResolvedValueOnce({ rows: [mockOverride] }) // INSERT override
        .mockResolvedValueOnce({}) // INSERT audit log
        .mockResolvedValueOnce({}) // COMMIT
        .mockResolvedValueOnce({}) // SET tenant context (for notification)
        .mockResolvedValueOnce({ rows: [{ ...mockSlot, batch_name: 'Batch A', subject_name: 'Math' }] }); // SELECT slot details for notification

      scheduleNotificationService.notifyScheduleChanges = jest.fn().mockResolvedValue({});

      const result = await scheduleOverrideService.createOverride(autoApproveData);

      expect(result.status).toBe('approved');
      // Notification should be called for auto-approved overrides
      expect(scheduleNotificationService.notifyScheduleChanges).toHaveBeenCalled();
    });

    it('should throw error if required fields are missing', async () => {
      const invalidData = {
        tenant_id: '123e4567-e89b-12d3-a456-426614174000',
        slot_id: '123e4567-e89b-12d3-a456-426614174001'
        // Missing override_type, override_date, reason, created_by
      };

      await expect(scheduleOverrideService.createOverride(invalidData))
        .rejects.toThrow('Missing required fields');
    });

    it('should throw error for invalid override_type', async () => {
      const invalidData = {
        ...validOverrideData,
        override_type: 'invalid_type'
      };

      await expect(scheduleOverrideService.createOverride(invalidData))
        .rejects.toThrow('Invalid override_type');
    });

    it('should throw error if substitute_teacher override missing new_teacher_id', async () => {
      const invalidData = {
        ...validOverrideData,
        override_type: 'substitute_teacher',
        new_teacher_id: null
      };

      await expect(scheduleOverrideService.createOverride(invalidData))
        .rejects.toThrow('new_teacher_id is required for substitute_teacher override');
    });

    it('should throw error if room_change override missing new_room_id', async () => {
      const invalidData = {
        ...validOverrideData,
        override_type: 'room_change',
        new_room_id: null,
        new_teacher_id: null
      };

      await expect(scheduleOverrideService.createOverride(invalidData))
        .rejects.toThrow('new_room_id is required for room_change override');
    });

    it('should throw error if time_shift override missing time fields', async () => {
      const invalidData = {
        ...validOverrideData,
        override_type: 'time_shift',
        new_teacher_id: null
      };

      await expect(scheduleOverrideService.createOverride(invalidData))
        .rejects.toThrow('new_start_time and new_end_time are required for time_shift override');
    });

    it('should throw error if schedule slot not found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }); // SELECT slot (not found)

      await expect(scheduleOverrideService.createOverride(validOverrideData))
        .rejects.toThrow('Schedule slot not found');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should throw error if override already exists for the date', async () => {
      const mockSlot = {
        slot_id: validOverrideData.slot_id,
        room_id: 'room-1',
        teacher_id: 'teacher-1',
        start_time: '09:00:00',
        end_time: '10:00:00'
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [mockSlot] }) // SELECT slot
        .mockResolvedValueOnce({ rows: [{ override_id: 'existing-override' }] }); // Check existing override

      await expect(scheduleOverrideService.createOverride(validOverrideData))
        .rejects.toThrow('An override already exists for this slot on this date');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });
  });

  describe('approveOverride', () => {
    const override_id = 'override-123';
    const tenant_id = '123e4567-e89b-12d3-a456-426614174000';
    const approved_by = '123e4567-e89b-12d3-a456-426614174003';

    it('should approve a pending override successfully', async () => {
      const mockPendingOverride = {
        override_id,
        tenant_id,
        status: 'pending',
        override_type: 'substitute_teacher',
        override_date: '2026-02-15'
      };

      const mockApprovedOverride = {
        ...mockPendingOverride,
        status: 'approved',
        approved_by,
        approved_at: new Date()
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [mockPendingOverride] }) // SELECT override
        .mockResolvedValueOnce({ rows: [mockApprovedOverride] }) // UPDATE override
        .mockResolvedValueOnce({}) // INSERT audit log
        .mockResolvedValueOnce({}); // COMMIT

      scheduleNotificationService.notifyScheduleChanges = jest.fn().mockResolvedValue({});

      const result = await scheduleOverrideService.approveOverride(override_id, tenant_id, approved_by);

      expect(result.status).toBe('approved');
      expect(result.approved_by).toBe(approved_by);
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    it('should throw error if override not found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }); // SELECT override (not found)

      await expect(scheduleOverrideService.approveOverride(override_id, tenant_id, approved_by))
        .rejects.toThrow('Override not found');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should throw error if override is not pending', async () => {
      const mockApprovedOverride = {
        override_id,
        tenant_id,
        status: 'approved'
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [mockApprovedOverride] }); // SELECT override

      await expect(scheduleOverrideService.approveOverride(override_id, tenant_id, approved_by))
        .rejects.toThrow('Cannot approve override with status: approved');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should throw error if required fields are missing', async () => {
      await expect(scheduleOverrideService.approveOverride(null, tenant_id, approved_by))
        .rejects.toThrow('Missing required fields');
    });
  });

  describe('rejectOverride', () => {
    const override_id = 'override-123';
    const tenant_id = '123e4567-e89b-12d3-a456-426614174000';
    const rejected_by = '123e4567-e89b-12d3-a456-426614174003';
    const rejection_reason = 'Not enough notice provided';

    it('should reject a pending override successfully', async () => {
      const mockPendingOverride = {
        override_id,
        tenant_id,
        status: 'pending',
        override_type: 'substitute_teacher',
        override_date: '2026-02-15',
        reason: 'Original reason'
      };

      const mockRejectedOverride = {
        ...mockPendingOverride,
        status: 'rejected',
        approved_by: rejected_by,
        approved_at: new Date(),
        reason: mockPendingOverride.reason + '\n\nRejection reason: ' + rejection_reason
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [mockPendingOverride] }) // SELECT override
        .mockResolvedValueOnce({ rows: [mockRejectedOverride] }) // UPDATE override
        .mockResolvedValueOnce({}) // INSERT audit log
        .mockResolvedValueOnce({}); // COMMIT

      const result = await scheduleOverrideService.rejectOverride(override_id, tenant_id, rejected_by, rejection_reason);

      expect(result.status).toBe('rejected');
      expect(result.reason).toContain(rejection_reason);
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    it('should throw error if override not found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }); // SELECT override (not found)

      await expect(scheduleOverrideService.rejectOverride(override_id, tenant_id, rejected_by, rejection_reason))
        .rejects.toThrow('Override not found');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should throw error if override is not pending', async () => {
      const mockApprovedOverride = {
        override_id,
        tenant_id,
        status: 'approved'
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [mockApprovedOverride] }); // SELECT override

      await expect(scheduleOverrideService.rejectOverride(override_id, tenant_id, rejected_by, rejection_reason))
        .rejects.toThrow('Cannot reject override with status: approved');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should throw error if required fields are missing', async () => {
      await expect(scheduleOverrideService.rejectOverride(override_id, tenant_id, rejected_by, null))
        .rejects.toThrow('Missing required fields');
    });
  });

  describe('getEffectiveSchedule', () => {
    const tenant_id = '123e4567-e89b-12d3-a456-426614174000';
    const date = '2026-02-15'; // Saturday

    it('should return schedule with overrides applied', async () => {
      const mockSchedule = [
        {
          slot_id: 'slot-1',
          tenant_id,
          batch_id: 'batch-1',
          subject_id: 'subject-1',
          day_of_week: 6,
          room_id: 'room-2', // Override applied
          teacher_id: 'teacher-2', // Override applied
          start_time: '09:00:00',
          end_time: '10:00:00',
          override_id: 'override-1',
          override_type: 'substitute_teacher',
          override_date: date,
          override_reason: 'Original teacher on leave',
          is_override: true,
          is_cancelled: false,
          original_room_id: 'room-1',
          original_teacher_id: 'teacher-1',
          original_start_time: '09:00:00',
          original_end_time: '10:00:00'
        },
        {
          slot_id: 'slot-2',
          tenant_id,
          batch_id: 'batch-2',
          subject_id: 'subject-2',
          day_of_week: 6,
          room_id: 'room-3',
          teacher_id: 'teacher-3',
          start_time: '10:00:00',
          end_time: '11:00:00',
          override_id: null,
          override_type: null,
          override_date: null,
          override_reason: null,
          is_override: false,
          is_cancelled: false,
          original_room_id: 'room-3',
          original_teacher_id: 'teacher-3',
          original_start_time: '10:00:00',
          original_end_time: '11:00:00'
        }
      ];

      mockClient.query
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [{ day_of_week: 6 }] }) // Get day of week
        .mockResolvedValueOnce({ rows: mockSchedule }); // SELECT schedule with overrides

      const result = await scheduleOverrideService.getEffectiveSchedule(tenant_id, date);

      expect(result).toHaveLength(2);
      expect(result[0].is_override).toBe(true);
      expect(result[0].teacher_id).toBe('teacher-2'); // Override applied
      expect(result[0].original_teacher_id).toBe('teacher-1');
      expect(result[1].is_override).toBe(false);
    });

    it('should filter by batch_id', async () => {
      const filters = { batch_id: 'batch-1' };

      mockClient.query
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [{ day_of_week: 6 }] }) // Get day of week
        .mockResolvedValueOnce({ rows: [] }); // SELECT schedule with filters

      await scheduleOverrideService.getEffectiveSchedule(tenant_id, date, filters);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('AND ss.batch_id = $5'),
        expect.arrayContaining(['batch-1'])
      );
    });

    it('should throw error if required fields are missing', async () => {
      await expect(scheduleOverrideService.getEffectiveSchedule(null, date))
        .rejects.toThrow('Missing required fields');
    });
  });

  describe('getOverrides', () => {
    const tenant_id = '123e4567-e89b-12d3-a456-426614174000';

    it('should return all overrides for tenant', async () => {
      const mockOverrides = [
        {
          override_id: 'override-1',
          tenant_id,
          slot_id: 'slot-1',
          override_type: 'substitute_teacher',
          override_date: '2026-02-15',
          status: 'approved'
        },
        {
          override_id: 'override-2',
          tenant_id,
          slot_id: 'slot-2',
          override_type: 'room_change',
          override_date: '2026-02-16',
          status: 'pending'
        }
      ];

      mockClient.query
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: mockOverrides }); // SELECT overrides

      const result = await scheduleOverrideService.getOverrides(tenant_id);

      expect(result).toHaveLength(2);
      expect(result[0].override_id).toBe('override-1');
    });

    it('should filter by date range', async () => {
      const filters = {
        start_date: '2026-02-01',
        end_date: '2026-02-28'
      };

      mockClient.query
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }); // SELECT overrides

      await scheduleOverrideService.getOverrides(tenant_id, filters);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('so.override_date >= $2'),
        expect.arrayContaining(['2026-02-01', '2026-02-28'])
      );
    });

    it('should filter by status', async () => {
      const filters = { status: 'pending' };

      mockClient.query
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }); // SELECT overrides

      await scheduleOverrideService.getOverrides(tenant_id, filters);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('so.status = $2'),
        expect.arrayContaining(['pending'])
      );
    });

    it('should throw error if tenant_id is missing', async () => {
      await expect(scheduleOverrideService.getOverrides(null))
        .rejects.toThrow('Missing required field: tenant_id');
    });
  });

  describe('getOverride', () => {
    const override_id = 'override-123';
    const tenant_id = '123e4567-e89b-12d3-a456-426614174000';

    it('should return override details', async () => {
      const mockOverride = {
        override_id,
        tenant_id,
        slot_id: 'slot-1',
        override_type: 'substitute_teacher',
        override_date: '2026-02-15',
        status: 'approved',
        batch_id: 'batch-1',
        subject_id: 'subject-1',
        day_of_week: 6,
        original_start_time: '09:00:00',
        original_end_time: '10:00:00',
        original_room_id: 'room-1',
        original_teacher_id: 'teacher-1'
      };

      mockClient.query
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [mockOverride] }); // SELECT override

      const result = await scheduleOverrideService.getOverride(override_id, tenant_id);

      expect(result).toEqual(mockOverride);
    });

    it('should throw error if override not found', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }); // SELECT override (not found)

      await expect(scheduleOverrideService.getOverride(override_id, tenant_id))
        .rejects.toThrow('Override not found');
    });

    it('should throw error if required fields are missing', async () => {
      await expect(scheduleOverrideService.getOverride(null, tenant_id))
        .rejects.toThrow('Missing required fields');
    });
  });

  describe('cancelOverride', () => {
    const override_id = 'override-123';
    const tenant_id = '123e4567-e89b-12d3-a456-426614174000';
    const cancelled_by = '123e4567-e89b-12d3-a456-426614174003';
    const cancellation_reason = 'No longer needed';

    it('should cancel an override successfully', async () => {
      const mockOverride = {
        override_id,
        tenant_id,
        status: 'approved',
        override_type: 'substitute_teacher',
        override_date: '2026-02-15',
        reason: 'Original reason'
      };

      const mockCancelledOverride = {
        ...mockOverride,
        status: 'cancelled',
        reason: mockOverride.reason + '\n\nCancellation reason: ' + cancellation_reason
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [mockOverride] }) // SELECT override
        .mockResolvedValueOnce({ rows: [mockCancelledOverride] }) // UPDATE override
        .mockResolvedValueOnce({}) // INSERT audit log
        .mockResolvedValueOnce({}); // COMMIT

      const result = await scheduleOverrideService.cancelOverride(override_id, tenant_id, cancelled_by, cancellation_reason);

      expect(result.status).toBe('cancelled');
      expect(result.reason).toContain(cancellation_reason);
      expect(mockClient.query).toHaveBeenCalledWith('COMMIT');
    });

    it('should throw error if override is rejected', async () => {
      const mockRejectedOverride = {
        override_id,
        tenant_id,
        status: 'rejected'
      };

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({}) // SET tenant context
        .mockResolvedValueOnce({ rows: [mockRejectedOverride] }); // SELECT override

      await expect(scheduleOverrideService.cancelOverride(override_id, tenant_id, cancelled_by, cancellation_reason))
        .rejects.toThrow('Cannot cancel a rejected override');

      expect(mockClient.query).toHaveBeenCalledWith('ROLLBACK');
    });

    it('should throw error if required fields are missing', async () => {
      await expect(scheduleOverrideService.cancelOverride(override_id, tenant_id, cancelled_by, null))
        .rejects.toThrow('Missing required fields');
    });
  });
});
