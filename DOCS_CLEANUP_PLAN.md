# Documentation Cleanup Plan

**Date:** February 12, 2026  
**Purpose:** Remove outdated/duplicate docs, keep essential documentation

---

## Summary

- **Total docs/*.md files:** 100
- **Proposed to KEEP:** 35 essential files
- **Proposed to DELETE:** 65 outdated/duplicate files
- **Empty files found:** 5 (will delete)

---

## KEEP - Essential Core Documentation (12 files)

### Main Documentation
1. ✅ **README.md** - Project overview
2. ✅ **CHANGELOG.md** - Version history
3. ✅ **docs/API_REFERENCE.md** - Complete API (36KB, updated Feb 12)
4. ✅ **docs/FRONTEND_API_QUICK_REFERENCE.md** - Quick API reference
5. ✅ **docs/PROJECT_COMPLETION_STATUS.md** - Current status
6. ✅ **docs/DEVELOPER_GUIDE.md** - Developer onboarding
7. ✅ **docs/ADMIN_GUIDE.md** - Admin operations
8. ✅ **docs/SECURITY.md** - Security guidelines
9. ✅ **docs/SETUP_GUIDE.md** - Setup instructions
10. ✅ **DATABASE_SETUP_GUIDE.md** - Database setup
11. ✅ **FRONTEND_SETUP_GUIDE.md** - Frontend setup
12. ✅ **FRONTEND_NEXT_STEPS.md** - Frontend roadmap

---

## KEEP - Feature Documentation (23 files)

### Authentication & Authorization
1. ✅ **docs/AUTH_SERVICE.md** - Authentication service
2. ✅ **docs/RBAC_SYSTEM.md** - Role-based access control
3. ✅ **docs/MFA_SYSTEM.md** - Multi-factor authentication
4. ✅ **docs/SESSION_MANAGEMENT.md** - Session management

### Core Features
5. ✅ **docs/SCHEMA_SYSTEM.md** - Schema engine (updated Feb 12)
6. ✅ **docs/ACADEMIC_RULE_ENGINE.md** - Academic rules
7. ✅ **docs/SCHEDULING_SYSTEM.md** - Scheduling
8. ✅ **docs/HISTORIC_RENDERING.md** - Historic rendering

### AI & Intelligence
9. ✅ **docs/AI_KILL_SWITCH.md** - AI governance
10. ✅ **docs/AI_SERVICE_SETUP.md** - AI service setup
11. ✅ **docs/DUPLICATE_DETECTION_API.md** - Duplicate detection
12. ✅ **docs/MERGE_API.md** - Merge operations

### Payment & Financial
13. ✅ **docs/PAYMENT_GATEWAY.md** - Payment integration
14. ✅ **docs/INVOICE_GENERATION.md** - Invoice system
15. ✅ **docs/REFUND_WORKFLOW.md** - Refund processing
16. ✅ **docs/BANK_RECONCILIATION.md** - Bank reconciliation

### Compliance & Audit
17. ✅ **docs/AUDIT_LOG_API.md** - Audit logging
18. ✅ **docs/AUDIT_DASHBOARD.md** - Audit dashboard
19. ✅ **docs/ACCESSIBILITY_COMPLIANCE.md** - WCAG compliance

### Infrastructure
20. ✅ **docs/CACHE_LAYER.md** - Caching strategy
21. ✅ **docs/CDN_INTEGRATION.md** - CDN setup
22. ✅ **docs/PERFORMANCE_OPTIMIZATION.md** - Performance
23. ✅ **docs/DISASTER_RECOVERY_PLAN.md** - DR plan

---

## DELETE - Outdated/Duplicate Files (65 files)

### Duplicates (3 files)
1. ❌ **docs/API_REFERENCE_OLD.md** - Old version (replaced)
2. ❌ **docs/API_REFERENCE_UPDATED.md** - Empty file (0 bytes)
3. ❌ **DOCUMENTATION_UPDATED.md** - Temporary summary

### Outdated Status Reports (20 files)
4. ❌ **docs/ALL_TESTS_PASSING_REPORT.md** - Old report (Feb 5)
5. ❌ **docs/BACKEND_REMAINING_TASKS.md** - Outdated (47% complete)
6. ❌ **docs/BACKEND_STRUCTURE_VERIFICATION.md** - Old verification
7. ❌ **docs/BACKEND_VERIFICATION_REPORT.md** - Old report
8. ❌ **docs/CI_CD_ESLINT_FIXES.md** - Temporary fix report
9. ❌ **docs/CI_CD_FIXES.md** - Temporary fix report
10. ❌ **docs/DESIGN_IMPLEMENTATION_VERIFICATION.md** - Old verification
11. ❌ **docs/FINAL_BACKEND_AUDIT_REPORT.md** - Superseded by PROJECT_COMPLETION_STATUS
12. ❌ **docs/FILE_ORGANIZATION.md** - Old organization doc
13. ❌ **docs/FILE_STRUCTURE_ANALYSIS.md** - Old analysis
14. ❌ **docs/FRONTEND_BACKEND_STRUCTURE.md** - Old structure doc
15. ❌ **docs/LOGIN_BACKEND_INTEGRATION_STATUS.md** - Old status (26KB)
16. ❌ **docs/LOGIN_BACKEND_WIRING_COMPLETE.md** - Old completion report
17. ❌ **docs/LOGIN_UI_DESIGN_UPDATE.md** - Old design doc
18. ❌ **docs/LOGIN_UI_IMPLEMENTATION_SUMMARY.md** - Old summary (13KB)
19. ❌ **docs/MONITORING_SETUP_SUMMARY.md** - Old setup summary
20. ❌ **docs/PENTEST_IMPLEMENTATION_SUMMARY.md** - Empty file (0 bytes)
21. ❌ **docs/PROJECT_COMPLETION_SUMMARY.md** - Duplicate of PROJECT_COMPLETION_STATUS
22. ❌ **docs/PROJECT_STATUS.md** - Old status
23. ❌ **docs/SECURITY_FIXES_REPORT.md** - Old fixes report
24. ❌ **docs/STRUCTURE_UPDATE_SUMMARY.md** - Old structure update
25. ❌ **docs/TEST_STATUS_REPORT.md** - Old test status
26. ❌ **docs/DOMAIN_ROUTING_PENTEST_REPORT.md** - Old pentest report
27. ❌ **docs/DOMAIN_ROUTING_PENTEST_SUMMARY.md** - Old pentest summary

### Duplicate Quick Start Guides (Keep only essential ones) (12 files)
28. ❌ **docs/ACCESSIBILITY_QUICK_START.md** - Info in main doc
29. ❌ **docs/AUDIT_DASHBOARD_QUICK_START.md** - Info in main doc
30. ❌ **docs/AUDIT_LOG_QUICK_START.md** - Info in main doc
31. ❌ **docs/BACKUP_QUICK_START.md** - Info in DISASTER_RECOVERY_PLAN
32. ❌ **docs/BANK_RECONCILIATION_QUICK_START.md** - Info in main doc
33. ❌ **docs/CACHING_QUICK_START.md** - Info in CACHE_LAYER
34. ❌ **docs/CI_CD_QUICK_START.md** - Info in SETUP_GUIDE
35. ❌ **docs/ENCRYPTION_QUICK_START.md** - Info in SECURITY
36. ❌ **docs/INVOICE_QUICK_START.md** - Info in INVOICE_GENERATION
37. ❌ **docs/MFA_QUICK_START.md** - Info in MFA_SYSTEM
38. ❌ **docs/PAYMENT_QUICK_START.md** - Info in PAYMENT_GATEWAY
39. ❌ **docs/RATE_LIMITING_QUICK_START.md** - Info in SECURITY
40. ❌ **docs/SCHEDULING_QUICK_START.md** - Info in SCHEDULING_SYSTEM
41. ❌ **docs/SCHEMA_QUICK_START.md** - Info in SCHEMA_SYSTEM
42. ❌ **docs/SECURITY_MONITORING_QUICK_START.md** - Info in SECURITY
43. ❌ **docs/SECURITY_QUICK_START.md** - Info in SECURITY

### Temporary/Implementation Files (10 files)
44. ❌ **docs/BRANCH_PROTECTION_JSON_GUIDE.md** - Empty file (0 bytes)
45. ❌ **docs/BRANCH_PROTECTION_SETUP.md** - Temporary setup doc
46. ❌ **docs/BRANCH_STRATEGY.md** - Temporary strategy doc
47. ❌ **docs/QUICK_START_BRANCHES.md** - Temporary branch doc
48. ❌ **docs/REFUND_TESTING.md** - Testing notes (keep in tests)
49. ❌ **docs/RESET_POSTGRES_PASSWORD.md** - Simple script (keep in scripts/)
50. ❌ **docs/ROUTING_SETUP.md** - Old routing doc
51. ❌ **docs/TASK_COMPLETION_CHECKLIST.md** - Old checklist
52. ❌ **docs/TEST_DATABASE_SETUP.md** - Info in DATABASE_SETUP_GUIDE
53. ❌ **docs/DOCUMENTATION_UPDATE_SUMMARY.md** - Temporary summary

### Root Level Cleanup (5 files)
54. ❌ **AI_KILL_SWITCH_README.md** - Duplicate of docs/AI_KILL_SWITCH.md
55. ❌ **DATABASE_VERIFICATION_REPORT.md** - Old report
56. ❌ **SCHEMA_CONSISTENCY_REPORT.md** - Old report
57. ❌ **SCHEMA_FIX_COMPLETE_SUMMARY.md** - Old summary
58. ❌ **PR_REVIEW_FIXES_SUMMARY.md** - Old PR fixes

### Other Outdated Docs (7 files)
59. ❌ **docs/DOMAIN_MAPPING.md** - Old domain doc
60. ❌ **docs/DOMAIN_VERIFICATION_WORKFLOW.md** - Old workflow
61. ❌ **docs/DUPLICATE_REVIEW_QUEUE.md** - Old queue doc
62. ❌ **docs/ENROLLMENT_WORKFLOW.md** - Old workflow
63. ❌ **docs/FIELD_PERMISSIONS.md** - Old permissions doc
64. ❌ **docs/OFFLINE_ATTENDANCE_MOBILE.md** - Old mobile doc
65. ❌ **docs/TENANT_PROVISIONING_API.md** - Info in API_REFERENCE

---

## Action Plan

### Step 1: Delete Empty Files (5 files)
```bash
rm docs/API_REFERENCE_UPDATED.md
rm docs/BRANCH_PROTECTION_JSON_GUIDE.md
rm docs/PENTEST_IMPLEMENTATION_SUMMARY.md
```

### Step 2: Delete Duplicate/Outdated Files (60 files)
Move to archive or delete permanently

### Step 3: Organize Remaining Documentation
- Keep 35 essential files in docs/
- Update docs/README.md with file index
- Ensure all kept files are current

---

## Final Structure

```
docs/
├── README.md (index of all docs)
├── API_REFERENCE.md
├── FRONTEND_API_QUICK_REFERENCE.md
├── PROJECT_COMPLETION_STATUS.md
├── DEVELOPER_GUIDE.md
├── ADMIN_GUIDE.md
├── SECURITY.md
├── SETUP_GUIDE.md
├── SCHEMA_SYSTEM.md
├── AUTH_SERVICE.md
├── RBAC_SYSTEM.md
├── MFA_SYSTEM.md
├── SESSION_MANAGEMENT.md
├── ACADEMIC_RULE_ENGINE.md
├── SCHEDULING_SYSTEM.md
├── HISTORIC_RENDERING.md
├── AI_KILL_SWITCH.md
├── AI_SERVICE_SETUP.md
├── DUPLICATE_DETECTION_API.md
├── MERGE_API.md
├── PAYMENT_GATEWAY.md
├── INVOICE_GENERATION.md
├── REFUND_WORKFLOW.md
├── BANK_RECONCILIATION.md
├── AUDIT_LOG_API.md
├── AUDIT_DASHBOARD.md
├── ACCESSIBILITY_COMPLIANCE.md
├── CACHE_LAYER.md
├── CDN_INTEGRATION.md
├── PERFORMANCE_OPTIMIZATION.md
├── DISASTER_RECOVERY_PLAN.md
├── INCIDENT_RESPONSE_PLAYBOOK.md
├── KNOWLEDGE_BASE.md
├── SECURITY_PROTECTION.md
├── SECURITY_TRAINING_PROGRAM.md
├── SOC2_AUDIT_PREPARATION.md
├── TRAINING_MATERIALS.md
├── VIDEO_TUTORIAL_SCRIPTS.md
└── WEBHOOK_RETRY_SYSTEM.md
```

---

## Verification

After cleanup:
- ✅ All essential documentation preserved
- ✅ No duplicate files
- ✅ No outdated status reports
- ✅ Clear, organized structure
- ✅ Easy to find information

---

**Status:** Ready for Review  
**Action Required:** Approve cleanup plan before execution
