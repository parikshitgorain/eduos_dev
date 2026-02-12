# Frontend API Quick Reference

**Last Updated:** February 12, 2026  
**For:** Frontend Development Team  
**Backend Status:** ✅ 100% Complete

---

## Quick Start

### Base URL
```
Development: http://localhost:3000
Production: https://api.eduos.com
```

### Authentication
```javascript
// All requests need Authorization header
headers: {
  'Authorization': `Bearer ${token}`,
  'Content-Type': 'application/json'
}
```

---

## Most Used Endpoints for Frontend

### 1. Authentication

```javascript
// Login
POST /auth/api/v1/auth/login
Body: { email, password, tenantId }

// MFA Verify
POST /auth/api/v1/auth/mfa/verify
Body: { sessionId, code }

// SSO
GET /auth/api/v1/auth/sso/:provider  // google or microsoft

// Logout
POST /auth/logout
```

### 2. Dashboard Data

```javascript
// Get current user
GET /auth/userinfo

// Get user permissions
GET /auth/permissions

// Get hierarchy tree (for navigation)
GET /api/v1/hierarchy/tree
```

### 3. Student Management

```javascript
// List students (with pagination)
GET /api/v1/students?page=1&limit=20&search=john

// Check duplicates (AI)
POST /api/v1/students/check-duplicates
Body: { firstName, lastName, dateOfBirth, email }

// Get student timeline
GET /api/v1/students/:studentId/timeline

// Export student data
GET /api/v1/student-portability/:studentId/export
```

### 4. Attendance

```javascript
// Sync offline attendance
POST /api/v1/attendance/sync
Body: { records: [...] }

// Get session attendance
GET /api/v1/attendance/session/:sessionId

// Get conflicts
GET /api/v1/attendance/conflicts

// Generate report
POST /api/v1/attendance/reports/generate
Body: { startDate, endDate, classId }
```

### 5. Grades

```javascript
// Create grade
POST /api/v1/assessments/grades
Body: { studentId, examId, score, ... }

// Finalize grade (makes immutable)
POST /api/v1/assessments/grades/:gradeId/finalize

// Verify grade signature
GET /api/v1/assessments/grades/:gradeId/verify

// Get grade history
GET /api/v1/assessments/grades/:gradeId/history
```

### 6. Scheduling

```javascript
// Validate schedule
POST /api/v1/schedules/validate
Body: { teacherId, roomId, startTime, endTime, ... }

// Create schedule
POST /api/v1/schedules
Body: { ... }

// Get conflicts
GET /api/v1/schedules/conflicts/list

// AI optimization
POST /api/v1/schedules/optimize
Body: { constraints, preferences }
```

### 7. Academic Rules

```javascript
// Evaluate rules for student
POST /api/v1/academic-rules/rules/evaluate
Body: { studentId, context }

// Get student evaluations
GET /api/v1/academic-rules/rules/evaluations/:studentId

// Create override
POST /api/v1/academic-rules/overrides
Body: { ruleId, studentId, reason, ... }
```

### 8. Notifications

```javascript
// Send notification
POST /api/v1/notifications/send
Body: { userId, templateId, data }

// List user notifications
GET /api/v1/notifications?userId=:userId

// Mark as read
PUT /api/v1/notifications/:notificationId/read
```

### 9. Reports

```javascript
// Attendance report
POST /api/v1/attendance/reports/generate

// Grade reports
GET /api/v1/assessments/exams/:examId/statistics

// Audit reports
POST /api/v1/audit-dashboard/reports/gdpr
POST /api/v1/audit-dashboard/reports/ferpa
```

### 10. AI Features

```javascript
// Check AI kill switch status
GET /api/v1/ai/kill-switch

// Get duplicate candidates
GET /api/v1/duplicate-review-queue

// Merge students
POST /api/v1/merges
Body: { primaryStudentId, duplicateStudentId, fieldSelections }

// Get AI model status
GET /api/v1/ai-models/name/:modelName/production
```

---

## Common Patterns

### Pagination
```javascript
GET /api/v1/students?page=1&limit=20&sort=lastName&order=asc
```

### Filtering
```javascript
GET /api/v1/students?status=active&search=john&created_after=2026-01-01
```

### Error Handling
```javascript
try {
  const response = await apiClient.post('/api/v1/students', data);
} catch (error) {
  if (error.response?.status === 401) {
    // Session expired - redirect to login
  } else if (error.response?.status === 400) {
    // Validation error - show field errors
  } else {
    // Generic error
  }
}
```

### Idempotency
```javascript
// For critical operations
headers: {
  'X-Idempotency-Key': generateUniqueKey()
}
```

---

## Response Formats

### Success Response
```json
{
  "data": { ... },
  "message": "Success"
}
```

### List Response
```json
{
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 150,
    "totalPages": 8
  }
}
```

### Error Response
```json
{
  "error": "Bad Request",
  "message": "Validation failed",
  "code": "VALIDATION_ERROR",
  "field": "email",
  "details": { ... }
}
```

---

## Rate Limits

- Anonymous: 100 requests / 15 min
- Authenticated: 1000 requests / 15 min
- Admin: 5000 requests / 15 min

Check headers:
```
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 999
X-RateLimit-Reset: 1640995200
```

---

## Testing with Postman/curl

### Example: Login
```bash
curl -X POST http://localhost:3000/auth/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@example.com",
    "password": "password123",
    "tenantId": "tenant-uuid"
  }'
```

### Example: Get Students
```bash
curl -X GET "http://localhost:3000/api/v1/students?page=1&limit=10" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## WebSocket Support

Currently not implemented. All real-time features use polling or webhooks.

---

## File Uploads

```javascript
// Media upload
POST /api/v1/media/upload
Content-Type: multipart/form-data

const formData = new FormData();
formData.append('file', file);
formData.append('metadata', JSON.stringify({ ... }));

await apiClient.post('/api/v1/media/upload', formData, {
  headers: { 'Content-Type': 'multipart/form-data' }
});
```

---

## Offline Support

### Attendance Sync
```javascript
// Store offline
const offlineRecords = [];
offlineRecords.push({
  studentId,
  status,
  timestamp,
  sessionId
});

// Sync when online
await apiClient.post('/api/v1/attendance/sync', {
  records: offlineRecords
});
```

---

## Security Best Practices

1. **Always use HTTPS in production**
2. **Store tokens securely** (localStorage with expiration)
3. **Validate all inputs** client-side before sending
4. **Handle 401 errors** by redirecting to login
5. **Use idempotency keys** for critical operations
6. **Sanitize user inputs** to prevent XSS
7. **Implement CSRF protection** for state-changing operations

---

## Complete API Documentation

For full API documentation with all 400+ endpoints, see:
- **[docs/API_REFERENCE.md](./API_REFERENCE.md)**

---

**Quick Reference Version:** 1.0  
**Last Updated:** February 12, 2026
