# Frontend Integration Plan: Filling the Gap

## Executive Summary

The existing frontend spec (`.kiro/specs/complete-frontend-application/`) covers **25% of backend capabilities**. This document provides a concrete plan to integrate the **15 missing feature domains** representing **75% of backend functionality** into the existing spec structure.

## Current State Analysis

### What's Already in the Spec

**Phase 1-3 (Complete):**
- ✅ Foundation (i18n, offline, shared components)
- ✅ Core Data (Students, Teachers, Classes, Organization)
- ✅ Offline Engine (Attendance with offline support)

**Phase 4-5 (Partially Complete):**
- ✅ Grades Module (basic)
- ✅ Scheduling Module (basic)
- ✅ Reports Module (basic)
- ✅ Guardians Module (basic)
- ✅ Settings Module (basic)
- ✅ AI Features (duplicate detection, risk scoring, explainability, kill switch)

### What's Missing (15 Major Domains)

1. **SuperAdmin Portal** - Multi-tenant management, tenant provisioning, impersonation
2. **Payment System** - Invoices, refunds, bank reconciliation, payment gateways
3. **Exam System** - Question banks, exam sessions, proctoring, suspicious activity
4. **Communication System** - Multi-channel messaging, templates, notification fallback
5. **Compliance Tools** - COPPA, GDPR, consent management, data minimization, legal holds
6. **LTI Integration** - LMS integration, deep linking, roster sync, grade passback
7. **OneRoster Integration** - Roster import/export, data sync
8. **Workflow Engine** - Automated workflows, triggers, actions, sandbox testing
9. **Credential System** - Blockchain-anchored credentials, verification, QR codes
10. **Media Management** - Storage tiers, lifecycle management, signed URLs
11. **Content Simplification** - AI-powered text simplification, reading levels
12. **Academic Rules** - Rule engine, overrides, approval workflows
13. **Custom Schemas** - Dynamic form builder, schema versioning, migrations
14. **Advanced Enrollment** - Enrollment workflows, waitlists, prerequisites
15. **Advanced Features** - IP control, webhooks, feature flags, backup/DR

## Integration Strategy


### Approach: Extend Existing Phases

Rather than creating new phases, we'll **extend Phase 4 and Phase 5** with the missing features:

- **Phase 4 (Feature Modules)** - Add 8 new feature modules
- **Phase 5 (Polish & Advanced)** - Add 7 advanced/compliance modules

This maintains the existing structure while filling gaps systematically.

## Detailed Integration Plan

### Phase 4 Extensions: Feature Modules

#### 4.11 Payment System Module (NEW)

**Priority:** P1 (High) - Revenue-critical functionality

**Tasks to Add:**
- [ ] 4.11.1 Create `src/features/payments/types/payment.types.ts`
- [ ] 4.11.2 Create `src/features/payments/services/paymentService.ts`
  - `getInvoices(filters)`, `createInvoice(data)`, `getInvoice(id)`
  - `processPayment(invoiceId, paymentData)`, `getPaymentStatus(id)`
  - `requestRefund(paymentId, reason)`, `getRefunds(filters)`
- [ ] 4.11.3 Create `src/features/payments/hooks/usePayments.ts`
- [ ] 4.11.4 Create `src/features/payments/components/InvoiceTable.tsx`
- [ ] 4.11.5 Create `src/features/payments/components/PaymentForm.tsx`
- [ ] 4.11.6 Create `src/features/payments/components/RefundManager.tsx`
- [ ] 4.11.7 Create `src/features/payments/components/BankReconciliation.tsx`
- [ ] 4.11.8 Create `src/features/payments/pages/PaymentsPage.tsx`

**Backend APIs:**
- `/api/v1/payments/*` (invoices, payments, refunds, reconciliation)

#### 4.12 Exam System Module (NEW)

**Priority:** P1 (High) - Core academic functionality

**Tasks to Add:**
- [ ] 4.12.1 Create `src/features/exams/types/exam.types.ts`
- [ ] 4.12.2 Create `src/features/exams/services/examService.ts`
  - `getQuestionBanks()`, `createQuestion(data)`, `getExamSessions()`
  - `startExamSession(examId)`, `submitAnswer(sessionId, questionId, answer)`
  - `endExamSession(sessionId)`, `getSuspiciousActivities(sessionId)`
- [ ] 4.12.3 Create `src/features/exams/hooks/useExams.ts`
- [ ] 4.12.4 Create `src/features/exams/components/QuestionBankManager.tsx`
- [ ] 4.12.5 Create `src/features/exams/components/ExamBuilder.tsx`
- [ ] 4.12.6 Create `src/features/exams/components/ExamSession.tsx`
- [ ] 4.12.7 Create `src/features/exams/components/ProctorDashboard.tsx`
- [ ] 4.12.8 Create `src/features/exams/pages/ExamsPage.tsx`

**Backend APIs:**
- `/api/v1/exams/*` (question banks, sessions, proctoring)

#### 4.13 Communication System Module (NEW)

**Priority:** P1 (High) - Critical for stakeholder engagement

**Tasks to Add:**
- [ ] 4.13.1 Create `src/features/communications/types/communication.types.ts`
- [ ] 4.13.2 Create `src/features/communications/services/communicationService.ts`
  - `getNotifications(filters)`, `sendNotification(data)`
  - `getTemplates()`, `createTemplate(data)`, `updateTemplate(id, data)`
  - `getNotificationHistory()`, `getNotificationAnalytics()`
- [ ] 4.13.3 Create `src/features/communications/hooks/useCommunications.ts`
- [ ] 4.13.4 Create `src/features/communications/components/NotificationComposer.tsx`
- [ ] 4.13.5 Create `src/features/communications/components/TemplateManager.tsx`
- [ ] 4.13.6 Create `src/features/communications/components/NotificationHistory.tsx`
- [ ] 4.13.7 Create `src/features/communications/components/ChannelSelector.tsx`
- [ ] 4.13.8 Create `src/features/communications/pages/CommunicationsPage.tsx`

**Backend APIs:**
- `/api/v1/notifications/*` (templates, sending, history, analytics)

#### 4.14 LTI Integration Module (NEW)

**Priority:** P2 (Medium) - Important for LMS integration

**Tasks to Add:**
- [ ] 4.14.1 Create `src/features/lti/types/lti.types.ts`
- [ ] 4.14.2 Create `src/features/lti/services/ltiService.ts`
  - `getLTIPlatforms()`, `registerPlatform(data)`, `launchLTI(platformId)`
  - `syncRoster(platformId)`, `passbackGrade(lineItemId, studentId, score)`
- [ ] 4.14.3 Create `src/features/lti/hooks/useLTI.ts`
- [ ] 4.14.4 Create `src/features/lti/components/PlatformManager.tsx`
- [ ] 4.14.5 Create `src/features/lti/components/RosterSync.tsx`
- [ ] 4.14.6 Create `src/features/lti/components/GradePassback.tsx`
- [ ] 4.14.7 Create `src/features/lti/pages/LTIPage.tsx`

**Backend APIs:**
- `/api/v1/lti/*` (platforms, launches, roster, grades)

#### 4.15 Workflow Engine Module (NEW)

**Priority:** P2 (Medium) - Automation capability

**Tasks to Add:**
- [ ] 4.15.1 Create `src/features/workflows/types/workflow.types.ts`
- [ ] 4.15.2 Create `src/features/workflows/services/workflowService.ts`
  - `getWorkflows()`, `createWorkflow(data)`, `updateWorkflow(id, data)`
  - `testWorkflow(id)`, `activateWorkflow(id)`, `getExecutionHistory(id)`
- [ ] 4.15.3 Create `src/features/workflows/hooks/useWorkflows.ts`
- [ ] 4.15.4 Create `src/features/workflows/components/WorkflowBuilder.tsx`
- [ ] 4.15.5 Create `src/features/workflows/components/TriggerSelector.tsx`
- [ ] 4.15.6 Create `src/features/workflows/components/ActionBuilder.tsx`
- [ ] 4.15.7 Create `src/features/workflows/components/WorkflowTester.tsx`
- [ ] 4.15.8 Create `src/features/workflows/pages/WorkflowsPage.tsx`

**Backend APIs:**
- `/api/v1/workflows/*` (CRUD, testing, execution)


#### 4.16 Credential System Module (NEW)

**Priority:** P2 (Medium) - Differentiator feature

**Tasks to Add:**
- [ ] 4.16.1 Create `src/features/credentials/types/credential.types.ts`
- [ ] 4.16.2 Create `src/features/credentials/services/credentialService.ts`
  - `getCredentials(filters)`, `issueCredential(data)`, `verifyCredential(id)`
  - `revokeCredential(id, reason)`, `getBlockchainProof(id)`
- [ ] 4.16.3 Create `src/features/credentials/hooks/useCredentials.ts`
- [ ] 4.16.4 Create `src/features/credentials/components/CredentialIssuer.tsx`
- [ ] 4.16.5 Create `src/features/credentials/components/CredentialViewer.tsx`
- [ ] 4.16.6 Create `src/features/credentials/components/QRCodeGenerator.tsx`
- [ ] 4.16.7 Create `src/features/credentials/components/VerificationPanel.tsx`
- [ ] 4.16.8 Create `src/features/credentials/pages/CredentialsPage.tsx`

**Backend APIs:**
- `/api/v1/credentials/*` (issue, verify, revoke, blockchain)

#### 4.17 Media Management Module (NEW)

**Priority:** P2 (Medium) - Infrastructure capability

**Tasks to Add:**
- [ ] 4.17.1 Create `src/features/media/types/media.types.ts`
- [ ] 4.17.2 Create `src/features/media/services/mediaService.ts`
  - `uploadMedia(file, metadata)`, `getMedia(id)`, `deleteMedia(id)`
  - `getSignedUrl(id)`, `updateStorageTier(id, tier)`, `getMediaAnalytics()`
- [ ] 4.17.3 Create `src/features/media/hooks/useMedia.ts`
- [ ] 4.17.4 Create `src/features/media/components/MediaUploader.tsx`
- [ ] 4.17.5 Create `src/features/media/components/MediaGallery.tsx`
- [ ] 4.17.6 Create `src/features/media/components/StorageTierManager.tsx`
- [ ] 4.17.7 Create `src/features/media/pages/MediaPage.tsx`

**Backend APIs:**
- `/api/v1/media/*` (upload, download, lifecycle, analytics)

#### 4.18 Academic Rules Module (NEW)

**Priority:** P2 (Medium) - Policy enforcement

**Tasks to Add:**
- [ ] 4.18.1 Create `src/features/rules/types/rule.types.ts`
- [ ] 4.18.2 Create `src/features/rules/services/ruleService.ts`
  - `getRules()`, `createRule(data)`, `updateRule(id, data)`
  - `testRule(id, testData)`, `requestOverride(ruleId, reason)`
  - `approveOverride(overrideId)`, `getOverrideHistory()`
- [ ] 4.18.3 Create `src/features/rules/hooks/useRules.ts`
- [ ] 4.18.4 Create `src/features/rules/components/RuleBuilder.tsx`
- [ ] 4.18.5 Create `src/features/rules/components/RuleTester.tsx`
- [ ] 4.18.6 Create `src/features/rules/components/OverrideManager.tsx`
- [ ] 4.18.7 Create `src/features/rules/pages/RulesPage.tsx`

**Backend APIs:**
- `/api/v1/academic-rules/*` (CRUD, testing, overrides)

### Phase 5 Extensions: Advanced & Compliance

#### 5.11 SuperAdmin Portal Module (NEW)

**Priority:** P0 (Critical) - Platform management

**Tasks to Add:**
- [ ] 5.11.1 Create `src/features/superadmin/types/superadmin.types.ts`
- [ ] 5.11.2 Create `src/features/superadmin/services/superadminService.ts`
  - `getTenants()`, `createTenant(data)`, `updateTenant(id, data)`
  - `provisionTenant(id)`, `requestImpersonation(userId, reason)`
  - `approveImpersonation(requestId)`, `startImpersonation(userId)`
  - `endImpersonation()`, `getImpersonationHistory()`
- [ ] 5.11.3 Create `src/features/superadmin/hooks/useSuperAdmin.ts`
- [ ] 5.11.4 Create `src/features/superadmin/components/TenantManager.tsx`
- [ ] 5.11.5 Create `src/features/superadmin/components/TenantProvisioning.tsx`
- [ ] 5.11.6 Create `src/features/superadmin/components/ImpersonationPanel.tsx`
- [ ] 5.11.7 Create `src/features/superadmin/components/DomainManager.tsx`
- [ ] 5.11.8 Create `src/features/superadmin/components/PlatformAnalytics.tsx`
- [ ] 5.11.9 Create `src/features/superadmin/pages/SuperAdminDashboard.tsx`

**Backend APIs:**
- `/api/v1/tenants/*` (CRUD, provisioning)
- `/api/v1/impersonation/*` (request, approve, start, end)
- `/api/v1/domains/*` (custom domains, verification)

#### 5.12 Compliance Tools Module (NEW)

**Priority:** P0 (Critical) - Legal requirement

**Tasks to Add:**
- [ ] 5.12.1 Create `src/features/compliance/types/compliance.types.ts`
- [ ] 5.12.2 Create `src/features/compliance/services/complianceService.ts`
  - `getConsents(userId)`, `grantConsent(userId, purpose)`, `withdrawConsent(id)`
  - `createDSAR(userId, type)`, `getDSARStatus(id)`, `exportUserData(userId)`
  - `createLegalHold(userId, reason)`, `releaseLegalHold(id)`
  - `getMinorsProtection()`, `verifyParentalConsent(userId)`
  - `getRetentionPolicies()`, `applyRetentionPolicy(policyId, data)`
- [ ] 5.12.3 Create `src/features/compliance/hooks/useCompliance.ts`
- [ ] 5.12.4 Create `src/features/compliance/components/ConsentManager.tsx`
- [ ] 5.12.5 Create `src/features/compliance/components/DSARPanel.tsx`
- [ ] 5.12.6 Create `src/features/compliance/components/LegalHoldManager.tsx`
- [ ] 5.12.7 Create `src/features/compliance/components/MinorsProtection.tsx`
- [ ] 5.12.8 Create `src/features/compliance/components/RetentionPolicyManager.tsx`
- [ ] 5.12.9 Create `src/features/compliance/components/DataMinimization.tsx`
- [ ] 5.12.10 Create `src/features/compliance/pages/CompliancePage.tsx`

**Backend APIs:**
- `/api/v1/consents/*` (CRUD, withdrawal)
- `/api/v1/dsar/*` (requests, exports)
- `/api/v1/legal-holds/*` (CRUD)
- `/api/v1/minors-protection/*` (verification, consent)
- `/api/v1/retention/*` (policies, lifecycle)
- `/api/v1/data-minimization/*` (rules, enforcement)

#### 5.13 Custom Schemas Module (NEW)

**Priority:** P1 (High) - Flexibility requirement

**Tasks to Add:**
- [ ] 5.13.1 Create `src/features/schemas/types/schema.types.ts`
- [ ] 5.13.2 Create `src/features/schemas/services/schemaService.ts`
  - `getSchemas(resourceType)`, `createSchema(data)`, `updateSchema(id, data)`
  - `getSchemaVersions(id)`, `migrateData(fromVersion, toVersion)`
  - `validateData(schemaId, data)`, `getSchemaSnapshot(id)`
- [ ] 5.13.3 Create `src/features/schemas/hooks/useSchemas.ts`
- [ ] 5.13.4 Create `src/features/schemas/components/SchemaBuilder.tsx`
- [ ] 5.13.5 Create `src/features/schemas/components/FieldEditor.tsx`
- [ ] 5.13.6 Create `src/features/schemas/components/SchemaVersioning.tsx`
- [ ] 5.13.7 Create `src/features/schemas/components/DataMigration.tsx`
- [ ] 5.13.8 Create `src/features/schemas/pages/SchemasPage.tsx`

**Backend APIs:**
- `/api/v1/schemas/*` (CRUD, versioning, migration)


#### 5.14 OneRoster Integration Module (NEW)

**Priority:** P2 (Medium) - Interoperability

**Tasks to Add:**
- [ ] 5.14.1 Create `src/features/oneroster/types/oneroster.types.ts`
- [ ] 5.14.2 Create `src/features/oneroster/services/onerosterService.ts`
  - `importRoster(file)`, `exportRoster(filters)`, `syncRoster()`
  - `getRosterStatus()`, `validateRoster(data)`, `mapFields(mapping)`
- [ ] 5.14.3 Create `src/features/oneroster/hooks/useOneRoster.ts`
- [ ] 5.14.4 Create `src/features/oneroster/components/RosterImporter.tsx`
- [ ] 5.14.5 Create `src/features/oneroster/components/RosterExporter.tsx`
- [ ] 5.14.6 Create `src/features/oneroster/components/FieldMapper.tsx`
- [ ] 5.14.7 Create `src/features/oneroster/pages/OneRosterPage.tsx`

**Backend APIs:**
- `/api/v1/oneroster/*` (import, export, sync, validation)

#### 5.15 Content Simplification Module (NEW)

**Priority:** P2 (Medium) - Accessibility enhancement

**Tasks to Add:**
- [ ] 5.15.1 Create `src/features/content-simplification/types/simplification.types.ts`
- [ ] 5.15.2 Create `src/features/content-simplification/services/simplificationService.ts`
  - `simplifyContent(text, targetLevel)`, `generateAltText(imageUrl)`
  - `getReadingLevel(text)`, `getSimplificationHistory()`
- [ ] 5.15.3 Create `src/features/content-simplification/hooks/useSimplification.ts`
- [ ] 5.15.4 Create `src/features/content-simplification/components/ContentSimplifier.tsx`
- [ ] 5.15.5 Create `src/features/content-simplification/components/AltTextGenerator.tsx`
- [ ] 5.15.6 Create `src/features/content-simplification/components/ReadingLevelIndicator.tsx`
- [ ] 5.15.7 Create `src/features/content-simplification/pages/SimplificationPage.tsx`

**Backend APIs:**
- `/api/v1/content-simplification/*` (simplify, alt-text, reading-level)

#### 5.16 Advanced Enrollment Module (NEW)

**Priority:** P1 (High) - Core academic process

**Tasks to Add:**
- [ ] 5.16.1 Create `src/features/enrollment/types/enrollment.types.ts`
- [ ] 5.16.2 Create `src/features/enrollment/services/enrollmentService.ts`
  - `getEnrollments(filters)`, `createEnrollment(data)`, `updateEnrollment(id, data)`
  - `getWaitlist(programId)`, `addToWaitlist(studentId, programId)`
  - `checkPrerequisites(studentId, programId)`, `approveEnrollment(id)`
- [ ] 5.16.3 Create `src/features/enrollment/hooks/useEnrollment.ts`
- [ ] 5.16.4 Create `src/features/enrollment/components/EnrollmentForm.tsx`
- [ ] 5.16.5 Create `src/features/enrollment/components/WaitlistManager.tsx`
- [ ] 5.16.6 Create `src/features/enrollment/components/PrerequisiteChecker.tsx`
- [ ] 5.16.7 Create `src/features/enrollment/components/EnrollmentApproval.tsx`
- [ ] 5.16.8 Create `src/features/enrollment/pages/EnrollmentPage.tsx`

**Backend APIs:**
- `/api/v1/enrollments/*` (CRUD, waitlist, prerequisites, approval)

#### 5.17 System Administration Module (NEW)

**Priority:** P1 (High) - Operational requirement

**Tasks to Add:**
- [ ] 5.17.1 Create `src/features/system/types/system.types.ts`
- [ ] 5.17.2 Create `src/features/system/services/systemService.ts`
  - `getFeatureFlags()`, `updateFeatureFlag(id, enabled)`
  - `getWebhooks()`, `createWebhook(data)`, `testWebhook(id)`
  - `getIPWhitelist()`, `addIPToWhitelist(ip)`, `removeIPFromWhitelist(ip)`
  - `getBackupStatus()`, `triggerBackup()`, `restoreBackup(backupId)`
  - `getSystemHealth()`, `getPerformanceMetrics()`
- [ ] 5.17.3 Create `src/features/system/hooks/useSystem.ts`
- [ ] 5.17.4 Create `src/features/system/components/FeatureFlagManager.tsx`
- [ ] 5.17.5 Create `src/features/system/components/WebhookManager.tsx`
- [ ] 5.17.6 Create `src/features/system/components/IPControlPanel.tsx`
- [ ] 5.17.7 Create `src/features/system/components/BackupManager.tsx`
- [ ] 5.17.8 Create `src/features/system/components/HealthMonitor.tsx`
- [ ] 5.17.9 Create `src/features/system/pages/SystemAdminPage.tsx`

**Backend APIs:**
- `/api/v1/feature-flags/*` (CRUD)
- `/api/v1/webhooks/*` (CRUD, testing, retry)
- `/api/v1/ip-control/*` (whitelist management)
- `/api/v1/backup/*` (status, trigger, restore)
- `/api/v1/monitoring/*` (health, metrics)

## Requirements Document Updates

The following new requirements need to be added to `requirements.md`:

### New Requirements to Add

**Requirement 21: Payment Management System**
- Invoice generation and management
- Payment processing with multiple gateways
- Refund workflows
- Bank reconciliation

**Requirement 22: Examination System**
- Question bank management
- Exam session management
- Proctoring and suspicious activity detection
- Auto-save and submission

**Requirement 23: Multi-Channel Communication**
- Notification templates
- Multi-channel delivery (email, SMS, push, in-app)
- Notification history and analytics
- Fallback chains

**Requirement 24: LTI 1.3 Integration**
- Platform registration
- LTI launches and deep linking
- Roster synchronization
- Grade passback

**Requirement 25: Workflow Automation**
- Workflow builder with triggers and actions
- Workflow testing in sandbox
- Execution history and monitoring

**Requirement 26: Blockchain Credentials**
- Credential issuance
- Blockchain anchoring
- QR code generation
- Verification system

**Requirement 27: Media Lifecycle Management**
- Media upload and storage
- Storage tier management
- Signed URL generation
- Media analytics

**Requirement 28: Academic Rules Engine**
- Rule creation and testing
- Override requests and approvals
- Rule execution history

**Requirement 29: SuperAdmin Portal**
- Multi-tenant management
- Tenant provisioning
- Impersonation with two-person approval
- Custom domain management

**Requirement 30: Compliance Management**
- Consent management (GDPR, COPPA)
- DSAR handling
- Legal holds
- Minors protection
- Retention policies
- Data minimization

**Requirement 31: Custom Schema System**
- Dynamic schema builder
- Schema versioning
- Data migration
- Field validation

**Requirement 32: OneRoster Integration**
- Roster import/export
- Field mapping
- Sync status monitoring

**Requirement 33: Content Simplification**
- AI-powered text simplification
- Alt text generation
- Reading level analysis

**Requirement 34: Advanced Enrollment**
- Enrollment workflows
- Waitlist management
- Prerequisite checking
- Approval workflows

**Requirement 35: System Administration**
- Feature flag management
- Webhook configuration
- IP whitelisting
- Backup and restore
- Health monitoring


## Design Document Updates

The following sections need to be added to `design.md`:

### New Architecture Components

**1. SuperAdmin Layer**
- Multi-tenant context switching
- Impersonation session management
- Platform-wide analytics aggregation

**2. Payment Processing Layer**
- Payment gateway abstraction
- Invoice generation engine
- Refund workflow state machine
- Bank reconciliation matcher

**3. Exam Engine**
- Question bank repository
- Exam session state management
- Proctoring event stream
- Auto-save mechanism

**4. Communication Hub**
- Multi-channel dispatcher
- Template rendering engine
- Notification queue manager
- Fallback chain executor

**5. Compliance Framework**
- Consent registry
- DSAR processor
- Legal hold enforcer
- Retention policy engine
- Data minimization scanner

**6. Integration Layer**
- LTI 1.3 protocol handler
- OneRoster parser/generator
- Webhook dispatcher
- External system connectors

**7. Workflow Engine**
- Trigger listener
- Action executor
- Sandbox environment
- Execution history logger

**8. Credential System**
- Blockchain anchor service
- QR code generator
- Verification validator
- Revocation registry

**9. Media Pipeline**
- Storage tier manager
- Lifecycle policy executor
- Signed URL generator
- Media analytics collector

**10. Schema Engine**
- Dynamic form renderer
- Schema version manager
- Data migration executor
- Validation engine

### New State Management Patterns

**Multi-Tenant Context:**
```typescript
interface TenantContext {
  currentTenant: Tenant | null;
  impersonationActive: boolean;
  impersonatedUser: User | null;
  switchTenant: (tenantId: string) => Promise<void>;
  startImpersonation: (userId: string) => Promise<void>;
  endImpersonation: () => Promise<void>;
}
```

**Payment State:**
```typescript
interface PaymentState {
  invoices: Invoice[];
  payments: Payment[];
  refunds: Refund[];
  reconciliationStatus: ReconciliationStatus;
}
```

**Exam Session State:**
```typescript
interface ExamSessionState {
  currentSession: ExamSession | null;
  answers: Map<string, Answer>;
  suspiciousActivities: SuspiciousActivity[];
  autoSaveStatus: 'idle' | 'saving' | 'saved' | 'error';
}
```

**Compliance State:**
```typescript
interface ComplianceState {
  consents: Consent[];
  dsarRequests: DSARRequest[];
  legalHolds: LegalHold[];
  retentionPolicies: RetentionPolicy[];
}
```

### New UI Patterns

**1. Impersonation Banner**
- Persistent banner at top of screen during impersonation
- Shows impersonated user info
- "End Impersonation" button
- Session timer countdown

**2. Payment Flow**
- Multi-step invoice creation
- Payment gateway selection
- Payment status tracking
- Receipt generation

**3. Exam Interface**
- Question navigation sidebar
- Auto-save indicator
- Time remaining countdown
- Suspicious activity warnings

**4. Workflow Builder**
- Visual flow diagram
- Drag-and-drop trigger/action blocks
- Connection lines between blocks
- Test mode toggle

**5. Compliance Dashboard**
- Consent status matrix
- DSAR request queue
- Legal hold indicators
- Retention policy timeline

**6. Schema Builder**
- Field type selector
- Validation rule builder
- Preview pane
- Version comparison view

## Implementation Priority

### Phase 4A: Revenue & Core Academic (Weeks 1-8)

**Priority Order:**
1. Payment System (4.11) - Revenue critical
2. Exam System (4.12) - Core academic
3. Advanced Enrollment (5.16) - Academic workflow
4. Academic Rules (4.18) - Policy enforcement

**Rationale:** These features directly impact revenue generation and core academic operations.

### Phase 4B: Communication & Integration (Weeks 9-16)

**Priority Order:**
1. Communication System (4.13) - Stakeholder engagement
2. LTI Integration (4.14) - LMS connectivity
3. Workflow Engine (4.15) - Automation
4. OneRoster (5.14) - Interoperability

**Rationale:** These features improve operational efficiency and external system integration.

### Phase 5A: Compliance & Governance (Weeks 17-24)

**Priority Order:**
1. SuperAdmin Portal (5.11) - Platform management
2. Compliance Tools (5.12) - Legal requirement
3. Custom Schemas (5.13) - Flexibility
4. System Administration (5.17) - Operations

**Rationale:** These features ensure legal compliance and platform scalability.

### Phase 5B: Advanced Features (Weeks 25-32)

**Priority Order:**
1. Credential System (4.16) - Differentiator
2. Media Management (4.17) - Infrastructure
3. Content Simplification (5.15) - Accessibility
4. (Existing Phase 5 polish tasks)

**Rationale:** These features provide competitive advantages and enhanced user experience.

## Testing Strategy for New Features

### Property-Based Tests to Add

**Payment System:**
- **Property 28:** For any invoice amount, total = sum(line items) + tax - discounts
- **Property 29:** For any refund, amount <= original payment amount
- **Property 30:** For any bank reconciliation, matched transactions balance

**Exam System:**
- **Property 31:** For any exam session, answers persist across page refreshes
- **Property 32:** For any suspicious activity, timestamp is within session duration
- **Property 33:** For any auto-save, data matches last user input

**Compliance:**
- **Property 34:** For any consent withdrawal, related data processing stops
- **Property 35:** For any DSAR request, all user data is included in export
- **Property 36:** For any legal hold, data cannot be deleted

**Workflow Engine:**
- **Property 37:** For any workflow trigger, actions execute in defined order
- **Property 38:** For any workflow test, no side effects occur in production

**Schema System:**
- **Property 39:** For any schema migration, data integrity is preserved
- **Property 40:** For any schema validation, invalid data is rejected

### Integration Tests to Add

1. **Payment Flow:** Create invoice → Process payment → Generate receipt
2. **Exam Flow:** Start session → Answer questions → Submit → View results
3. **Compliance Flow:** Grant consent → Process data → Withdraw consent → Verify deletion
4. **Workflow Flow:** Create workflow → Test in sandbox → Activate → Verify execution
5. **Impersonation Flow:** Request → Approve → Start → Perform actions → End → Audit

## Migration Path

### Step 1: Update Spec Files (Week 1)

1. Update `requirements.md` with Requirements 21-35
2. Update `design.md` with new architecture components
3. Update `tasks.md` with Phase 4A-5B tasks

### Step 2: Foundation Work (Weeks 2-3)

1. Create shared types for new domains
2. Set up API service templates
3. Create React Query hook templates
4. Set up routing structure

### Step 3: Incremental Implementation (Weeks 4-32)

Follow the priority order outlined above, completing one module at a time.

### Step 4: Integration Testing (Weeks 33-36)

1. End-to-end testing of critical flows
2. Performance testing with realistic data volumes
3. Security testing of new features
4. Accessibility audit of new components

### Step 5: Documentation (Weeks 37-40)

1. User guides for new features
2. API integration documentation
3. Admin configuration guides
4. Training materials

## Success Metrics

### Coverage Metrics

- **Backend API Coverage:** Increase from 25% to 95%
- **Feature Parity:** 15/15 major domains implemented
- **Test Coverage:** Maintain >80% code coverage
- **Accessibility:** 100% WCAG 2.1 Level AA compliance

### Performance Metrics

- **Bundle Size:** Keep total JS < 800KB gzipped (up from 500KB)
- **Initial Load:** FCP < 1.5s, TTI < 3.5s (slight increase acceptable)
- **API Response:** p95 < 2s on 3G networks

### Quality Metrics

- **Bug Rate:** < 1 critical bug per 1000 lines of code
- **Property Tests:** 40+ properties validated
- **Integration Tests:** 20+ critical flows covered

## Risk Mitigation

### Technical Risks

**Risk:** Increased bundle size impacts performance
**Mitigation:** Aggressive code splitting, lazy loading, tree shaking

**Risk:** Complex state management across new features
**Mitigation:** Modular state design, clear boundaries, comprehensive testing

**Risk:** Integration complexity with external systems
**Mitigation:** Abstraction layers, mock services for testing, fallback mechanisms

### Schedule Risks

**Risk:** 40-week timeline is aggressive
**Mitigation:** Prioritize P0/P1 features first, defer P2/P3 if needed

**Risk:** Dependencies between features cause delays
**Mitigation:** Parallel development where possible, clear interface contracts

### Quality Risks

**Risk:** Reduced test coverage due to volume
**Mitigation:** Automated testing requirements, property-based testing, CI/CD gates

## Next Steps

1. **Review this plan** with stakeholders
2. **Update spec files** (requirements.md, design.md, tasks.md)
3. **Set up project tracking** (Jira, Linear, or similar)
4. **Begin Phase 4A** with Payment System module
5. **Establish weekly checkpoints** to track progress

## Questions for User

1. Do you want to proceed with updating the spec files now?
2. Should we prioritize any specific feature domain differently?
3. Do you want to see detailed acceptance criteria for any new requirement?
4. Should we create a separate spec for SuperAdmin features or integrate into existing spec?

