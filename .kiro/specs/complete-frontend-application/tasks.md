# Implementation Plan: Complete EduOS Frontend Application

## Overview

This implementation plan breaks down the complete EduOS frontend application into 5 distinct phases, with granular file-level tasks. The plan builds incrementally, ensuring each phase is complete and tested before moving to the next.

**Technology Stack:**
- React 18 + TypeScript 5
- Vite 5 for build tooling
- Tailwind CSS 3 for styling
- React Router v6 for routing
- Zustand for UI state
- React Query (TanStack Query) v5 for server state
- React Hook Form + Zod for forms
- IndexedDB (Dexie) for offline storage
- Vitest + React Testing Library for testing
- fast-check for property-based testing

**Existing Implementation:**
- Authentication feature is complete (Login, MFA, SSO, Forgot Password)
- Basic shared components exist (ErrorDisplay, LoadingIndicator, Toast, Footer)
- API client configuration is in place

---

## Phase 1: Foundation (Core Infrastructure)

### 1.1 Project Configuration and Setup

- [x] 1.1.1 Update `package.json` with all required dependencies
  - Add @tanstack/react-query, zustand, dexie, react-hook-form, zod, @hookform/resolvers/zod
  - Add i18next, react-i18next for internationalization
  - Add fast-check for property-based testing
  - Add jest-axe for accessibility testing
  - _Requirements: 20.1, 20.2, 20.3_

- [x] 1.1.2 Create `vite.config.ts` with optimized build configuration
  - Configure manual chunk splitting for vendor and feature bundles
  - Set up bundle size limits and warnings
  - Configure path aliases (@/ for src/)
  - _Requirements: 18.5_

- [x] 1.1.3 Create `tailwind.config.js` with design system tokens
  - Define color palette (primary-600, gray-50, success, error, warning)
  - Configure spacing scale, typography, breakpoints
  - Set up custom utilities for accessibility
  - _Requirements: 18.1_

- [x] 1.1.4 Create `tsconfig.json` with strict TypeScript configuration
  - Enable strict mode, noImplicitAny, strictNullChecks
  - Configure path mappings
  - _Requirements: 2.3_


### 1.2 Internationalization Setup (CRITICAL)

- [x] 1.2.1 Create `src/config/i18n.ts` with i18next configuration
  - Configure support for 10 Indian languages (Hindi, Bengali, Telugu, Marathi, Tamil, Gujarati, Urdu, Kannada, Malayalam, Punjabi)
  - Set up language detection and fallback
  - Configure RTL support for Urdu
  - _Requirements: 20.1_

- [x] 1.2.2 Create `src/locales/` directory structure
  - Create `en/common.json`, `hi/common.json`, `bn/common.json`, etc. for each language
  - Set up translation file structure (common, auth, students, attendance, grades)
  - _Requirements: 20.1_

- [x] 1.2.3 Create `src/shared/utils/formatters.ts` with Indian localization
  - Implement `formatCurrency()` for INR with Lakh/Crore notation (₹1,00,000 = 1 Lakh)
  - Implement `formatDate()` for DD/MM/YYYY format
  - Implement `formatNumber()` for Indian numbering system
  - _Requirements: 20.2, 20.3_

- [ ] 1.2.4 Write property tests for `formatters.ts`
  - **Property 23: Currency formatting** - For any numeric amount, format as INR with Indian numbering
  - **Property 24: Date formatting** - For any date, format as DD/MM/YYYY
  - **Validates: Requirements 20.2, 20.3**

- [ ] 1.2.5 Create `src/shared/components/atoms/LanguageSwitcher.tsx`
  - Dropdown component for language selection
  - Persist language preference to localStorage
  - Update i18next on selection
  - _Requirements: 20.1_

### 1.3 Global State Management Setup

- [x] 1.3.1 Create `src/stores/uiStore.ts` with Zustand
  - Implement sidebar open/closed state
  - Implement theme preference (light/dark)
  - Implement user preferences (language, dateFormat, paginationSize)
  - Implement offline mode indicator and pending sync count
  - Add persistence middleware for localStorage
  - _Requirements: 1.4, 1.5, 14.1_

- [ ] 1.3.2 Write unit tests for `uiStore.ts`
  - Test sidebar toggle
  - Test theme switching
  - Test preferences update
  - Test localStorage persistence
  - _Requirements: 1.4, 1.5_

- [x] 1.3.3 Create `src/config/queryClient.ts` with React Query configuration
  - Configure staleTime (5 minutes), gcTime (10 minutes)
  - Configure retry logic with exponential backoff
  - Define query keys factory for all resources
  - _Requirements: 12.4, 14.1, 14.2_

- [ ] 1.3.4 Write property tests for query client retry logic
  - **Property 25: Retry logic** - For any failed request, retry up to 3 times with exponential backoff
  - **Validates: Requirements 12.4**


### 1.4 Shared Component Library (Atoms)

- [x] 1.4.1 Create `src/shared/components/atoms/Button.tsx`
  - Variants: primary, secondary, danger, ghost, outline
  - Sizes: sm, md, lg
  - Support disabled, loading states
  - Minimum 44x44px touch target on mobile
  - _Requirements: 11.3, 18.1_

- [ ]* 1.4.2 Write accessibility tests for Button
  - Test keyboard navigation (Enter, Space)
  - Test ARIA attributes
  - Test color contrast ratios
  - Test touch target size on mobile viewports
  - **Property 17: Keyboard navigation** - Button operable with keyboard
  - **Property 18: Touch target size** - Minimum 44x44px on mobile
  - **Property 19: Color contrast** - Meets 4.5:1 ratio
  - **Validates: Requirements 11.2, 11.3, 11.4**

- [x] 1.4.3 Create `src/shared/components/atoms/Input.tsx`
  - Types: text, email, password, number, date, tel
  - Support error state, disabled state
  - ARIA labels and descriptions
  - _Requirements: 11.1, 11.2_

- [ ]* 1.4.4 Write accessibility tests for Input
  - Test ARIA attributes
  - Test keyboard navigation
  - Test error state announcements
  - _Requirements: 11.1, 11.2_

- [x] 1.4.5 Create `src/shared/components/atoms/Select.tsx`
  - Single and multi-select support
  - Keyboard navigation (Arrow keys, Enter, Escape)
  - ARIA combobox pattern
  - _Requirements: 11.1, 11.2_

- [x] 1.4.6 Create `src/shared/components/atoms/Checkbox.tsx`
  - Support checked, indeterminate, disabled states
  - ARIA checkbox role
  - Keyboard support (Space to toggle)
  - _Requirements: 11.1, 11.2_

- [x] 1.4.7 Create `src/shared/components/atoms/Radio.tsx`
  - ARIA radio group pattern
  - Keyboard navigation (Arrow keys)
  - _Requirements: 11.1, 11.2_

- [x] 1.4.8 Create `src/shared/components/atoms/Badge.tsx`
  - Variants: success, error, warning, info, neutral
  - Sizes: sm, md, lg
  - _Requirements: 18.1_

- [x] 1.4.9 Create `src/shared/components/atoms/Spinner.tsx`
  - Sizes: sm, md, lg
  - ARIA live region for screen readers
  - _Requirements: 11.1_

- [x] 1.4.10 Create `src/shared/components/atoms/Avatar.tsx`
  - Support image URL and fallback initials
  - Sizes: xs, sm, md, lg, xl
  - _Requirements: 18.1_

- [x] 1.4.11 Create `src/shared/components/atoms/Icon.tsx`
  - Wrapper for SVG icons
  - Support size and color props
  - ARIA hidden for decorative icons
  - _Requirements: 11.1_


### 1.5 Shared Component Library (Molecules)

- [x] 1.5.1 Create `src/shared/components/molecules/FormField.tsx`
  - Combines Label + Input/Select + Error message
  - Proper ARIA associations (aria-describedby, aria-invalid)
  - Support for hint text
  - _Requirements: 11.1, 17.1, 17.2_

- [ ]* 1.5.2 Write property tests for FormField
  - **Property 6: Field-specific error messages** - For any validation error, display field-specific message
  - **Validates: Requirements 17.1, 17.2**

- [x] 1.5.3 Create `src/shared/components/molecules/SearchBar.tsx`
  - Input with search icon
  - Debounced search (300ms)
  - Clear button
  - _Requirements: 2.1_

- [x] 1.5.4 Create `src/shared/components/molecules/Pagination.tsx`
  - Page numbers, prev/next buttons
  - Keyboard navigation
  - ARIA labels for screen readers
  - _Requirements: 11.1, 11.2_

- [x] 1.5.5 Create `src/shared/components/molecules/DatePicker.tsx`
  - Native date input with fallback
  - DD/MM/YYYY format for Indian locale
  - Keyboard accessible
  - _Requirements: 20.3, 11.2_

- [x] 1.5.6 Create `src/shared/components/molecules/Breadcrumb.tsx`
  - Navigation breadcrumb trail
  - ARIA breadcrumb navigation pattern
  - _Requirements: 11.1_

### 1.6 Shared Component Library (Organisms)

- [x] 1.6.1 Create `src/shared/components/organisms/Table.tsx`
  - Sortable columns
  - Filterable columns
  - Pagination support
  - Responsive (horizontal scroll on mobile)
  - ARIA table roles
  - _Requirements: 2.1, 11.1, 18.1_

- [ ]* 1.6.2 Write accessibility tests for Table
  - Test ARIA table roles
  - Test keyboard navigation
  - Test screen reader announcements
  - _Requirements: 11.1, 11.2_

- [x] 1.6.3 Create `src/shared/components/organisms/Modal.tsx`
  - Focus trap implementation
  - Escape key to close
  - Click outside to close (optional)
  - ARIA dialog pattern
  - _Requirements: 11.1, 11.2_

- [ ]* 1.6.4 Write accessibility tests for Modal
  - Test focus trap
  - Test keyboard navigation (Escape, Tab)
  - Test ARIA attributes
  - _Requirements: 11.1, 11.2_

- [x] 1.6.5 Create `src/shared/components/organisms/Alert.tsx`
  - Variants: info, success, error, warning
  - Dismissible option
  - ARIA alert role
  - _Requirements: 11.1_

- [x] 1.6.6 Create `src/shared/components/organisms/Tabs.tsx`
  - Keyboard navigation (Arrow keys, Home, End)
  - ARIA tabs pattern
  - _Requirements: 11.1, 11.2_


### 1.7 Shared Utilities and Hooks

- [x] 1.7.1 Create `src/shared/hooks/useToast.ts`
  - Hook for showing toast notifications
  - Auto-dismiss after timeout
  - Queue multiple toasts
  - _Requirements: 17.3_

- [x] 1.7.2 Create `src/shared/context/ToastContext.tsx`
  - Context provider for toast state
  - Toast container component
  - _Requirements: 17.3_

- [x] 1.7.3 Create `src/shared/hooks/useDebounce.ts`
  - Generic debounce hook with configurable delay
  - _Requirements: 2.1_

- [x] 1.7.4 Create `src/shared/hooks/useLocalStorage.ts`
  - Type-safe localStorage hook
  - JSON serialization/deserialization
  - _Requirements: 14.1_

- [ ] 1.7.5 Create `src/shared/hooks/usePagination.ts`
  - Pagination state management
  - Page change handlers
  - _Requirements: 2.1_

- [ ] 1.7.6 Create `src/shared/hooks/useKeyboardNavigation.ts`
  - Arrow key navigation for lists
  - Home/End key support
  - _Requirements: 11.2_

- [ ] 1.7.7 Create `src/shared/hooks/useFocusTrap.ts`
  - Focus trap for modals and dialogs
  - Tab and Shift+Tab handling
  - _Requirements: 11.2_

- [ ] 1.7.8 Create `src/shared/hooks/useAnnounce.ts`
  - Screen reader announcements
  - ARIA live regions
  - _Requirements: 11.1_

- [x] 1.7.9 Create `src/shared/utils/validators.ts`
  - Custom Zod validators (Indian phone, PIN code, student ID)
  - Age range validator
  - File size and type validators
  - _Requirements: 2.3_

- [ ]* 1.7.10 Write property tests for validators
  - Test Indian phone number validation
  - Test PIN code validation
  - Test age range validation
  - _Requirements: 2.3_

- [ ] 1.7.11 Create `src/shared/utils/errorHandlers.ts`
  - `getErrorMessage()` - Extract error message from various error types
  - `getFieldErrors()` - Extract field-specific errors from API responses
  - `isNetworkError()`, `isAuthError()`, `isPermissionError()` helpers
  - _Requirements: 17.1, 17.2_

- [ ] 1.7.12 Create `src/shared/utils/dateUtils.ts`
  - Date formatting utilities
  - Date parsing utilities
  - Timezone handling
  - _Requirements: 20.3_

- [ ] 1.7.13 Create `src/shared/components/ErrorBoundary.tsx`
  - React error boundary component
  - Fallback UI with retry option
  - Error logging
  - _Requirements: 17.4_

- [ ] 1.7.14 Create `src/shared/components/SkipNavigation.tsx`
  - Skip to main content link
  - Visible on focus
  - _Requirements: 11.1_


### 1.8 Dashboard Shell and Layout

- [x] 1.8.1 Create `src/features/dashboard/components/Sidebar.tsx`
  - Navigation menu with icons
  - Collapsible on mobile (<768px)
  - Active route highlighting
  - Keyboard navigation
  - _Requirements: 1.5, 11.2, 18.2_

- [ ]* 1.8.2 Write property tests for Sidebar
  - **Property 21: Sidebar collapse behavior** - For viewport <768px, sidebar should be collapsed
  - **Validates: Requirements 1.5, 18.2**

- [x] 1.8.3 Create `src/features/dashboard/components/Header.tsx`
  - User profile dropdown
  - Language switcher
  - Offline indicator
  - Logout button
  - _Requirements: 1.3, 20.1_

- [x] 1.8.4 Create `src/features/dashboard/components/DashboardLayout.tsx`
  - Sidebar + Header + Main content area
  - Responsive layout (mobile, tablet, desktop)
  - Skip navigation link
  - _Requirements: 1.2, 11.1, 18.1_

- [ ]* 1.8.5 Write property tests for DashboardLayout
  - **Property 20: Responsive layout adaptation** - For any viewport 320px-2560px, no horizontal scrolling
  - **Validates: Requirements 18.1**

- [x] 1.8.6 Create `src/features/dashboard/components/StatsCard.tsx`
  - Display metric with icon
  - Support trend indicator (up/down)
  - Responsive sizing
  - _Requirements: 1.6_

- [x] 1.8.7 Create `src/features/dashboard/components/QuickActions.tsx`
  - Grid of quick action buttons
  - Role-based visibility
  - _Requirements: 1.7_

- [x] 1.8.8 Create `src/features/dashboard/pages/DashboardPage.tsx`
  - Role-based dashboard rendering (Admin, Teacher, Student, Guardian)
  - Stats cards for key metrics
  - Quick actions section
  - Recent activity feed
  - _Requirements: 1.1, 1.6, 1.7_
  - Quick actions section
  - Recent activity feed
  - _Requirements: 1.1, 1.6, 1.7_

- [ ]* 1.8.9 Write property tests for DashboardPage
  - **Property 1: Role-based dashboard rendering** - For any valid user role, render appropriate dashboard
  - **Validates: Requirements 1.1**

- [ ] 1.8.10 Create `src/features/dashboard/hooks/useDashboardStats.ts`
  - React Query hook for fetching dashboard statistics
  - Cache for 5 minutes
  - _Requirements: 1.6, 14.1_

### 1.9 Offline Infrastructure (IndexedDB)

- [x] 1.9.1 Create `src/offline/db.ts` with Dexie schema
  - Define `OfflineAttendance` table
  - Define `OfflineOperation` table (generic queue)
  - Define `CachedData` table
  - _Requirements: 3.1, 12.1_

- [ ]* 1.9.2 Write unit tests for IndexedDB schema
  - Test table creation
  - Test CRUD operations
  - _Requirements: 3.1_

- [x] 1.9.3 Create `src/offline/syncEngine.ts`
  - `syncAttendance()` - Sync offline attendance records
  - `queueOperation()` - Add operation to sync queue
  - `processQueue()` - Process all queued operations
  - `resolveConflicts()` - Server-wins conflict resolution
  - _Requirements: 3.2, 3.3, 12.1_

- [ ]* 1.9.4 Write property tests for syncEngine
  - **Property 8: Offline attendance storage** - For any attendance marked offline, store in IndexedDB with synced=false
  - **Property 9: Conflict resolution by timestamp** - For any conflicting records, prefer most recent timestamp
  - **Property 10: Sync queue processing** - For any unsynced records, send in chronological order
  - **Validates: Requirements 3.1, 3.2, 3.3, 12.1**

- [x] 1.9.5 Create `src/shared/hooks/useOffline.ts`
  - Detect online/offline status
  - Trigger sync on reconnection
  - Expose `isOffline`, `pendingSyncCount`, `manualSync()`
  - _Requirements: 3.4, 12.1_

- [ ]* 1.9.6 Write unit tests for useOffline hook
  - Test online/offline detection
  - Test sync trigger on reconnection
  - _Requirements: 3.4_


### 1.10 Routing Configuration

- [x] 1.10.1 Create `src/config/routes.ts`
  - Define all route paths as constants
  - Route helper functions (e.g., `studentDetail(id)`)
  - _Requirements: 13.1_

- [x] 1.10.2 Update `src/App.tsx` with complete routing structure
  - Wrap app in ErrorBoundary, QueryClientProvider, AuthProvider, ToastProvider
  - Define public routes (login, forgot-password, mfa, sso-callback)
  - Define protected routes with ProtectedRoute wrapper
  - Nest protected routes inside DashboardLayout
  - Add 404 NotFoundPage
  - _Requirements: 13.1, 13.2, 13.3_

- [ ]* 1.10.3 Write property tests for routing
  - **Property 2: Protected route redirection** - For any unauthenticated user, redirect to login with destination preserved
  - **Validates: Requirements 13.2, 13.3**

- [ ] 1.10.4 Create `src/shared/hooks/useNavigation.ts`
  - Navigation helper hook
  - Functions: `goToLogin()`, `goToDashboard()`, `goToStudents()`, etc.
  - `goBack()`, `isActive(path)`
  - _Requirements: 13.1_

- [x] 1.10.5 Create `src/pages/NotFoundPage.tsx`
  - 404 error page
  - Link back to dashboard
  - _Requirements: 13.1_

### 1.11 Checkpoint - Foundation Complete

- [ ] 1.11.1 Run all tests and ensure they pass
  - Unit tests for all shared components
  - Property tests for validators, formatters, offline logic
  - Accessibility tests for atoms and molecules
  - _Requirements: All Phase 1 requirements_

- [ ] 1.11.2 Verify internationalization setup
  - Test language switching
  - Test INR currency formatting
  - Test DD/MM/YYYY date formatting
  - _Requirements: 20.1, 20.2, 20.3_

- [ ] 1.11.3 Verify offline infrastructure
  - Test IndexedDB schema creation
  - Test sync engine basic operations
  - Test online/offline detection
  - _Requirements: 3.1, 3.2, 3.3, 3.4_

- [ ] 1.11.4 Verify dashboard shell
  - Test sidebar collapse on mobile
  - Test header components
  - Test role-based dashboard rendering
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5_

- [ ] 1.11.5 Ask user if questions arise or if ready to proceed to Phase 2

---

## Phase 2: Core Data Modules

### 2.1 Students Module - Types and Services

- [ ] 2.1.1 Create `src/features/students/types/student.types.ts`
  - Define `Student` interface
  - Define `StudentFilters` interface
  - Define `StudentFormData` interface
  - Define `TimelineEvent` interface
  - _Requirements: 2.1, 2.2_

- [ ] 2.1.2 Create `src/features/students/schemas/studentSchema.ts`
  - Zod schema for student form validation
  - Validate email, phone (Indian format), date of birth (age 3-100)
  - Validate address fields
  - _Requirements: 2.3_

- [ ]* 2.1.3 Write property tests for studentSchema
  - **Property 4: Schema validation before submission** - For any form submission, validate against Zod schema
  - **Property 7: Input sanitization** - For any user input with malicious content, sanitize before storing
  - **Validates: Requirements 2.3, 19.3**

- [ ] 2.1.4 Create `src/features/students/services/studentService.ts`
  - `getStudents(filters)` - Fetch paginated student list
  - `getStudent(id)` - Fetch single student
  - `createStudent(data)` - Create new student
  - `updateStudent(id, data)` - Update student
  - `deleteStudent(id)` - Delete student
  - `checkDuplicates(data)` - Check for duplicate students
  - `getTimeline(id)` - Fetch student timeline
  - `uploadPhoto(id, file)` - Upload student photo
  - _Requirements: 2.1, 2.2, 2.4, 2.5, 2.6, 2.7_

- [ ]* 2.1.5 Write unit tests for studentService
  - Test all CRUD operations with MSW mocks
  - Test error handling
  - _Requirements: 2.1, 2.2, 2.4, 2.5_


### 2.2 Students Module - React Query Hooks

- [ ] 2.2.1 Create `src/features/students/hooks/useStudents.ts`
  - `useStudents(filters)` - Query hook for student list
  - `useStudent(id)` - Query hook for single student
  - `useCreateStudent()` - Mutation hook for creating student
  - `useUpdateStudent()` - Mutation hook with optimistic updates
  - `useDeleteStudent()` - Mutation hook for deleting student
  - _Requirements: 2.1, 2.2, 2.4, 2.5, 12.2, 12.3_

- [ ]* 2.2.2 Write property tests for student hooks
  - **Property 11: Optimistic UI updates** - For any mutation, update UI immediately before API response
  - **Property 12: Rollback on failure** - For any failed optimistic update, rollback to previous state
  - **Property 13: Cache invalidation on mutation** - For any student mutation, invalidate related queries
  - **Validates: Requirements 2.5, 12.2, 12.3, 14.2**

- [ ] 2.2.3 Create `src/features/students/hooks/useStudentDuplicates.ts`
  - Query hook for checking duplicates
  - Debounced to avoid excessive API calls
  - _Requirements: 2.6_

- [ ] 2.2.4 Create `src/features/students/hooks/useStudentTimeline.ts`
  - Query hook for student timeline
  - _Requirements: 2.7_

### 2.3 Students Module - Components

- [ ] 2.3.1 Create `src/features/students/components/StudentCard.tsx`
  - Display student info (name, ID, email, class, status)
  - Avatar with photo or initials
  - View and Edit buttons
  - _Requirements: 2.1_

- [ ]* 2.3.2 Write unit tests for StudentCard
  - Test rendering of student information
  - Test button click handlers
  - Test status badge variants
  - _Requirements: 2.1_

- [ ] 2.3.3 Create `src/features/students/components/StudentTable.tsx`
  - Sortable table with columns: Name, ID, Email, Class, Status, Actions
  - Pagination support
  - Row selection (optional)
  - Responsive (horizontal scroll on mobile)
  - _Requirements: 2.1, 18.1_

- [ ]* 2.3.4 Write accessibility tests for StudentTable
  - Test ARIA table roles
  - Test keyboard navigation
  - _Requirements: 11.1, 11.2_

- [ ] 2.3.5 Create `src/features/students/components/StudentFilters.tsx`
  - Search by name/email/ID
  - Filter by batch
  - Filter by enrollment status
  - Filter by enrollment date range
  - _Requirements: 2.1_

- [ ] 2.3.6 Create `src/features/students/components/StudentForm.tsx`
  - Form with all student fields (personal info, contact, address)
  - React Hook Form + Zod validation
  - Real-time validation on blur
  - Field-specific error messages
  - Photo upload with preview
  - _Requirements: 2.2, 2.3, 2.4, 17.1, 17.2_

- [ ]* 2.3.7 Write property tests for StudentForm
  - **Property 5: Grade bounds validation** - For any grade entry, reject values outside bounds (Note: This is for grades, but similar validation applies to student age)
  - **Property 6: Field-specific error messages** - For any validation error, display field-specific message
  - **Validates: Requirements 2.3, 17.1, 17.2**

- [ ] 2.3.8 Create `src/features/students/components/DuplicateDetection.tsx`
  - Display potential duplicate students
  - Similarity score indicator
  - Side-by-side comparison
  - Merge or ignore actions
  - _Requirements: 2.6_

- [ ] 2.3.9 Create `src/features/students/components/StudentTimeline.tsx`
  - Vertical timeline of student events
  - Event types: enrollment, grade changes, attendance issues, etc.
  - Filterable by event type
  - _Requirements: 2.7_


### 2.4 Students Module - Pages

- [ ] 2.4.1 Create `src/features/students/pages/StudentListPage.tsx`
  - StudentFilters component
  - StudentTable or StudentCard grid (toggle view)
  - Pagination
  - "Add Student" button
  - _Requirements: 2.1_

- [ ] 2.4.2 Create `src/features/students/pages/StudentDetailPage.tsx`
  - Student profile header (photo, name, ID, status)
  - Tabs: Overview, Timeline, Grades, Attendance
  - Edit and Delete buttons
  - _Requirements: 2.1, 2.7_

- [ ] 2.4.3 Create `src/features/students/pages/StudentFormPage.tsx`
  - Create/Edit mode based on route param
  - StudentForm component
  - Duplicate detection warning (if creating)
  - Save and Cancel buttons
  - _Requirements: 2.2, 2.4, 2.6_

### 2.5 Teachers Module

- [ ] 2.5.1 Create `src/features/teachers/types/teacher.types.ts`
  - Define `Teacher` interface
  - Define `TeacherFilters` interface
  - _Requirements: 8.1_

- [ ] 2.5.2 Create `src/features/teachers/services/teacherService.ts`
  - `getTeachers(filters)` - Fetch teacher list
  - `getTeacher(id)` - Fetch single teacher
  - `createTeacher(data)` - Create teacher
  - `updateTeacher(id, data)` - Update teacher
  - `deleteTeacher(id)` - Delete teacher
  - _Requirements: 8.1_

- [ ] 2.5.3 Create `src/features/teachers/hooks/useTeachers.ts`
  - React Query hooks for teachers
  - _Requirements: 8.1_

- [ ] 2.5.4 Create `src/features/teachers/components/TeacherTable.tsx`
  - Sortable table with teacher info
  - _Requirements: 8.1_

- [ ] 2.5.5 Create `src/features/teachers/components/TeacherProfile.tsx`
  - Display teacher profile with subjects, classes, schedule
  - _Requirements: 8.1_

- [ ] 2.5.6 Create `src/features/teachers/pages/TeacherListPage.tsx`
  - Teacher list with filters
  - _Requirements: 8.1_

- [ ] 2.5.7 Create `src/features/teachers/pages/TeacherDetailPage.tsx`
  - Teacher profile and schedule
  - _Requirements: 8.1_

### 2.6 Classes Module

- [ ] 2.6.1 Create `src/features/classes/types/class.types.ts`
  - Define `Class` interface
  - Define `ClassFilters` interface
  - _Requirements: 9.1_

- [ ] 2.6.2 Create `src/features/classes/services/classService.ts`
  - `getClasses(filters)` - Fetch class list
  - `getClass(id)` - Fetch single class
  - `getClassRoster(id)` - Fetch students in class
  - _Requirements: 9.1, 9.2_

- [ ] 2.6.3 Create `src/features/classes/hooks/useClasses.ts`
  - React Query hooks for classes
  - _Requirements: 9.1_

- [ ] 2.6.4 Create `src/features/classes/components/ClassTable.tsx`
  - Table with class info (name, grade, teacher, student count)
  - _Requirements: 9.1_

- [ ] 2.6.5 Create `src/features/classes/components/ClassRoster.tsx`
  - List of students in class
  - Search and filter students
  - _Requirements: 9.2_

- [ ] 2.6.6 Create `src/features/classes/pages/ClassListPage.tsx`
  - Class list with filters
  - _Requirements: 9.1_

- [ ] 2.6.7 Create `src/features/classes/pages/ClassDetailPage.tsx`
  - Class info and roster
  - _Requirements: 9.1, 9.2_


### 2.7 Organizational Hierarchy Integration

- [ ] 2.7.1 Create `src/features/organization/types/organization.types.ts`
  - Define `Tenant`, `School`, `Department`, `Batch` interfaces
  - _Requirements: 10.1_

- [ ] 2.7.2 Create `src/features/organization/services/organizationService.ts`
  - `getTenants()`, `getSchools()`, `getDepartments()`, `getBatches()`
  - _Requirements: 10.1_

- [ ] 2.7.3 Create `src/features/organization/hooks/useOrganization.ts`
  - React Query hooks for organizational data
  - _Requirements: 10.1_

- [ ] 2.7.4 Create `src/features/organization/components/HierarchySelector.tsx`
  - Cascading dropdowns for Tenant → School → Department → Batch
  - _Requirements: 10.1_

### 2.8 Checkpoint - Core Data Modules Complete

- [ ] 2.8.1 Run all tests and ensure they pass
  - Unit tests for all student, teacher, class components
  - Property tests for student hooks (optimistic updates, cache invalidation)
  - Accessibility tests for tables and forms
  - _Requirements: All Phase 2 requirements_

- [ ] 2.8.2 Verify CRUD operations for all modules
  - Test student create, read, update, delete
  - Test teacher operations
  - Test class operations
  - _Requirements: 2.1, 2.2, 2.4, 2.5, 8.1, 9.1_

- [ ] 2.8.3 Verify duplicate detection
  - Test duplicate detection UI
  - Test similarity scoring
  - _Requirements: 2.6_

- [ ] 2.8.4 Verify organizational hierarchy
  - Test cascading selectors
  - Test data filtering by hierarchy
  - _Requirements: 10.1_

- [ ] 2.8.5 Ask user if questions arise or if ready to proceed to Phase 3

---

## Phase 3: The Offline Engine

### 3.1 Attendance Module - Types and Services

- [ ] 3.1.1 Create `src/features/attendance/types/attendance.types.ts`
  - Define `AttendanceRecord` interface
  - Define `AttendanceSession` interface
  - Define `AttendanceConflict` interface
  - Define `AttendanceFilters` interface
  - _Requirements: 3.1, 3.3_

- [ ] 3.1.2 Create `src/features/attendance/services/attendanceService.ts`
  - `getAttendanceSessions(filters)` - Fetch sessions
  - `getAttendanceRecords(sessionId)` - Fetch records for session
  - `markAttendance(sessionId, studentId, status)` - Mark attendance
  - `bulkMarkAttendance(sessionId, records)` - Bulk mark
  - `syncAttendance(records)` - Sync offline records
  - `getConflicts()` - Fetch sync conflicts
  - _Requirements: 3.1, 3.2, 3.3_

- [ ]* 3.1.3 Write unit tests for attendanceService
  - Test all API methods with MSW mocks
  - Test error handling
  - _Requirements: 3.1, 3.2_

### 3.2 Attendance Module - Offline Hooks

- [ ] 3.2.1 Create `src/features/attendance/hooks/useAttendance.ts`
  - `useAttendanceSessions(filters)` - Query hook for sessions
  - `useAttendanceRecords(sessionId)` - Query hook for records
  - `useMarkAttendance()` - Mutation hook (online)
  - _Requirements: 3.1_

- [ ] 3.2.2 Create `src/features/attendance/hooks/useOfflineAttendance.ts`
  - `useMarkAttendanceOffline()` - Store in IndexedDB when offline
  - Automatically detect online/offline status
  - Queue for sync when offline
  - _Requirements: 3.1, 12.1_

- [ ]* 3.2.3 Write property tests for offline attendance
  - **Property 8: Offline attendance storage** - For any attendance marked offline, store in IndexedDB
  - **Validates: Requirements 3.1, 12.1**

- [ ] 3.2.3 Create `src/features/attendance/hooks/useAttendanceSync.ts`
  - `useSyncAttendance()` - Trigger manual sync
  - `useConflicts()` - Query hook for conflicts
  - `useResolveConflict()` - Mutation hook for resolving conflicts
  - _Requirements: 3.2, 3.3_

- [ ]* 3.2.4 Write property tests for attendance sync
  - **Property 9: Conflict resolution by timestamp** - For any conflicts, prefer most recent
  - **Property 10: Sync queue processing** - For any unsynced records, send in chronological order
  - **Validates: Requirements 3.2, 3.3**


### 3.3 Attendance Module - Components

- [ ] 3.3.1 Create `src/features/attendance/components/AttendanceGrid.tsx`
  - Grid layout: rows = students, columns = dates
  - Click cell to toggle status (present, absent, late, excused)
  - Color-coded status indicators
  - Works offline (stores in IndexedDB)
  - _Requirements: 3.1, 12.1_

- [ ]* 3.3.2 Write unit tests for AttendanceGrid
  - Test cell click handlers
  - Test status toggling
  - Test offline storage
  - _Requirements: 3.1, 12.1_

- [ ] 3.3.3 Create `src/features/attendance/components/AttendanceCalendar.tsx`
  - Calendar view of attendance sessions
  - Click date to view/edit attendance
  - Color-coded by completion status
  - _Requirements: 3.1_

- [ ] 3.3.4 Create `src/features/attendance/components/AttendanceFilters.tsx`
  - Filter by date range
  - Filter by class/batch
  - Filter by status
  - _Requirements: 3.1_

- [ ] 3.3.5 Create `src/features/attendance/components/SyncStatusIndicator.tsx`
  - Display online/offline status
  - Display pending sync count
  - Manual sync button
  - Sync progress indicator
  - _Requirements: 3.4, 12.1_

- [ ] 3.3.6 Create `src/features/attendance/components/ConflictResolution.tsx`
  - Display conflicting attendance records
  - Side-by-side comparison (local vs server)
  - Accept local or server version
  - Batch resolve conflicts
  - _Requirements: 3.3_

### 3.4 Attendance Module - Pages

- [ ] 3.4.1 Create `src/features/attendance/pages/AttendanceGridPage.tsx`
  - AttendanceFilters component
  - AttendanceGrid component
  - SyncStatusIndicator component
  - Save button (triggers sync if online)
  - _Requirements: 3.1, 3.4, 12.1_

- [ ] 3.4.2 Create `src/features/attendance/pages/AttendanceReportsPage.tsx`
  - Attendance summary reports
  - Charts: attendance rate over time, by class, by student
  - Export to CSV/PDF
  - _Requirements: 3.5_

### 3.5 Queue Manager Enhancement

- [ ] 3.5.1 Create `src/offline/queueManager.ts`
  - `addToQueue(operation)` - Add operation to queue
  - `processQueue()` - Process all queued operations
  - `retryFailedOperations()` - Retry operations that failed
  - `clearQueue()` - Clear all operations
  - `getQueueStatus()` - Get queue statistics
  - _Requirements: 12.1_

- [ ]* 3.5.2 Write unit tests for queueManager
  - Test queue operations
  - Test retry logic
  - Test queue persistence
  - _Requirements: 12.1_

- [ ] 3.5.3 Create `src/shared/components/organisms/SyncQueueViewer.tsx`
  - Display all pending operations
  - Show operation type, timestamp, retry count
  - Manual retry button per operation
  - Clear queue button
  - _Requirements: 12.1_

### 3.6 Checkpoint - Offline Engine Complete

- [ ] 3.6.1 Run all tests and ensure they pass
  - Unit tests for attendance components
  - Property tests for offline storage and sync
  - Integration tests for online/offline transitions
  - _Requirements: All Phase 3 requirements_

- [ ] 3.6.2 Verify offline attendance marking
  - Test marking attendance while offline
  - Verify storage in IndexedDB
  - Verify sync on reconnection
  - _Requirements: 3.1, 3.2, 12.1_

- [ ] 3.6.3 Verify conflict resolution
  - Create conflicting records
  - Test conflict detection
  - Test resolution UI
  - _Requirements: 3.3_

- [ ] 3.6.4 Verify sync status indicators
  - Test online/offline indicator
  - Test pending sync count
  - Test manual sync trigger
  - _Requirements: 3.4_

- [ ] 3.6.5 Ask user if questions arise or if ready to proceed to Phase 4

---

## Phase 4: Feature Modules

### 4.1 Grades Module - Types and Services

- [ ] 4.1.1 Create `src/features/grades/types/grade.types.ts`
  - Define `Grade` interface
  - Define `GradeHistory` interface
  - Define `GradingScale` interface
  - Define `GradeFilters` interface
  - _Requirements: 4.1, 4.2, 4.3_

- [ ] 4.1.2 Create `src/features/grades/services/gradeService.ts`
  - `getGrades(examId)` - Fetch grades for exam
  - `getStudentGrades(studentId)` - Fetch student's grades
  - `createGrade(data)` - Create grade
  - `updateGrade(id, data)` - Update grade
  - `finalizeGrades(examId)` - Finalize all grades for exam
  - `getGradeHistory(gradeId)` - Fetch grade change history
  - `appealGrade(gradeId, reason)` - Submit grade appeal
  - _Requirements: 4.1, 4.2, 4.3, 4.4_

- [ ]* 4.1.3 Write unit tests for gradeService
  - Test all API methods
  - Test error handling
  - _Requirements: 4.1, 4.2, 4.3, 4.4_


### 4.2 Grades Module - Hooks and Components

- [ ] 4.2.1 Create `src/features/grades/hooks/useGrades.ts`
  - `useGrades(examId)` - Query hook for grades
  - `useStudentGrades(studentId)` - Query hook for student grades
  - `useCreateGrade()` - Mutation hook
  - `useUpdateGrade()` - Mutation hook with optimistic updates
  - `useFinalizeGrades()` - Mutation hook
  - `useGradeHistory(gradeId)` - Query hook for history
  - _Requirements: 4.1, 4.2, 4.3_

- [ ] 4.2.2 Create `src/features/grades/components/GradeSpreadsheet.tsx`
  - Excel-like spreadsheet for grade entry
  - Rows = students, Columns = assignments/exams
  - Inline editing with validation
  - Auto-save on blur
  - Keyboard navigation (Tab, Enter, Arrow keys)
  - _Requirements: 4.1, 11.2_

- [ ]* 4.2.3 Write property tests for GradeSpreadsheet
  - **Property 5: Grade bounds validation** - For any grade entry, reject values outside min/max bounds
  - **Validates: Requirements 4.1**

- [ ] 4.2.4 Create `src/features/grades/components/GradeCell.tsx`
  - Editable cell for grade entry
  - Validation (min/max bounds)
  - Color-coded by grade (A=green, F=red)
  - _Requirements: 4.1_

- [ ] 4.2.5 Create `src/features/grades/components/GradeDistribution.tsx`
  - Bar chart showing grade distribution (A, B, C, D, F counts)
  - _Requirements: 4.5_

- [ ] 4.2.6 Create `src/features/grades/components/GradeHistory.tsx`
  - Timeline of grade changes
  - Show old value, new value, changed by, timestamp, reason
  - _Requirements: 4.3_

- [ ] 4.2.7 Create `src/features/grades/components/GradeAppealForm.tsx`
  - Form for submitting grade appeal
  - Reason text area
  - Attach supporting documents
  - _Requirements: 4.4_

### 4.3 Grades Module - Pages

- [ ] 4.3.1 Create `src/features/grades/pages/GradeEntryPage.tsx`
  - Select exam/assignment
  - GradeSpreadsheet component
  - Finalize grades button
  - _Requirements: 4.1, 4.2_

- [ ] 4.3.2 Create `src/features/grades/pages/GradeReportsPage.tsx`
  - Grade distribution charts
  - Student performance reports
  - Export to CSV/PDF
  - _Requirements: 4.5_

### 4.4 Scheduling Module - Types and Services

- [ ] 4.4.1 Create `src/features/scheduling/types/schedule.types.ts`
  - Define `Schedule` interface
  - Define `ScheduleSlot` interface
  - Define `ScheduleConflict` interface
  - _Requirements: 5.1, 5.2_

- [ ] 4.4.2 Create `src/features/scheduling/services/scheduleService.ts`
  - `getSchedules(filters)` - Fetch schedules
  - `getSchedule(id)` - Fetch single schedule
  - `createSchedule(data)` - Create schedule
  - `updateSchedule(id, data)` - Update schedule
  - `deleteSchedule(id)` - Delete schedule
  - `detectConflicts(scheduleData)` - Detect scheduling conflicts
  - `optimizeSchedule(constraints)` - AI-powered schedule optimization
  - _Requirements: 5.1, 5.2, 5.3_

- [ ]* 4.4.3 Write unit tests for scheduleService
  - Test all API methods
  - Test conflict detection
  - _Requirements: 5.1, 5.2_

### 4.5 Scheduling Module - Hooks and Components

- [ ] 4.5.1 Create `src/features/scheduling/hooks/useSchedules.ts`
  - `useSchedules(filters)` - Query hook
  - `useSchedule(id)` - Query hook
  - `useCreateSchedule()` - Mutation hook
  - `useUpdateSchedule()` - Mutation hook
  - `useDeleteSchedule()` - Mutation hook
  - `useDetectConflicts()` - Query hook
  - _Requirements: 5.1, 5.2_

- [ ] 4.5.2 Create `src/features/scheduling/components/ScheduleBuilder.tsx`
  - Drag-and-drop interface for building schedules
  - Time slots grid (rows = time, columns = days)
  - Assign teachers, rooms, subjects to slots
  - Real-time conflict detection
  - _Requirements: 5.1, 5.2_

- [ ]* 4.5.3 Write property tests for ScheduleBuilder
  - **Property 27: Schedule conflict detection** - For any overlapping slots, detect and report conflict
  - **Validates: Requirements 5.2**

- [ ] 4.5.4 Create `src/features/scheduling/components/ScheduleCalendar.tsx`
  - Calendar view of schedule
  - Week view and day view
  - Color-coded by subject
  - _Requirements: 5.1_

- [ ] 4.5.5 Create `src/features/scheduling/components/ConflictDetector.tsx`
  - Display detected conflicts
  - Conflict types: teacher double-booking, room double-booking, student double-booking
  - Suggestions for resolution
  - _Requirements: 5.2_

- [ ] 4.5.6 Create `src/features/scheduling/components/ScheduleOptimizer.tsx`
  - AI-powered schedule optimization UI
  - Input constraints (teacher preferences, room availability)
  - Generate optimized schedule button
  - Display optimization results
  - _Requirements: 5.3_

### 4.6 Scheduling Module - Pages

- [ ] 4.6.1 Create `src/features/scheduling/pages/SchedulingPage.tsx`
  - ScheduleBuilder component
  - ConflictDetector component
  - ScheduleOptimizer component (optional)
  - Save and publish buttons
  - _Requirements: 5.1, 5.2, 5.3_


### 4.7 Reports Module

- [ ] 4.7.1 Create `src/features/reports/types/report.types.ts`
  - Define `Report` interface
  - Define `ReportConfig` interface
  - Define `ChartConfig` interface
  - _Requirements: 6.1, 6.2_

- [ ] 4.7.2 Create `src/features/reports/services/reportService.ts`
  - `getReports()` - Fetch available reports
  - `getReport(id)` - Fetch report data
  - `generateReport(config)` - Generate custom report
  - `exportReport(id, format)` - Export to CSV/PDF
  - _Requirements: 6.1, 6.2, 6.3_

- [ ] 4.7.3 Create `src/features/reports/hooks/useReports.ts`
  - React Query hooks for reports
  - _Requirements: 6.1_

- [ ] 4.7.4 Create `src/features/reports/components/ReportBuilder.tsx`
  - Select data source (students, attendance, grades)
  - Select fields to include
  - Add filters
  - Select chart type
  - Preview report
  - _Requirements: 6.1_

- [ ] 4.7.5 Create `src/features/reports/components/ReportViewer.tsx`
  - Display report data in table
  - Display charts
  - Export buttons (CSV, PDF)
  - _Requirements: 6.2, 6.3_

- [ ] 4.7.6 Create `src/features/reports/components/ChartComponents.tsx`
  - Bar chart, line chart, pie chart components
  - Use Chart.js or Recharts
  - Accessible (ARIA labels, keyboard navigation)
  - _Requirements: 6.2, 11.1_

- [ ] 4.7.7 Create `src/features/reports/pages/ReportsPage.tsx`
  - List of saved reports
  - ReportBuilder for creating new reports
  - ReportViewer for viewing reports
  - _Requirements: 6.1, 6.2, 6.3_

### 4.8 Guardians Module

- [ ] 4.8.1 Create `src/features/guardians/types/guardian.types.ts`
  - Define `Guardian` interface
  - Define `GuardianRelationship` interface
  - _Requirements: 7.1_

- [ ] 4.8.2 Create `src/features/guardians/services/guardianService.ts`
  - `getGuardians(filters)` - Fetch guardians
  - `getGuardian(id)` - Fetch single guardian
  - `createGuardian(data)` - Create guardian
  - `updateGuardian(id, data)` - Update guardian
  - `linkGuardianToStudent(guardianId, studentId, relationship)` - Link guardian to student
  - `unlinkGuardianFromStudent(guardianId, studentId)` - Unlink
  - _Requirements: 7.1, 7.2_

- [ ] 4.8.3 Create `src/features/guardians/hooks/useGuardians.ts`
  - React Query hooks for guardians
  - _Requirements: 7.1_

- [ ] 4.8.4 Create `src/features/guardians/components/GuardianTable.tsx`
  - Table with guardian info
  - _Requirements: 7.1_

- [ ] 4.8.5 Create `src/features/guardians/components/RelationshipManager.tsx`
  - Manage guardian-student relationships
  - Add/remove relationships
  - Specify relationship type (parent, guardian, emergency contact)
  - _Requirements: 7.2_

- [ ] 4.8.6 Create `src/features/guardians/pages/GuardiansPage.tsx`
  - Guardian list
  - RelationshipManager
  - _Requirements: 7.1, 7.2_

### 4.9 Settings Module

- [ ] 4.9.1 Create `src/features/settings/types/settings.types.ts`
  - Define `TenantSettings` interface
  - Define `UserSettings` interface
  - Define `AuditLog` interface
  - _Requirements: 15.1, 15.2, 15.3_

- [ ] 4.9.2 Create `src/features/settings/services/settingsService.ts`
  - `getTenantSettings()` - Fetch tenant settings
  - `updateTenantSettings(data)` - Update tenant settings
  - `getUserSettings()` - Fetch user settings
  - `updateUserSettings(data)` - Update user settings
  - `getAuditLogs(filters)` - Fetch audit logs
  - _Requirements: 15.1, 15.2, 15.3_

- [ ] 4.9.3 Create `src/features/settings/hooks/useSettings.ts`
  - React Query hooks for settings
  - _Requirements: 15.1, 15.2_

- [ ] 4.9.4 Create `src/features/settings/components/TenantSettings.tsx`
  - Form for tenant-level settings
  - School name, logo, timezone, academic year
  - _Requirements: 15.1_

- [ ] 4.9.5 Create `src/features/settings/components/UserManagement.tsx`
  - List of users
  - Add/edit/delete users
  - Assign roles and permissions
  - _Requirements: 15.2_

- [ ] 4.9.6 Create `src/features/settings/components/AuditLogViewer.tsx`
  - Table of audit logs
  - Filter by user, action, date range
  - Export logs
  - _Requirements: 15.3_

- [ ] 4.9.7 Create `src/features/settings/pages/SettingsPage.tsx`
  - Tabs: Tenant Settings, User Management, Audit Logs
  - Role-based access (admin/superadmin only)
  - _Requirements: 15.1, 15.2, 15.3_

### 4.10 Checkpoint - Feature Modules Complete

- [ ] 4.10.1 Run all tests and ensure they pass
  - Unit tests for all feature components
  - Property tests for grades validation, schedule conflicts
  - Integration tests for reports generation
  - _Requirements: All Phase 4 requirements_

- [ ] 4.10.2 Verify grades module
  - Test grade entry spreadsheet
  - Test grade validation
  - Test grade history
  - Test grade appeals
  - _Requirements: 4.1, 4.2, 4.3, 4.4_

- [ ] 4.10.3 Verify scheduling module
  - Test schedule builder
  - Test conflict detection
  - Test schedule optimization (if implemented)
  - _Requirements: 5.1, 5.2, 5.3_

- [ ] 4.10.4 Verify reports module
  - Test report builder
  - Test report generation
  - Test export functionality
  - _Requirements: 6.1, 6.2, 6.3_

- [ ] 4.10.5 Verify guardians and settings modules
  - Test guardian management
  - Test settings updates
  - Test audit log viewing
  - _Requirements: 7.1, 7.2, 15.1, 15.2, 15.3_

- [ ] 4.10.6 Ask user if questions arise or if ready to proceed to Phase 5

---

## Phase 5: Polish & AI Features

### 5.1 AI Features - Duplicate Detection UI

- [ ] 5.1.1 Create `src/features/ai/types/ai.types.ts`
  - Define `DuplicateCandidate` interface
  - Define `RiskScore` interface
  - Define `ExplainabilityData` interface
  - _Requirements: 16.1, 16.2, 16.3_

- [ ] 5.1.2 Create `src/features/ai/services/aiService.ts`
  - `getDuplicateCandidates()` - Fetch potential duplicates
  - `reviewDuplicate(id, action)` - Approve merge or mark as not duplicate
  - `getRiskScores(filters)` - Fetch risk scores
  - `getExplainability(predictionId)` - Fetch AI explainability data
  - `toggleKillSwitch(feature, enabled)` - Enable/disable AI features
  - _Requirements: 16.1, 16.2, 16.3, 16.4_

- [ ] 5.1.3 Create `src/features/ai/hooks/useAI.ts`
  - React Query hooks for AI features
  - _Requirements: 16.1, 16.2_

- [ ] 5.1.4 Create `src/features/ai/components/DuplicateReviewQueue.tsx`
  - List of potential duplicate pairs
  - Similarity score indicator
  - Side-by-side comparison
  - Approve merge or reject buttons
  - _Requirements: 16.1_

- [ ] 5.1.5 Create `src/features/ai/components/RiskScoring.tsx`
  - Display students with risk scores
  - Color-coded risk levels (low, medium, high)
  - Drill down to see risk factors
  - _Requirements: 16.2_

- [ ] 5.1.6 Create `src/features/ai/components/ExplainabilityPanel.tsx`
  - Display AI decision explanation
  - Feature importance chart
  - Human-readable explanation text
  - _Requirements: 16.3_

- [ ] 5.1.7 Create `src/features/ai/components/KillSwitchControl.tsx`
  - Toggle switches for each AI feature
  - Confirmation dialog before disabling
  - Admin-only access
  - _Requirements: 16.4_

- [ ] 5.1.8 Create `src/features/ai/pages/AIFeaturesPage.tsx`
  - Tabs: Duplicate Detection, Risk Scoring, Explainability, Kill Switches
  - _Requirements: 16.1, 16.2, 16.3, 16.4_


### 5.2 Performance Optimization

- [ ] 5.2.1 Implement code splitting for all route components
  - Use React.lazy() for all page components
  - Wrap in Suspense with LoadingIndicator
  - _Requirements: 18.5_

- [ ] 5.2.2 Configure manual chunk splitting in `vite.config.ts`
  - Vendor chunks: react-vendor, query-vendor, form-vendor
  - Feature chunks: students, attendance, grades, scheduling
  - _Requirements: 18.5_

- [ ] 5.2.3 Create `src/shared/components/OptimizedImage.tsx`
  - Lazy loading with loading="lazy"
  - Placeholder while loading
  - Responsive image sizing
  - _Requirements: 18.5_

- [ ] 5.2.4 Create `src/shared/components/VirtualList.tsx`
  - Virtual scrolling for large lists (>1000 items)
  - Render only visible items
  - Buffer above and below viewport
  - _Requirements: 18.5_

- [ ] 5.2.5 Implement memoization for expensive computations
  - Use useMemo for grade distributions, report calculations
  - Use React.memo for StudentCard, TeacherCard components
  - _Requirements: 18.5_

- [ ] 5.2.6 Add bundle analysis script to `package.json`
  - Install rollup-plugin-visualizer
  - Add "analyze" script
  - _Requirements: 18.5_

- [ ]* 5.2.7 Run bundle analysis and optimize
  - Identify large dependencies
  - Consider alternatives or lazy loading
  - Ensure total JS < 500KB gzipped
  - _Requirements: 18.5_

### 5.3 Accessibility Audit and Fixes

- [ ] 5.3.1 Run jest-axe on all pages
  - Test all pages for WCAG 2.1 Level AA violations
  - Fix any violations found
  - _Requirements: 11.1_

- [ ]* 5.3.2 Write property tests for accessibility
  - **Property 16: WCAG compliance** - For any page, jest-axe should return zero violations
  - **Property 17: Keyboard navigation** - For any interactive element, operable with keyboard
  - **Property 18: Touch target size** - For any interactive element on mobile, minimum 44x44px
  - **Property 19: Color contrast** - For any text, contrast ratio meets 4.5:1 (normal) or 3:1 (large)
  - **Validates: Requirements 11.1, 11.2, 11.3, 11.4**

- [ ] 5.3.3 Manual keyboard navigation testing
  - Test all pages with keyboard only (no mouse)
  - Ensure logical tab order
  - Ensure focus indicators visible
  - _Requirements: 11.2_

- [ ] 5.3.4 Screen reader testing
  - Test with NVDA (Windows) or VoiceOver (Mac)
  - Ensure all content is announced correctly
  - Ensure ARIA labels are descriptive
  - _Requirements: 11.1_

- [ ] 5.3.5 Mobile touch target testing
  - Test on actual mobile devices
  - Ensure all buttons/links are at least 44x44px
  - Ensure adequate spacing between touch targets
  - _Requirements: 11.3_

### 5.4 Responsive Design Testing

- [ ] 5.4.1 Test all pages at 320px viewport (mobile)
  - Ensure no horizontal scrolling
  - Ensure all content is accessible
  - Ensure touch targets are adequate
  - _Requirements: 18.1_

- [ ] 5.4.2 Test all pages at 768px viewport (tablet)
  - Ensure layout adapts appropriately
  - Ensure sidebar behavior is correct
  - _Requirements: 18.1, 18.2_

- [ ] 5.4.3 Test all pages at 1920px viewport (desktop)
  - Ensure layout uses available space
  - Ensure no excessive whitespace
  - _Requirements: 18.1_

- [ ]* 5.4.4 Write property tests for responsive design
  - **Property 20: Responsive layout adaptation** - For any viewport 320px-2560px, no horizontal scrolling
  - **Property 21: Sidebar collapse behavior** - For viewport <768px, sidebar collapsed
  - **Validates: Requirements 18.1, 18.2**

### 5.5 Internationalization Testing

- [ ] 5.5.1 Test language switching
  - Switch between all 10 supported languages
  - Verify all UI text updates
  - Verify no layout breaks
  - _Requirements: 20.1_

- [ ]* 5.5.2 Write property tests for i18n
  - **Property 22: Language switching** - For any language selection, all UI text updates without reload
  - **Property 23: Currency formatting** - For any amount, format as INR with Lakh/Crore
  - **Property 24: Date formatting** - For any date, format as DD/MM/YYYY
  - **Validates: Requirements 20.1, 20.2, 20.3**

- [ ] 5.5.3 Test RTL support for Urdu
  - Switch to Urdu language
  - Verify layout flips to RTL
  - Verify text alignment is correct
  - _Requirements: 20.1_

- [ ] 5.5.4 Test currency and date formatting
  - Verify INR symbol (₹) is displayed
  - Verify Lakh/Crore notation (₹1,00,000 = 1 Lakh)
  - Verify DD/MM/YYYY date format
  - _Requirements: 20.2, 20.3_


### 5.6 Error Handling and Edge Cases

- [ ] 5.6.1 Test error handling for all API failures
  - Test network errors (offline)
  - Test 401 Unauthorized (token expired)
  - Test 403 Forbidden (insufficient permissions)
  - Test 404 Not Found
  - Test 500 Internal Server Error
  - _Requirements: 17.1, 17.4_

- [ ]* 5.6.2 Write property tests for error handling
  - **Property 25: Retry logic** - For any failed request, retry up to 3 times with exponential backoff
  - **Validates: Requirements 12.4**

- [ ] 5.6.3 Test form validation edge cases
  - Test empty inputs
  - Test invalid formats (email, phone, date)
  - Test boundary values (age 3, age 100)
  - Test special characters in text fields
  - _Requirements: 2.3, 17.1, 17.2_

- [ ] 5.6.4 Test offline mode edge cases
  - Test marking attendance while offline
  - Test switching between online/offline multiple times
  - Test sync with large queue (100+ operations)
  - Test sync failures and retries
  - _Requirements: 3.1, 3.2, 3.4, 12.1_

- [ ] 5.6.5 Test authentication edge cases
  - Test token expiration during active session
  - Test token refresh failure
  - Test logout cleanup
  - _Requirements: 19.1, 19.2_

- [ ]* 5.6.6 Write property tests for authentication
  - **Property 3: Token storage and retrieval** - For any successful auth, store and retrieve tokens
  - **Property 26: Logout cleanup** - For any logout, clear all tokens and cached data
  - **Validates: Requirements 19.1, 19.2**

### 5.7 Production Build and Optimization

- [ ] 5.7.1 Create production environment configuration
  - Create `.env.production` file
  - Set production API URL
  - Disable dev tools
  - _Requirements: 18.5_

- [ ] 5.7.2 Run production build
  - Execute `npm run build`
  - Verify no build errors
  - Verify bundle sizes are within limits
  - _Requirements: 18.5_

- [ ] 5.7.3 Test production build locally
  - Serve production build with `npm run preview`
  - Test all critical user flows
  - Verify performance metrics
  - _Requirements: 18.5_

- [ ] 5.7.4 Configure service worker for offline support (optional)
  - Use Workbox or similar
  - Cache static assets
  - Cache API responses
  - _Requirements: 12.1_

- [ ] 5.7.5 Set up error tracking (optional)
  - Integrate Sentry or similar
  - Configure error reporting
  - Test error capture
  - _Requirements: 17.4_

### 5.8 End-to-End Testing (Optional)

- [ ]* 5.8.1 Set up Playwright for E2E tests
  - Install Playwright
  - Configure test environment
  - _Requirements: All requirements_

- [ ]* 5.8.2 Write E2E test for student creation flow
  - Login → Navigate to Students → Click Add → Fill form → Submit → Verify in list
  - _Requirements: 2.2, 2.4_

- [ ]* 5.8.3 Write E2E test for attendance marking flow
  - Login → Navigate to Attendance → Select session → Mark attendance → Save → Verify saved
  - _Requirements: 3.1_

- [ ]* 5.8.4 Write E2E test for grade entry flow
  - Login → Navigate to Grades → Select exam → Enter grades → Finalize → Verify finalized
  - _Requirements: 4.1, 4.2_

- [ ]* 5.8.5 Write E2E test for offline mode
  - Login → Go offline → Mark attendance → Go online → Verify sync
  - _Requirements: 3.1, 3.2, 12.1_

### 5.9 Documentation

- [ ]* 5.9.1 Create `README.md` for client directory
  - Project overview
  - Setup instructions
  - Available scripts
  - Technology stack
  - _Requirements: All requirements_

- [ ]* 5.9.2 Create `CONTRIBUTING.md`
  - Code style guidelines
  - Commit message format
  - PR process
  - Testing requirements
  - _Requirements: All requirements_

- [ ]* 5.9.3 Document component library
  - Create Storybook (optional)
  - Or create component documentation in markdown
  - _Requirements: All requirements_

- [ ]* 5.9.4 Create user guide (optional)
  - Screenshots of key features
  - Step-by-step instructions
  - Troubleshooting section
  - _Requirements: All requirements_

### 5.10 Final Checkpoint - Complete Application

- [ ] 5.10.1 Run full test suite
  - All unit tests passing
  - All property tests passing
  - All accessibility tests passing
  - All integration tests passing
  - Test coverage >80%
  - _Requirements: All requirements_

- [ ] 5.10.2 Verify all features are working
  - Authentication (login, MFA, SSO, forgot password)
  - Dashboard (role-based rendering)
  - Students (CRUD, duplicate detection, timeline)
  - Teachers (CRUD, profile)
  - Classes (CRUD, roster)
  - Attendance (marking, offline mode, sync, conflicts)
  - Grades (entry, validation, history, appeals)
  - Scheduling (builder, conflict detection, optimization)
  - Reports (builder, viewer, export)
  - Guardians (CRUD, relationships)
  - Settings (tenant, users, audit logs)
  - AI Features (duplicate detection, risk scoring, explainability, kill switches)
  - _Requirements: All requirements_

- [ ] 5.10.3 Verify non-functional requirements
  - Performance: FCP <1.5s, TTI <3s, LCP <2.5s
  - Accessibility: WCAG 2.1 Level AA compliance
  - Responsive: Works on 320px-2560px viewports
  - Offline: Attendance and forms work offline
  - Internationalization: 10 Indian languages, INR formatting, DD/MM/YYYY dates
  - Security: Input sanitization, token management, HTTPS
  - _Requirements: 11.1, 11.2, 11.3, 11.4, 18.1, 18.2, 18.5, 20.1, 20.2, 20.3, 19.1, 19.2, 19.3_

- [ ] 5.10.4 Verify browser compatibility
  - Test on Chrome 90+
  - Test on Firefox 88+
  - Test on Safari 14+
  - Test on Edge 90+
  - _Requirements: 18.6_

- [ ] 5.10.5 Performance audit
  - Run Lighthouse audit
  - Verify all metrics meet targets
  - Fix any issues found
  - _Requirements: 18.5_

- [ ] 5.10.6 Security audit
  - Check for XSS vulnerabilities
  - Check for CSRF vulnerabilities
  - Verify token storage is secure
  - Verify input sanitization
  - _Requirements: 19.1, 19.2, 19.3_

- [ ] 5.10.7 Final user acceptance testing
  - Test all critical user flows
  - Verify all requirements are met
  - Get user sign-off
  - _Requirements: All requirements_

---

## Notes

### Testing Strategy

**Unit Tests (80% of tests):**
- Test individual components, hooks, utilities
- Use Vitest + React Testing Library
- Mock API calls with MSW
- Aim for >85% coverage on components, >90% on hooks, >95% on utilities

**Property-Based Tests (15% of tests):**
- Test universal properties across many inputs
- Use fast-check library
- Minimum 100 iterations per property test
- Tag each test with feature name and property number
- Focus on: validation, formatting, offline sync, cache invalidation, accessibility

**Integration Tests (5% of tests):**
- Test component + API interactions
- Use MSW for API mocking
- Test optimistic updates and rollbacks
- Test error handling

**E2E Tests (Optional):**
- Test critical user flows end-to-end
- Use Playwright
- Run in CI/CD pipeline

### Optional Tasks

Tasks marked with `*` are optional and can be skipped for faster MVP delivery. These include:
- Most test tasks (unit, property, integration, E2E)
- Documentation tasks
- E2E testing setup
- Service worker setup
- Error tracking setup
- Storybook setup

However, it is STRONGLY RECOMMENDED to implement at least:
- Property tests for critical logic (offline sync, validation, accessibility)
- Accessibility tests (jest-axe)
- Unit tests for complex components (GradeSpreadsheet, AttendanceGrid, ScheduleBuilder)

### Implementation Order

The 5-phase approach ensures:
1. **Phase 1**: Solid foundation (shared components, i18n, offline infrastructure)
2. **Phase 2**: Core data modules (students, teachers, classes) that other features depend on
3. **Phase 3**: Offline engine fully functional before adding more features
4. **Phase 4**: Feature modules (grades, scheduling, reports) built on solid foundation
5. **Phase 5**: Polish, optimization, and AI features as final layer

Each phase should be completed and tested before moving to the next.

### Internationalization Priority

The Indian localization setup (i18next with 10 languages, INR formatting, DD/MM/YYYY dates) is CRITICAL and must be completed in Phase 1. This is a core requirement that affects all features.

### Offline Mode Priority

The offline infrastructure (IndexedDB, sync engine, queue manager) is CRITICAL and must be completed in Phase 1 and fully tested in Phase 3. Attendance marking offline is a key requirement.

### Accessibility Priority

Accessibility is built-in from the start, not added later. All shared components (Phase 1) must be accessible. Accessibility tests should be written alongside component tests.

---

**End of Implementation Plan**
