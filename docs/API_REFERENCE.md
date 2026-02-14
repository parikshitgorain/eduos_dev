# EduOS Platform - Complete API Reference

**Version:** 1.0  
**Last Updated:** February 12, 2026  
**Status:** Production Ready - All 60 Backend Tasks Complete

---

## Table of Contents

1. [Overview](#overview)
2. [Authentication](#authentication)
3. [Base URLs](#base-urls)
4. [Common Headers](#common-headers)
5. [Error Handling](#error-handling)
6. [Rate Limiting](#rate-limiting)
7. [API Endpoints by Category](#api-endpoints-by-category)

---

## Overview

The EduOS Platform API is a RESTful API providing comprehensive access to all platform features. All endpoints use JSON for request/response bodies.

### Key Features

- **Multi-Tenant Isolation**: All data automatically scoped to authenticated tenant via PostgreSQL RLS
- **Role-Based Access Control**: Fine-grained permissions at endpoint and field level
- **Idempotency**: Critical operations support idempotency keys
- **API Versioning**: Version 1 via URL path (`/api/v1/`)
- **Rate Limiting**: Automatic rate limiting to prevent abuse
- **Audit Logging**: All operations automatically logged with tamper-evident hash chains
- **Offline Support**: Attendance sync with conflict resolution
- **AI Governance**: Kill switch and explainability for AI features

---

## Authentication

### Supported Methods

1. **OAuth 2.0 / OIDC** - Authorization Code Flow with PKCE
2. **JWT Bearer Tokens** - For API access
3. **SSO Integration** - Google and Microsoft
4. **Multi-Factor Authentication** - TOTP and backup codes

### Base Authentication Endpoints

```
GET  /.well-known/openid-configuration  # OIDC discovery
GET  /.well-known/jwks.json             # JSON Web Key Set
POST /auth/api/v1/auth/login            # Email/password login
POST /auth/api/v1/auth/mfa/verify       # MFA verification
POST /auth/api/v1/auth/forgot-password  # Password reset
GET  /auth/api/v1/auth/sso/:provider    # SSO initiation
POST /auth/token/refresh                # Refresh access token
POST /auth/token/verify                 # Verify token validity
GET  /auth/userinfo                     # Get user info
POST /auth/logout                       # Logout
GET  /auth/permissions                  # Get user permissions
```

---

## Base URLs

- **Development**: `http://localhost:3000`
- **Production**: `https://api.eduos.com`

---

## Common Headers

```
Authorization: Bearer <jwt_token>
Content-Type: application/json
X-Tenant-ID: <tenant_id>              # Optional, auto-resolved from token
X-Idempotency-Key: <unique_key>       # For idempotent operations
```

---

## Error Handling

### Standard Error Response

```json
{
  "error": "Error Type",
  "message": "Human-readable error message",
  "code": "ERROR_CODE",
  "field": "fieldName",              // For validation errors
  "details": {}                      // Additional context
}
```

### HTTP Status Codes

- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `409` - Conflict
- `422` - Unprocessable Entity
- `429` - Too Many Requests
- `500` - Internal Server Error
- `503` - Service Unavailable

---

## API Endpoints by Category


### 1. Authentication & Authorization

**Base Path**: `/auth`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/v1/auth/login` | Login with email/password |
| POST | `/api/v1/auth/mfa/verify` | Verify MFA code |
| POST | `/api/v1/auth/forgot-password` | Request password reset |
| GET | `/api/v1/auth/sso/:provider` | Initiate SSO (google, microsoft) |
| GET | `/:provider/login` | SSO provider login |
| GET | `/:provider/callback` | SSO callback handler |
| POST | `/token/refresh` | Refresh access token |
| POST | `/token/verify` | Verify token validity |
| GET | `/userinfo` | Get authenticated user info |
| POST | `/logout` | Logout and invalidate session |
| GET | `/permissions` | Get user permissions |
| GET | `/permissions/fields/:resourceType` | Get field-level permissions |

### 2. Multi-Factor Authentication (MFA)

**Base Path**: `/api/v1/mfa`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/setup` | Setup MFA for user |
| POST | `/enable` | Enable MFA |
| POST | `/disable` | Disable MFA |
| POST | `/verify` | Verify MFA code |
| POST | `/verify-backup` | Verify backup code |
| POST | `/regenerate-backup-codes` | Generate new backup codes |
| GET | `/status/:userId/:tenantId` | Get MFA status |
| GET | `/required/:userId/:tenantId` | Check if MFA required |
| POST | `/policy` | Set MFA policy |
| GET | `/policy/:tenantId` | Get MFA policy |

### 3. Session Management

**Base Path**: `/api/v1/sessions`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List user sessions |
| GET | `/:sessionId` | Get session details |
| DELETE | `/:sessionId` | Revoke specific session |
| DELETE | `/` | Revoke all sessions |
| GET | `/:sessionId/activity` | Get session activity |
| POST | `/revoke-security` | Revoke sessions for security |

### 4. Tenant Management

**Base Path**: `/api/v1/tenants`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/` | Create new tenant |
| GET | `/` | List all tenants |
| GET | `/:tenantId` | Get tenant details |
| PATCH | `/:tenantId` | Update tenant |
| GET | `/search` | Search tenants |
| GET | `/subdomain/:subdomain` | Get tenant by subdomain |

### 5. Domain Management

**Base Path**: `/api/v1/domains`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List tenant domains |
| GET | `/:domainId` | Get domain details |
| POST | `/` | Add custom domain |
| POST | `/:domainId/verify` | Verify domain ownership |
| DELETE | `/:domainId` | Remove domain |
| GET | `/cache/stats` | Get cache statistics |
| POST | `/cache/clear` | Clear domain cache |
| POST | `/:domainId/provision-ssl` | Provision SSL certificate |
| GET | `/jobs/status` | Get verification job status |
| POST | `/jobs/trigger` | Trigger verification job |

### 6. Hierarchy Management

**Base Path**: `/api/v1/hierarchy`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/institutes` | Create institute |
| GET | `/institutes` | List institutes |
| GET | `/institutes/:instituteId` | Get institute |
| PATCH | `/institutes/:instituteId` | Update institute |
| DELETE | `/institutes/:instituteId` | Delete institute |
| POST | `/centers` | Create center |
| GET | `/centers` | List centers |
| GET | `/centers/:centerId` | Get center |
| PATCH | `/centers/:centerId` | Update center |
| DELETE | `/centers/:centerId` | Delete center |
| POST | `/programs` | Create program |
| GET | `/programs` | List programs |
| GET | `/programs/:programId` | Get program |
| PATCH | `/programs/:programId` | Update program |
| DELETE | `/programs/:programId` | Delete program |
| POST | `/batches` | Create batch |
| GET | `/batches` | List batches |
| GET | `/batches/:batchId` | Get batch |
| PATCH | `/batches/:batchId` | Update batch |
| DELETE | `/batches/:batchId` | Delete batch |
| GET | `/:nodeId/children` | Get child nodes |
| GET | `/:nodeId/ancestors` | Get ancestor nodes |
| GET | `/tree` | Get full hierarchy tree |
| POST | `/permissions/resolve` | Resolve permissions |


### 7. Schema Management

**Base Path**: `/api/v1/schemas`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/` | Create schema snapshot |
| GET | `/` | List schema snapshots |
| GET | `/:snapshotId` | Get snapshot details |
| GET | `/latest/:formType` | Get latest schema for form type |
| GET | `/:snapshotId/history` | Get snapshot history |
| GET | `/:snapshotId/verify` | Verify snapshot integrity (SHA-256) |
| PATCH | `/:snapshotId/status` | Update snapshot status |
| POST | `/:snapshotId/export` | Export schema |
| POST | `/import` | Import schema |
| GET | `/field-types` | Get available field types |
| POST | `/integrity/check` | Check schema integrity |

### 8. Schema Migration

**Base Path**: `/api/v1/schema-migration`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/analyze` | Analyze migration impact |
| POST | `/dry-run` | Perform dry-run migration |
| POST | `/execute` | Execute migration |
| GET | `/` | List migrations |
| GET | `/:migrationId` | Get migration details |

### 9. Field Permissions

**Base Path**: `/api/v1`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/schemas/:id/preview` | Preview schema with permissions |
| GET | `/fields/:id/permissions` | Get field permissions |
| PUT | `/fields/:id/permissions` | Update field permissions |
| POST | `/fields/permissions/bulk` | Bulk update permissions |
| GET | `/fields/:id/permissions/user/:userId` | Get user field permissions |
| POST | `/fields/permissions/validate-hierarchy` | Validate permission hierarchy |

### 10. Student Management

**Base Path**: `/api/v1/students`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/check-duplicates` | Check for duplicate students (AI) |
| POST | `/batch-check-duplicates` | Batch duplicate check |
| GET | `/:studentId/timeline` | Get student timeline |
| GET | `/:studentId/timeline/events/:eventType/:eventId` | Get timeline event |
| GET | `/:studentId/timeline/export` | Export timeline |

### 11. Student Records

**Base Path**: `/api/v1/student-records`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/:recordId/render` | Render record with historic schema |
| POST | `/render/batch` | Batch render records |
| GET | `/student/:studentId/history` | Get student record history |
| POST | `/` | Create student record |
| POST | `/:recordId/transform` | Transform record to new schema |

### 12. Student Record Portability

**Base Path**: `/api/v1/student-portability`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/:studentId/export` | Export student data (JSON-LD) |
| POST | `/import` | Import student data |
| POST | `/verify` | Verify transfer package signature |
| GET | `/public-key` | Get public key for verification |

### 13. Enrollment Management

**Base Path**: `/api/v1/enrollments`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/` | Create enrollment |
| GET | `/:id` | Get enrollment |
| GET | `/` | List enrollments |
| PATCH | `/:id/status` | Update enrollment status |
| PATCH | `/:id/dates` | Update enrollment dates |
| GET | `/student/:studentId/history` | Get student enrollment history |
| POST | `/bulk` | Bulk enroll students |
| DELETE | `/:id` | Delete enrollment |

### 14. Attendance Management

**Base Path**: `/api/v1/attendance`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/sync` | Sync offline attendance records |
| GET | `/session/:sessionId` | Get session attendance |
| GET | `/conflicts` | Get sync conflicts |
| GET | `/reports/student/:studentId` | Get student attendance report |
| POST | `/reports/generate` | Generate attendance report |
| GET | `/reports/daily` | Get daily attendance report |
| GET | `/reports/weekly` | Get weekly attendance report |
| GET | `/reports/monthly` | Get monthly attendance report |

### 15. Academic Rules Engine

**Base Path**: `/api/v1/academic-rules`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/rules` | Create academic rule |
| GET | `/rules` | List rules |
| GET | `/rules/:ruleId` | Get rule details |
| PUT | `/rules/:ruleId` | Update rule |
| POST | `/rules/:ruleId/deactivate` | Deactivate rule |
| DELETE | `/rules/:ruleId` | Delete rule |
| GET | `/metadata/types` | Get rule types |
| POST | `/rules/validate` | Validate rule |
| POST | `/rules/evaluate` | Evaluate rules for student |
| GET | `/rules/evaluations/:studentId` | Get student evaluations |
| POST | `/overrides` | Create rule override |
| GET | `/overrides` | List overrides |
| GET | `/overrides/statistics` | Get override statistics |
| GET | `/overrides/pending/:role` | Get pending overrides |
| GET | `/overrides/student/:studentId` | Get student overrides |
| GET | `/overrides/:overrideId` | Get override details |
| POST | `/overrides/:overrideId/approve` | Approve override |
| POST | `/overrides/:overrideId/reject` | Reject override |
| POST | `/retroactive/analyze` | Analyze retroactive impact |
| POST | `/retroactive/request` | Request retroactive application |
| GET | `/retroactive/requests` | List retroactive requests |
| POST | `/retroactive/:requestId/approve` | Approve retroactive request |
| POST | `/retroactive/:requestId/reject` | Reject retroactive request |
| POST | `/retroactive/:requestId/apply` | Apply retroactive changes |
| POST | `/retroactive/snapshots/:snapshotId/rollback` | Rollback retroactive changes |


### 16. Scheduling System

**Base Path**: `/api/v1/schedules`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/validate` | Validate schedule for conflicts |
| POST | `/` | Create schedule slot |
| GET | `/` | List schedule slots |
| GET | `/proposals` | List schedule proposals |
| GET | `/proposals/:proposal_id` | Get proposal details |
| GET | `/:slot_id` | Get schedule slot |
| PUT | `/:slot_id` | Update schedule slot |
| DELETE | `/:slot_id` | Delete schedule slot |
| GET | `/conflicts/list` | List all conflicts |
| POST | `/optimize` | AI-assisted schedule optimization |
| POST | `/proposals/:proposal_id/publish` | Publish schedule proposal |
| POST | `/proposals/:proposal_id/reject` | Reject schedule proposal |
| POST | `/notify` | Send schedule notifications |
| GET | `/notifications/history` | Get notification history |
| GET | `/notifications/:notification_id` | Get notification details |

### 17. Schedule Overrides

**Base Path**: `/api/v1/schedule-overrides`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/` | Create schedule override |
| GET | `/` | List overrides |
| GET | `/:override_id` | Get override details |
| POST | `/:override_id/approve` | Approve override |
| POST | `/:override_id/reject` | Reject override |
| DELETE | `/:override_id` | Delete override |
| GET | `/effective-schedule/:date` | Get effective schedule for date |

### 18. Assessment & Examination System

**Base Path**: `/api/v1/assessments`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/exams` | Create exam |
| POST | `/exams/:examId/questions` | Add questions to exam |
| POST | `/exams/:examId/start` | Start exam session |
| POST | `/sessions/:sessionId/answers` | Submit answers |
| POST | `/sessions/:sessionId/events` | Log exam events |
| POST | `/sessions/:sessionId/submit` | Submit exam |
| GET | `/exams/:examId/statistics` | Get exam statistics |
| POST | `/sessions/:sessionId/detect-suspicious` | Detect suspicious activity |
| POST | `/grades` | Create grade record |
| POST | `/grades/:gradeId/finalize` | Finalize grade (immutable) |
| GET | `/grades/:gradeId/verify` | Verify grade signature (RSA) |
| POST | `/grades/:gradeId/appeals` | Create grade appeal |
| GET | `/appeals/:appealId` | Get appeal details |
| POST | `/appeals/:appealId/approve` | Approve appeal |
| POST | `/appeals/:appealId/resolve` | Resolve appeal |
| GET | `/grades/:gradeId/history` | Get grade history |
| GET | `/students/:studentId/appeals` | Get student appeals |
| GET | `/appeals/pending/:role` | Get pending appeals |
| POST | `/question-banks` | Create question bank |
| GET | `/question-banks` | List question banks |
| GET | `/question-banks/:bankId` | Get question bank |
| POST | `/question-banks/:bankId/questions` | Add question to bank |
| PUT | `/questions/:questionId` | Update question |
| DELETE | `/questions/:questionId` | Delete question |
| POST | `/question-banks/:bankId/publish` | Publish question bank |
| POST | `/question-banks/:bankId/version` | Create new version |
| GET | `/questions/:questionId/analytics` | Get question analytics |
| GET | `/question-banks/:bankId/analytics` | Get bank analytics |
| GET | `/question-banks/:bankId/export` | Export question bank |
| POST | `/question-banks/import` | Import question bank |

### 19. Duplicate Detection & Review Queue

**Base Path**: `/api/v1/duplicate-review-queue`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List duplicate candidates |
| POST | `/` | Add to review queue |
| GET | `/:queue_id` | Get queue item details |
| PATCH | `/:queue_id/review` | Review and decide on duplicate |
| GET | `/stats/summary` | Get queue statistics |

### 20. Merge Operations

**Base Path**: `/api/v1/merges`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/` | Merge student records |
| POST | `/impact-assessment` | Assess merge impact |
| GET | `/:mergeId` | Get merge details |
| GET | `/student/:studentId/history` | Get student merge history |
| POST | `/:mergeId/restore` | Restore merged record |
| GET | `/:mergeId/restore-preview` | Preview restore operation |

### 21. Approval Queue (HITL)

**Base Path**: `/api/v1/approvals`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/recommendations` | Create AI recommendation |
| GET | `/recommendations` | List recommendations |
| GET | `/recommendations/:id` | Get recommendation details |
| POST | `/recommendations/:id/approve` | Approve recommendation |
| POST | `/recommendations/:id/reject` | Reject recommendation |
| POST | `/recommendations/:id/request-info` | Request more information |
| GET | `/stats` | Get approval statistics |
| GET | `/recommendations/:id/audit` | Get recommendation audit trail |
| POST | `/expire` | Expire old recommendations |

### 22. AI Kill Switch

**Base Path**: `/api/v1/ai`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/kill-switch` | Get kill switch status |
| POST | `/kill-switch/toggle` | Toggle kill switch |
| GET | `/kill-switch/history` | Get kill switch history |

### 23. AI Model Lifecycle Management

**Base Path**: `/api/v1/ai-models`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List AI models |
| POST | `/` | Register new model |
| GET | `/:modelId` | Get model details |
| GET | `/:modelId/changelog` | Get model changelog |
| PATCH | `/:modelId/status` | Update model status |
| GET | `/name/:modelName/versions` | Get model versions |
| GET | `/name/:modelName/production` | Get production model |
| POST | `/:modelId/validate` | Validate model |
| GET | `/:modelId/validations` | Get model validations |
| POST | `/validations/:validationId/approve` | Approve validation |
| POST | `/validations/:validationId/reject` | Reject validation |
| POST | `/:modelId/rollback` | Rollback model |
| POST | `/:modelId/monitor` | Monitor model performance |
| GET | `/name/:modelName/rollback-history` | Get rollback history |
| GET | `/:modelId/performance-monitoring` | Get performance metrics |


### 24. Payment Management

**Base Path**: `/api/v1/payments`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Payment gateway health check |
| GET | `/methods` | Get available payment methods |
| POST | `/` | Create payment |
| GET | `/` | List payments |

### 25. Invoices

**Base Path**: `/api/v1/invoices`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/` | Create invoice |
| GET | `/:id` | Get invoice |
| GET | `/number/:invoice_number` | Get invoice by number |
| GET | `/` | List invoices |
| PATCH | `/:id/status` | Update invoice status |
| GET | `/:id/pdf` | Generate invoice PDF |
| GET | `/gaps/detect` | Detect invoice number gaps |

### 26. Refunds

**Base Path**: `/api/v1/refunds`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/` | Request refund |
| GET | `/` | List refunds |
| GET | `/:id` | Get refund details |
| POST | `/:id/approve` | Approve refund |
| POST | `/:id/reject` | Reject refund |
| POST | `/:id/process` | Process refund |
| GET | `/stats` | Get refund statistics |

### 27. Bank Reconciliation

**Base Path**: `/api/v1/reconciliation`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/upload` | Upload bank statement |
| POST | `/:sessionId/reconcile` | Reconcile transactions |
| GET | `/:sessionId` | Get reconciliation session |
| GET | `/` | List reconciliation sessions |
| POST | `/:sessionId/manual-match` | Manual transaction match |
| POST | `/:sessionId/complete` | Complete reconciliation |
| GET | `/:sessionId/export` | Export reconciliation report |

### 28. Audit Logs

**Base Path**: `/api/v1/audit-logs`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/` | List audit logs |
| GET | `/event-types` | Get event types |
| GET | `/actions` | Get action types |
| GET | `/retention-policy` | Get retention policy |
| GET | `/:id` | Get audit log entry |
| POST | `/export` | Export audit logs |
| POST | `/verify` | Verify hash chain integrity |
| POST | `/retention-policy` | Update retention policy |

### 29. Audit Dashboard

**Base Path**: `/api/v1/audit-dashboard`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/summary` | Get audit summary |
| GET | `/recent-activity` | Get recent activity |
| GET | `/top-users` | Get top users by activity |
| GET | `/suspicious-events` | Get suspicious events |
| GET | `/anomalies` | Detect anomalies |
| POST | `/reports/gdpr` | Generate GDPR report |
| POST | `/reports/ferpa` | Generate FERPA report |
| POST | `/alerts/configure` | Configure alerts |
| GET | `/alerts/list` | List configured alerts |

### 30. Notifications

**Base Path**: `/api/v1/notifications`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/templates` | Create notification template |
| PUT | `/templates/:templateId/publish` | Publish template |
| PUT | `/templates/:templateId` | Update template |
| POST | `/templates/:templateId/request-approval` | Request approval |
| POST | `/templates/:templateId/approve` | Approve template |
| POST | `/templates/:templateId/reject` | Reject template |
| GET | `/templates/:templateName/versions` | Get template versions |
| POST | `/templates/:templateId/preview` | Preview template |
| GET | `/templates` | List templates |
| GET | `/templates/:templateId` | Get template |
| POST | `/templates/:templateId/render` | Render template |
| POST | `/send` | Send notification |
| GET | `/` | List notifications |
| PUT | `/:notificationId/read` | Mark as read |
| POST | `/opt-out` | Opt out of notifications |
| POST | `/opt-in` | Opt in to notifications |
| GET | `/metrics` | Get notification metrics |
| GET | `/preferences` | Get user preferences |
| PUT | `/preferences/dnd` | Set do-not-disturb |
| POST | `/consent` | Update notification consent |
| POST | `/unsubscribe/public` | Public unsubscribe |
| GET | `/analytics` | Get notification analytics |
| GET | `/analytics/segment` | Get segment analytics |
| GET | `/analytics/export` | Export analytics |
| POST | `/:notificationId/retry` | Retry failed notification |
| GET | `/:notificationId/status` | Get notification status |
| GET | `/failed` | List failed notifications |

### 31. Consent Management

**Base Path**: `/api/v1/consents`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/` | Record consent |
| POST | `/bulk` | Bulk record consents |
| GET | `/statistics` | Get consent statistics |
| GET | `/:userId` | Get user consents |
| GET | `/:userId/:purpose` | Get specific consent |
| GET | `/:userId/:purpose/history` | Get consent history |
| POST | `/:userId/:purpose/withdraw` | Withdraw consent |
| GET | `/:userId/:purpose/check` | Check consent status |

### 32. Data Deletion

**Base Path**: `/api/v1/data-deletion`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/pending` | List pending deletions |
| POST | `/:jobId/process` | Process deletion job |
| GET | `/:jobId` | Get deletion job status |
| GET | `/user/:userId` | Get user deletion jobs |
| POST | `/:jobId/cancel` | Cancel deletion job |

### 33. DSAR (Data Subject Access Requests)

**Base Path**: `/api/v1/dsar`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/request` | Create DSAR request |
| GET | `/pending` | List pending requests |
| POST | `/:requestId/process` | Process DSAR request |
| GET | `/:requestId` | Get request status |
| GET | `/user/:userId` | Get user DSAR requests |
| GET | `/:exportId/download` | Download DSAR export |


### 34. Minors Protection

**Base Path**: `/api/v1/minors-protection`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/:userId/check` | Check if user is minor |
| GET | `/:userId/protection-status` | Get protection status |
| POST | `/consent/request` | Request parental consent |
| POST | `/consent/:requestId/approve` | Approve consent request |
| POST | `/consent/:requestId/deny` | Deny consent request |
| GET | `/consent/pending/:guardianId` | Get pending consent requests |
| GET | `/consent/review` | List consents for review |
| POST | `/consent/:consentId/reverify` | Reverify consent |
| GET | `/:userId/consent/:purpose` | Get consent for purpose |

### 35. Legal Hold

**Base Path**: `/api/v1/legal-hold`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/` | Create legal hold |
| GET | `/` | List legal holds |
| GET | `/:holdId` | Get legal hold details |
| POST | `/:caseId/release` | Release legal hold |
| GET | `/check/:entityType/:entityId` | Check if entity on hold |
| POST | `/impact-assessment` | Assess legal hold impact |

### 36. SuperAdmin Impersonation

**Base Path**: `/api/v1/impersonation`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/request` | Request impersonation |
| POST | `/approve/:requestId` | Approve impersonation request |
| POST | `/reject/:requestId` | Reject impersonation request |
| POST | `/start` | Start impersonation session |
| POST | `/end/:sessionId` | End impersonation session |
| GET | `/session/:sessionId` | Get impersonation session |
| GET | `/pending` | List pending requests |
| GET | `/audit-report` | Get impersonation audit report |
| POST | `/log-action` | Log impersonation action |

### 37. Guardian & Family Management

**Base Path**: `/api/v1/guardians`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/` | Create guardian |
| GET | `/:guardianId` | Get guardian details |
| PUT | `/:guardianId` | Update guardian |
| DELETE | `/:guardianId` | Delete guardian |
| POST | `/relationships` | Create guardian-student relationship |
| GET | `/students/:studentId/guardians` | Get student guardians |
| GET | `/:guardianId/students` | Get guardian's students |
| PUT | `/relationships/:relationshipId` | Update relationship |
| DELETE | `/relationships/:relationshipId` | Delete relationship |
| GET | `/:guardianId/access/:studentId/:resourceType` | Check guardian access |
| GET | `/students/:studentId/authorized/:resourceType` | Get authorized guardians |
| PUT | `/relationships/:relationshipId/custody` | Update custody status |
| POST | `/students/:studentId/emergency-contacts` | Add emergency contact |
| GET | `/students/:studentId/emergency-contacts` | List emergency contacts |
| PUT | `/emergency-contacts/:contactId` | Update emergency contact |
| DELETE | `/emergency-contacts/:contactId` | Delete emergency contact |
| POST | `/students/:studentId/emergency-contacts/reorder` | Reorder emergency contacts |

### 38. Data Retention Policies

**Base Path**: `/api/v1/policies/retention`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/` | Create retention policy |
| GET | `/` | List retention policies |
| GET | `/:id` | Get retention policy |
| PATCH | `/:id` | Update retention policy |
| DELETE | `/:id` | Delete retention policy |
| POST | `/calculate-lifecycle` | Calculate lifecycle dates |
| GET | `/statistics` | Get policy statistics |
| GET | `/records/archival` | Get records eligible for archival |
| GET | `/records/deletion` | Get records eligible for deletion |

### 39. Data Lifecycle Management

**Base Path**: `/api/v1/lifecycle`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/process` | Process lifecycle transitions |
| GET | `/history` | Get lifecycle history |
| GET | `/stats` | Get lifecycle statistics |
| POST | `/transition` | Manual lifecycle transition |
| GET | `/stage/:dataType/:recordDate` | Get lifecycle stage |

### 40. Data Minimization

**Base Path**: `/api/v1/minimization`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/recommendations` | Get minimization recommendations |
| POST | `/proposals` | Create minimization proposal |
| GET | `/proposals` | List proposals |
| POST | `/proposals/:id/approve` | Approve proposal |
| POST | `/proposals/:id/reject` | Reject proposal |
| POST | `/proposals/:id/execute` | Execute proposal |

### 41. Accessibility Compliance

**Base Path**: `/api/v1/accessibility`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/audit` | Run accessibility audit |
| POST | `/check-contrast` | Check color contrast |
| POST | `/validate-keyboard` | Validate keyboard navigation |
| POST | `/check-screen-reader` | Check screen reader compatibility |
| POST | `/reports` | Generate accessibility report |
| GET | `/reports` | List accessibility reports |

### 42. Alt Text Generation (AI)

**Base Path**: `/api/v1/alt-text`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/generate` | Generate alt text for image |
| POST | `/batch` | Batch generate alt text |
| PUT | `/:fileId` | Update alt text |
| GET | `/:fileId` | Get alt text |
| POST | `/validate` | Validate alt text quality |

### 43. Content Simplification (AI)

**Base Path**: `/api/v1/content`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/simplify` | Simplify content |
| GET | `/preferences` | Get simplification preferences |
| PUT | `/preferences` | Update preferences |
| GET | `/history` | Get simplification history |
| PUT | `/simplifications/:id/override` | Override simplification |

### 44. Media Storage & Lifecycle

**Base Path**: `/api/v1/media`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/upload` | Upload media file |
| GET | `/stats` | Get storage statistics |
| POST | `/lifecycle/apply` | Apply lifecycle policy |
| GET | `/:id` | Get media metadata |
| GET | `/:id/url` | Get signed URL |
| POST | `/:id/transition` | Transition storage tier |
| DELETE | `/:id` | Delete media |

### 45. Credential Verification (Blockchain)

**Base Path**: `/api/v1/credentials`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/issue` | Issue credential |
| GET | `/verify/:credentialId` | Verify credential |
| POST | `/revoke` | Revoke credential |
| POST | `/anchor-blockchain` | Anchor to blockchain |
| GET | `/history/:credentialId` | Get credential history |
| POST | `/batch-issue` | Batch issue credentials |
| GET | `/qr/:credentialId` | Get QR code |


### 46. LTI 1.3 Integration

**Base Path**: `/api/v1/lti`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/platforms` | Register LTI platform |
| POST | `/login` | LTI login initiation |
| POST | `/launch` | LTI resource launch |
| GET | `/deep-link/resources` | Get deep link resources |
| POST | `/deep-link/response` | Handle deep link response |
| POST | `/grades/:lineItemId` | Submit grades to LMS |
| POST | `/roster/sync` | Sync roster from LMS |
| GET | `/platforms` | List registered platforms |

### 47. OneRoster v1.1 Export

**Base Path**: `/api/v1/oneroster`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/exports` | Create OneRoster export |
| GET | `/exports/:exportId` | Get export status |
| GET | `/exports/:exportId/download` | Download export ZIP |
| DELETE | `/exports/:exportId` | Delete export |

### 48. Workflow Engine

**Base Path**: `/api/v1/workflows`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/` | Create workflow |
| GET | `/` | List workflows |
| GET | `/:id` | Get workflow details |
| PUT | `/:id` | Update workflow |
| POST | `/:id/publish` | Publish workflow |
| POST | `/:id/test` | Test workflow in sandbox |
| POST | `/ab-tests` | Create A/B test |
| POST | `/ab-tests/:id/start` | Start A/B test |
| POST | `/:id/deploy` | Deploy workflow |
| GET | `/:id/executions` | Get workflow executions |
| GET | `/executions/:executionId` | Get execution details |
| DELETE | `/:id` | Delete workflow |

### 49. Cache Management

**Base Path**: `/api/v1/cache`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/stats` | Get cache statistics |
| POST | `/invalidate` | Invalidate cache key |
| POST | `/invalidate-tenant` | Invalidate tenant cache |
| POST | `/clear` | Clear all cache |
| POST | `/reset-stats` | Reset cache statistics |
| POST | `/warmup` | Warm up cache |

### 50. IP Access Control

**Base Path**: `/api/v1/ip-access`

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/blacklist` | Get IP blacklist |
| GET | `/whitelist` | Get IP whitelist |
| POST | `/blacklist` | Add IP to blacklist |
| DELETE | `/blacklist/:ip` | Remove IP from blacklist |
| POST | `/whitelist` | Add IP to whitelist |
| DELETE | `/whitelist/:ip` | Remove IP from whitelist |
| GET | `/check/:ip` | Check IP access |

### 51. Webhooks

**Base Path**: `/api/v1/webhooks`

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/payments` | Payment webhook handler |
| GET | `/health` | Webhook health check |
| GET | `/retry/stats` | Get retry statistics |
| POST | `/retry/process` | Process retry queue |

---

## Rate Limiting

All API endpoints are rate-limited to prevent abuse:

- **Anonymous requests**: 100 requests per 15 minutes
- **Authenticated requests**: 1000 requests per 15 minutes
- **Admin requests**: 5000 requests per 15 minutes

Rate limit headers:
```
X-RateLimit-Limit: 1000
X-RateLimit-Remaining: 999
X-RateLimit-Reset: 1640995200
```

---

## Idempotency

Critical operations support idempotency keys to prevent duplicate processing:

```
POST /api/v1/payments
X-Idempotency-Key: unique-key-12345
```

Idempotent operations:
- Payment creation
- Invoice generation
- Student enrollment
- Merge operations
- Webhook processing

---

## Pagination

List endpoints support pagination:

**Query Parameters:**
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 20, max: 100)
- `sort` - Sort field
- `order` - Sort order (asc/desc)

**Response:**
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

---

## Filtering & Search

Most list endpoints support filtering:

**Query Parameters:**
- `search` - Full-text search
- `status` - Filter by status
- `created_after` - Filter by creation date
- `created_before` - Filter by creation date

**Example:**
```
GET /api/v1/students?search=john&status=active&limit=50
```

---

## Webhooks

The platform can send webhooks for various events:

### Supported Events

- `payment.succeeded`
- `payment.failed`
- `invoice.created`
- `student.enrolled`
- `grade.finalized`
- `schedule.published`
- `duplicate.detected`
- `ai.kill_switch.toggled`

### Webhook Payload

```json
{
  "event": "payment.succeeded",
  "timestamp": "2026-02-12T10:30:00Z",
  "tenant_id": "uuid",
  "data": {
    "payment_id": "uuid",
    "amount": 1000,
    "currency": "USD"
  },
  "signature": "sha256_signature"
}
```

### Webhook Security

- All webhooks include HMAC-SHA256 signature
- Verify signature using webhook secret
- Implement idempotency using `event_id`
- Automatic retry with exponential backoff

---

## OpenAPI Specification

Full OpenAPI 3.0 specification available at:
```
GET /api/v1/docs/openapi.json
```

Interactive API documentation:
```
GET /api/v1/docs
```

---

## Support & Resources

- **API Status**: https://status.eduos.com
- **Developer Portal**: https://developers.eduos.com
- **Support Email**: api-support@eduos.com
- **GitHub**: https://github.com/eduos/platform

---

**Last Updated:** February 12, 2026  
**API Version:** 1.0  
**Backend Status:** ✅ Production Ready (60/60 tasks complete, 3,927 tests passing)
