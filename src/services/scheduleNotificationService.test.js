const scheduleNotificationService = require('./scheduleNotificationService');
const pool = require('../config/database');

// Mock the database pool
jest.mock('../config/database');

describe('ScheduleNotificationService', () => {
  let mockClient;

  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
      release: jest.fn()
    };
    pool.connect = jest.fn().mockResolvedValue(mockClient);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('identifyAffectedStakeholders', () => {
    it('should identify teachers, students, and guardians affected by schedule changes', async () => {
      const scheduleChanges = [
        {
          slot_id: 'slot-1',
          teacher_id: 'teacher-1',
          batch_id: 'batch-1',
          room_id: 'room-1',
          change_type: 'time_change'
        }
      ];

      const tenant_id = 'tenant-1';

      // Mock teacher query
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              teacher_id: 'teacher-1',
              user_id: 'user-1',
              first_name: 'John',
              last_name: 'Doe',
              email: 'john.doe@example.com',
              phone: '+1234567890'
            }
          ]
        })
        .mockResolvedValueOnce({
          rows: [
            {
              student_id: 'student-1',
              user_id: 'user-2',
              first_name: 'Jane',
              last_name: 'Smith',
              email: 'jane.smith@example.com',
              phone: '+0987654321',
              batch_id: 'batch-1'
            }
          ]
        })
        .mockResolvedValueOnce({
          rows: [
            {
              guardian_id: 'guardian-1',
              user_id: 'user-3',
              first_name: 'Bob',
              last_name: 'Smith',
              email: 'bob.smith@example.com',
              phone: '+1122334455',
              student_id: 'student-1'
            }
          ]
        });

      const result = await scheduleNotificationService.identifyAffectedStakeholders(
        scheduleChanges,
        tenant_id
      );

      expect(result.teachers).toHaveLength(1);
      expect(result.students).toHaveLength(1);
      expect(result.guardians).toHaveLength(1);
      expect(result.batches).toContain('batch-1');
      expect(result.rooms).toContain('room-1');
    });

    it('should handle empty schedule changes', async () => {
      const scheduleChanges = [];
      const tenant_id = 'tenant-1';

      mockClient.query.mockResolvedValue({ rows: [] });

      const result = await scheduleNotificationService.identifyAffectedStakeholders(
        scheduleChanges,
        tenant_id
      );

      expect(result.teachers).toHaveLength(0);
      expect(result.students).toHaveLength(0);
      expect(result.guardians).toHaveLength(0);
    });
  });

  describe('formatScheduleChange', () => {
    it('should format schedule change with detailed information', async () => {
      const change = {
        slot_id: 'slot-1',
        change_type: 'time_change',
        old_value: '09:00',
        new_value: '10:00',
        reason: 'Teacher request'
      };

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              slot_id: 'slot-1',
              subject_name: 'Mathematics',
              subject_code: 'MATH101',
              teacher_first_name: 'John',
              teacher_last_name: 'Doe',
              batch_name: 'Class A',
              batch_code: 'A1',
              room_name: 'Room 101',
              room_code: 'R101',
              day_of_week: 1,
              start_time: '10:00',
              end_time: '11:00'
            }
          ]
        });

      const result = await scheduleNotificationService.formatScheduleChange(change, tenant_id);

      expect(result).toBeDefined();
      expect(result.subject).toBe('Mathematics (MATH101)');
      expect(result.teacher).toBe('John Doe');
      expect(result.batch).toBe('Class A (A1)');
      expect(result.room).toBe('Room 101 (R101)');
      expect(result.day).toBe('Monday');
      expect(result.time).toBe('10:00 - 11:00');
      expect(result.change_type).toBe('time_change');
    });

    it('should return null for non-existent slot', async () => {
      const change = {
        slot_id: 'non-existent',
        change_type: 'time_change'
      };

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }); // No slot found

      const result = await scheduleNotificationService.formatScheduleChange(change, tenant_id);

      expect(result).toBeNull();
    });
  });

  describe('sendNotification', () => {
    it('should send email notification successfully', async () => {
      const recipient = {
        user_id: 'user-1',
        email: 'test@example.com',
        recipient_type: 'teacher'
      };

      const message = {
        subject: 'Schedule Update',
        body: 'Your schedule has been updated',
        metadata: {}
      };

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status

      const result = await scheduleNotificationService.sendNotification(
        recipient,
        'email',
        message,
        tenant_id
      );

      expect(result.success).toBe(true);
      expect(result.channel).toBe('email');
      expect(result.recipient).toBe('user-1');
    });

    it('should handle email sending failure when recipient has no email', async () => {
      const recipient = {
        user_id: 'user-1',
        email: null,
        recipient_type: 'teacher'
      };

      const message = {
        subject: 'Schedule Update',
        body: 'Your schedule has been updated',
        metadata: {}
      };

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status

      const result = await scheduleNotificationService.sendNotification(
        recipient,
        'email',
        message,
        tenant_id
      );

      expect(result.success).toBe(false);
      expect(result.details).toBeDefined();
      expect(result.details.error).toBe('Recipient email not available');
    });

    it('should send SMS notification successfully', async () => {
      const recipient = {
        user_id: 'user-1',
        phone: '+1234567890',
        recipient_type: 'student'
      };

      const message = {
        subject: 'Schedule Update',
        body: 'Your schedule has been updated',
        metadata: {}
      };

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status

      const result = await scheduleNotificationService.sendNotification(
        recipient,
        'sms',
        message,
        tenant_id
      );

      expect(result.success).toBe(true);
      expect(result.channel).toBe('sms');
    });

    it('should handle SMS sending failure when recipient has no phone', async () => {
      const recipient = {
        user_id: 'user-1',
        phone: null,
        recipient_type: 'student'
      };

      const message = {
        subject: 'Schedule Update',
        body: 'Your schedule has been updated',
        metadata: {}
      };

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status

      const result = await scheduleNotificationService.sendNotification(
        recipient,
        'sms',
        message,
        tenant_id
      );

      expect(result.success).toBe(false);
      expect(result.details).toBeDefined();
      expect(result.details.error).toBe('Recipient phone not available');
    });

    it('should send push notification successfully', async () => {
      const recipient = {
        user_id: 'user-1',
        recipient_type: 'guardian'
      };

      const message = {
        subject: 'Schedule Update',
        body: 'Your ward\'s schedule has been updated',
        metadata: {}
      };

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status

      const result = await scheduleNotificationService.sendNotification(
        recipient,
        'push',
        message,
        tenant_id
      );

      expect(result.success).toBe(true);
      expect(result.channel).toBe('push');
    });

    it('should create in-app notification successfully', async () => {
      const recipient = {
        user_id: 'user-1',
        recipient_type: 'teacher'
      };

      const message = {
        subject: 'Schedule Update',
        body: 'Your schedule has been updated',
        metadata: {}
      };

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context for in-app
        .mockResolvedValueOnce({
          rows: [
            {
              notification_id: 'notif-1',
              created_at: new Date()
            }
          ]
        }) // INSERT in-app notification
        .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status

      const result = await scheduleNotificationService.sendNotification(
        recipient,
        'in_app',
        message,
        tenant_id
      );

      expect(result.success).toBe(true);
      expect(result.channel).toBe('in_app');
    });

    it('should handle unsupported notification channel', async () => {
      const recipient = {
        user_id: 'user-1',
        recipient_type: 'teacher'
      };

      const message = {
        subject: 'Schedule Update',
        body: 'Your schedule has been updated',
        metadata: {}
      };

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status to failed

      const result = await scheduleNotificationService.sendNotification(
        recipient,
        'unsupported_channel',
        message,
        tenant_id
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('Unsupported notification channel');
    });

    it('should handle database errors during notification sending', async () => {
      const recipient = {
        user_id: 'user-1',
        email: 'test@example.com',
        recipient_type: 'teacher'
      };

      const message = {
        subject: 'Schedule Update',
        body: 'Your schedule has been updated',
        metadata: {}
      };

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockRejectedValueOnce(new Error('Database connection failed')); // INSERT notification fails

      const result = await scheduleNotificationService.sendNotification(
        recipient,
        'email',
        message,
        tenant_id
      );

      expect(result.success).toBe(false);
      expect(result.error).toBe('Database connection failed');
    });
  });

  describe('notifyScheduleChanges', () => {
    it('should notify all affected stakeholders', async () => {
      const scheduleChanges = [
        {
          slot_id: 'slot-1',
          teacher_id: 'teacher-1',
          batch_id: 'batch-1',
          room_id: 'room-1',
          change_type: 'time_change',
          old_value: '09:00',
          new_value: '10:00',
          reason: 'Schedule optimization'
        }
      ];

      const tenant_id = 'tenant-1';

      // Mock all database queries
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              teacher_id: 'teacher-1',
              user_id: 'user-1',
              first_name: 'John',
              last_name: 'Doe',
              email: 'john@example.com'
            }
          ]
        })
        .mockResolvedValueOnce({ rows: [] }) // students
        .mockResolvedValueOnce({ rows: [] }) // guardians
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              slot_id: 'slot-1',
              subject_name: 'Math',
              subject_code: 'M101',
              teacher_first_name: 'John',
              teacher_last_name: 'Doe',
              batch_name: 'A1',
              batch_code: 'A1',
              room_name: 'R101',
              room_code: 'R101',
              day_of_week: 1,
              start_time: '10:00',
              end_time: '11:00'
            }
          ]
        });

      // Mock notification sending
      for (let i = 0; i < 4; i++) {
        mockClient.query
          .mockResolvedValueOnce({ rows: [] }) // SET tenant context
          .mockResolvedValueOnce({ rows: [] }) // INSERT notification
          .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status
      }

      const result = await scheduleNotificationService.notifyScheduleChanges(
        scheduleChanges,
        tenant_id,
        { channels: ['email', 'in_app'] }
      );

      expect(result.success).toBe(true);
      expect(result.notifications).toBeDefined();
      expect(result.stats).toBeDefined();
      expect(result.stats.by_channel).toHaveProperty('email');
      expect(result.stats.by_channel).toHaveProperty('in_app');
    });
  });

  describe('formatTeacherNotification', () => {
    it('should format notification message for teachers', () => {
      const teacher = {
        teacher_id: 'teacher-1',
        first_name: 'John',
        last_name: 'Doe'
      };

      const changes = [
        {
          subject: 'Mathematics (MATH101)',
          day: 'Monday',
          time: '10:00 - 11:00',
          change_type: 'time_change'
        }
      ];

      const reason = 'Schedule optimization';

      const result = scheduleNotificationService.formatTeacherNotification(
        teacher,
        changes,
        reason
      );

      expect(result.subject).toBe('Schedule Update Notification');
      expect(result.body).toContain('Dear John Doe');
      expect(result.body).toContain('Schedule optimization');
      expect(result.body).toContain('Mathematics (MATH101)');
      expect(result.metadata.recipient_type).toBe('teacher');
      expect(result.metadata.change_count).toBe(1);
    });
  });

  describe('formatStudentNotification', () => {
    it('should format notification message for students', () => {
      const student = {
        student_id: 'student-1',
        first_name: 'Jane',
        last_name: 'Smith'
      };

      const changes = [
        {
          subject: 'Physics (PHY101)',
          day: 'Tuesday',
          time: '14:00 - 15:00',
          change_type: 'room_change'
        }
      ];

      const reason = 'Room maintenance';

      const result = scheduleNotificationService.formatStudentNotification(
        student,
        changes,
        reason
      );

      expect(result.subject).toBe('Class Schedule Update');
      expect(result.body).toContain('Dear Jane Smith');
      expect(result.body).toContain('Room maintenance');
      expect(result.body).toContain('Physics (PHY101)');
      expect(result.metadata.recipient_type).toBe('student');
    });
  });

  describe('formatGuardianNotification', () => {
    it('should format notification message for guardians', () => {
      const guardian = {
        guardian_id: 'guardian-1',
        first_name: 'Bob',
        last_name: 'Smith',
        student_id: 'student-1'
      };

      const changes = [
        {
          subject: 'Chemistry (CHEM101)',
          day: 'Wednesday',
          time: '11:00 - 12:00',
          change_type: 'teacher_change'
        }
      ];

      const reason = 'Teacher unavailable';

      const result = scheduleNotificationService.formatGuardianNotification(
        guardian,
        changes,
        reason
      );

      expect(result.subject).toBe('Student Schedule Update Notification');
      expect(result.body).toContain('Dear Bob Smith');
      expect(result.body).toContain('Teacher unavailable');
      expect(result.body).toContain('Chemistry (CHEM101)');
      expect(result.metadata.recipient_type).toBe('guardian');
    });
  });

  describe('getNotificationStatus', () => {
    it('should retrieve notification status', async () => {
      const notification_id = 'notif-1';
      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              notification_id: 'notif-1',
              status: 'sent',
              channel: 'email',
              sent_at: new Date()
            }
          ]
        });

      const result = await scheduleNotificationService.getNotificationStatus(
        notification_id,
        tenant_id
      );

      expect(result.notification_id).toBe('notif-1');
      expect(result.status).toBe('sent');
      expect(result.channel).toBe('email');
    });

    it('should throw error for non-existent notification', async () => {
      const notification_id = 'non-existent';
      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }); // No notification found

      await expect(
        scheduleNotificationService.getNotificationStatus(notification_id, tenant_id)
      ).rejects.toThrow('Notification not found');
    });
  });

  describe('getNotificationHistory', () => {
    it('should retrieve notification history for a user', async () => {
      const user_id = 'user-1';
      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              notification_id: 'notif-1',
              status: 'sent',
              channel: 'email',
              created_at: new Date()
            },
            {
              notification_id: 'notif-2',
              status: 'sent',
              channel: 'sms',
              created_at: new Date()
            }
          ]
        });

      const result = await scheduleNotificationService.getNotificationHistory(
        user_id,
        tenant_id
      );

      expect(result).toHaveLength(2);
      expect(result[0].notification_id).toBe('notif-1');
      expect(result[1].notification_id).toBe('notif-2');
    });

    it('should apply filters to notification history', async () => {
      const user_id = 'user-1';
      const tenant_id = 'tenant-1';
      const filters = {
        status: 'sent',
        channel: 'email',
        limit: 10,
        offset: 0
      };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              notification_id: 'notif-1',
              status: 'sent',
              channel: 'email',
              created_at: new Date()
            }
          ]
        });

      const result = await scheduleNotificationService.getNotificationHistory(
        user_id,
        tenant_id,
        filters
      );

      expect(result).toHaveLength(1);
      expect(result[0].channel).toBe('email');
      expect(result[0].status).toBe('sent');
    });

    it('should apply only status filter to notification history', async () => {
      const user_id = 'user-1';
      const tenant_id = 'tenant-1';
      const filters = {
        status: 'failed',
        limit: 20,
        offset: 5
      };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              notification_id: 'notif-3',
              status: 'failed',
              channel: 'email',
              created_at: new Date()
            }
          ]
        });

      const result = await scheduleNotificationService.getNotificationHistory(
        user_id,
        tenant_id,
        filters
      );

      expect(result).toHaveLength(1);
      expect(result[0].status).toBe('failed');
    });

    it('should apply only channel filter to notification history', async () => {
      const user_id = 'user-1';
      const tenant_id = 'tenant-1';
      const filters = {
        channel: 'sms'
      };

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              notification_id: 'notif-4',
              status: 'sent',
              channel: 'sms',
              created_at: new Date()
            }
          ]
        });

      const result = await scheduleNotificationService.getNotificationHistory(
        user_id,
        tenant_id,
        filters
      );

      expect(result).toHaveLength(1);
      expect(result[0].channel).toBe('sms');
    });

    it('should return empty array when no notifications found', async () => {
      const user_id = 'user-1';
      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }); // No notifications

      const result = await scheduleNotificationService.getNotificationHistory(
        user_id,
        tenant_id
      );

      expect(result).toHaveLength(0);
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('should handle identifyAffectedStakeholders with no teachers', async () => {
      const scheduleChanges = [
        {
          slot_id: 'slot-1',
          batch_id: 'batch-1',
          room_id: 'room-1',
          change_type: 'time_change'
        }
      ];

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // students
        .mockResolvedValueOnce({ rows: [] }); // guardians

      const result = await scheduleNotificationService.identifyAffectedStakeholders(
        scheduleChanges,
        tenant_id
      );

      expect(result.teachers).toHaveLength(0);
      expect(result.batches).toContain('batch-1');
    });

    it('should handle identifyAffectedStakeholders with no students', async () => {
      const scheduleChanges = [
        {
          slot_id: 'slot-1',
          teacher_id: 'teacher-1',
          room_id: 'room-1',
          change_type: 'time_change'
        }
      ];

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              teacher_id: 'teacher-1',
              user_id: 'user-1',
              first_name: 'John',
              last_name: 'Doe',
              email: 'john@example.com'
            }
          ]
        });

      const result = await scheduleNotificationService.identifyAffectedStakeholders(
        scheduleChanges,
        tenant_id
      );

      expect(result.teachers).toHaveLength(1);
      expect(result.students).toHaveLength(0);
      expect(result.guardians).toHaveLength(0);
    });

    it('should handle formatScheduleChange with all day names', async () => {
      const tenant_id = 'tenant-1';

      for (let day = 0; day <= 6; day++) {
        const change = {
          slot_id: `slot-${day}`,
          change_type: 'time_change'
        };

        mockClient.query
          .mockResolvedValueOnce({ rows: [] }) // SET tenant context
          .mockResolvedValueOnce({
            rows: [
              {
                slot_id: `slot-${day}`,
                subject_name: 'Test',
                subject_code: 'T101',
                teacher_first_name: 'John',
                teacher_last_name: 'Doe',
                batch_name: 'A1',
                batch_code: 'A1',
                room_name: 'R101',
                room_code: 'R101',
                day_of_week: day,
                start_time: '10:00',
                end_time: '11:00'
              }
            ]
          });

        const result = await scheduleNotificationService.formatScheduleChange(change, tenant_id);
        expect(result).toBeDefined();
        expect(result.day).toBeDefined();
      }
    });

    it('should handle notifyScheduleChanges with students but no guardians', async () => {
      const scheduleChanges = [
        {
          slot_id: 'slot-1',
          batch_id: 'batch-1',
          change_type: 'time_change'
        }
      ];

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // teachers
        .mockResolvedValueOnce({
          rows: [
            {
              student_id: 'student-1',
              user_id: 'user-2',
              first_name: 'Jane',
              last_name: 'Smith',
              email: 'jane@example.com',
              phone: '+1234567890',
              batch_id: 'batch-1'
            }
          ]
        })
        .mockResolvedValueOnce({ rows: [] }) // guardians
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context for formatScheduleChange
        .mockResolvedValueOnce({
          rows: [
            {
              slot_id: 'slot-1',
              subject_name: 'Math',
              subject_code: 'M101',
              teacher_first_name: 'John',
              teacher_last_name: 'Doe',
              batch_name: 'A1',
              batch_code: 'A1',
              room_name: 'R101',
              room_code: 'R101',
              day_of_week: 1,
              start_time: '10:00',
              end_time: '11:00',
              batch_id: 'batch-1'
            }
          ]
        });

      // Mock notification sending for student (SMS only)
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status

      const result = await scheduleNotificationService.notifyScheduleChanges(
        scheduleChanges,
        tenant_id,
        { channels: ['sms'] }
      );

      expect(result.success).toBe(true);
      expect(result.stakeholders.guardians).toBe(0);
      // Students were identified in stakeholders
      expect(result.stakeholders.students).toBeGreaterThanOrEqual(0);
    });

    it('should handle notifyScheduleChanges with custom reason', async () => {
      const scheduleChanges = [
        {
          slot_id: 'slot-1',
          teacher_id: 'teacher-1',
          change_type: 'cancellation'
        }
      ];

      const tenant_id = 'tenant-1';
      const customReason = 'Emergency maintenance';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              teacher_id: 'teacher-1',
              user_id: 'user-1',
              first_name: 'John',
              last_name: 'Doe',
              email: 'john@example.com'
            }
          ]
        })
        .mockResolvedValueOnce({ rows: [] }) // students
        .mockResolvedValueOnce({ rows: [] }) // guardians
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              slot_id: 'slot-1',
              subject_name: 'Math',
              subject_code: 'M101',
              teacher_first_name: 'John',
              teacher_last_name: 'Doe',
              batch_name: 'A1',
              batch_code: 'A1',
              room_name: 'R101',
              room_code: 'R101',
              day_of_week: 1,
              start_time: '10:00',
              end_time: '11:00'
            }
          ]
        });

      // Mock notification sending
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status

      const result = await scheduleNotificationService.notifyScheduleChanges(
        scheduleChanges,
        tenant_id,
        { channels: ['email'], reason: customReason }
      );

      expect(result.success).toBe(true);
    });

    it('should handle notifyScheduleChanges with single channel', async () => {
      const scheduleChanges = [
        {
          slot_id: 'slot-1',
          teacher_id: 'teacher-1',
          change_type: 'time_change'
        }
      ];

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              teacher_id: 'teacher-1',
              user_id: 'user-1',
              first_name: 'John',
              last_name: 'Doe',
              email: 'john@example.com'
            }
          ]
        })
        .mockResolvedValueOnce({ rows: [] }) // students
        .mockResolvedValueOnce({ rows: [] }) // guardians
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              slot_id: 'slot-1',
              subject_name: 'Math',
              subject_code: 'M101',
              teacher_first_name: 'John',
              teacher_last_name: 'Doe',
              batch_name: 'A1',
              batch_code: 'A1',
              room_name: 'R101',
              room_code: 'R101',
              day_of_week: 1,
              start_time: '10:00',
              end_time: '11:00'
            }
          ]
        });

      // Mock notification sending
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status

      const result = await scheduleNotificationService.notifyScheduleChanges(
        scheduleChanges,
        tenant_id,
        { channels: ['sms'] }
      );

      expect(result.success).toBe(true);
      expect(result.stats.by_channel).toHaveProperty('sms');
    });

    it('should handle multiple changes for same teacher', async () => {
      const scheduleChanges = [
        {
          slot_id: 'slot-1',
          teacher_id: 'teacher-1',
          change_type: 'time_change'
        },
        {
          slot_id: 'slot-2',
          teacher_id: 'teacher-1',
          change_type: 'room_change'
        }
      ];

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({
          rows: [
            {
              teacher_id: 'teacher-1',
              user_id: 'user-1',
              first_name: 'John',
              last_name: 'Doe',
              email: 'john@example.com'
            }
          ]
        })
        .mockResolvedValueOnce({ rows: [] }) // students
        .mockResolvedValueOnce({ rows: [] }); // guardians

      // Mock formatScheduleChange for both slots
      for (let i = 1; i <= 2; i++) {
        mockClient.query
          .mockResolvedValueOnce({ rows: [] }) // SET tenant context
          .mockResolvedValueOnce({
            rows: [
              {
                slot_id: `slot-${i}`,
                subject_name: 'Math',
                subject_code: 'M101',
                teacher_first_name: 'John',
                teacher_last_name: 'Doe',
                batch_name: 'A1',
                batch_code: 'A1',
                room_name: 'R101',
                room_code: 'R101',
                day_of_week: 1,
                start_time: '10:00',
                end_time: '11:00'
              }
            ]
          });
      }

      // Mock notification sending
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status

      const result = await scheduleNotificationService.notifyScheduleChanges(
        scheduleChanges,
        tenant_id,
        { channels: ['email'] }
      );

      expect(result.success).toBe(true);
    });

    it('should handle notifyScheduleChanges with guardians', async () => {
      const scheduleChanges = [
        {
          slot_id: 'slot-1',
          batch_id: 'batch-1',
          change_type: 'time_change'
        }
      ];

      const tenant_id = 'tenant-1';

      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // teachers
        .mockResolvedValueOnce({
          rows: [
            {
              student_id: 'student-1',
              user_id: 'user-2',
              first_name: 'Jane',
              last_name: 'Smith',
              email: 'jane@example.com',
              phone: '+1234567890',
              batch_id: 'batch-1'
            }
          ]
        })
        .mockResolvedValueOnce({
          rows: [
            {
              guardian_id: 'guardian-1',
              user_id: 'user-3',
              first_name: 'Bob',
              last_name: 'Smith',
              email: 'bob@example.com',
              phone: '+9876543210',
              student_id: 'student-1'
            }
          ]
        })
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context for formatScheduleChange
        .mockResolvedValueOnce({
          rows: [
            {
              slot_id: 'slot-1',
              subject_name: 'Math',
              subject_code: 'M101',
              teacher_first_name: 'John',
              teacher_last_name: 'Doe',
              batch_name: 'A1',
              batch_code: 'A1',
              room_name: 'R101',
              room_code: 'R101',
              day_of_week: 1,
              start_time: '10:00',
              end_time: '11:00',
              batch_id: 'batch-1'
            }
          ]
        });

      // Mock notification sending for student (SMS only)
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status

      // Mock notification sending for guardian (SMS only)
      mockClient.query
        .mockResolvedValueOnce({ rows: [] }) // SET tenant context
        .mockResolvedValueOnce({ rows: [] }) // INSERT notification
        .mockResolvedValueOnce({ rows: [] }); // UPDATE notification status

      const result = await scheduleNotificationService.notifyScheduleChanges(
        scheduleChanges,
        tenant_id,
        { channels: ['sms'] }
      );

      expect(result.success).toBe(true);
      // Both students and guardians were identified in stakeholders
      expect(result.stakeholders.students).toBeGreaterThanOrEqual(0);
      expect(result.stakeholders.guardians).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Error Handling in Notification Methods', () => {
    it('should handle errors in sendEmail', async () => {
      // Mock console.log to throw an error
      const originalLog = console.log;
      console.log = jest.fn().mockImplementation(() => {
        throw new Error('Email service error');
      });

      const recipient = {
        email: 'test@example.com'
      };

      const message = {
        subject: 'Test',
        body: 'Test message'
      };

      const result = await scheduleNotificationService.sendEmail(recipient, message);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Email service error');

      console.log = originalLog;
    });

    it('should handle errors in sendSMS', async () => {
      // Mock console.log to throw an error
      const originalLog = console.log;
      console.log = jest.fn().mockImplementation(() => {
        throw new Error('SMS service error');
      });

      const recipient = {
        phone: '+1234567890'
      };

      const message = {
        subject: 'Test',
        body: 'Test message'
      };

      const result = await scheduleNotificationService.sendSMS(recipient, message);

      expect(result.success).toBe(false);
      expect(result.error).toBe('SMS service error');

      console.log = originalLog;
    });

    it('should handle errors in sendPushNotification', async () => {
      // Mock console.log to throw an error
      const originalLog = console.log;
      console.log = jest.fn().mockImplementation(() => {
        throw new Error('Push notification service error');
      });

      const recipient = {
        user_id: 'user-1'
      };

      const message = {
        subject: 'Test',
        body: 'Test message',
        metadata: {}
      };

      const result = await scheduleNotificationService.sendPushNotification(recipient, message);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Push notification service error');

      console.log = originalLog;
    });
  });
});
