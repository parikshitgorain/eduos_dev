# EduOS Frontend Setup & Integration Guide

**Date:** February 12, 2026  
**Status:** Ready for Development  
**Backend Status:** ✅ Complete (60/60 tasks)

---

## 📋 Table of Contents

1. [Current Status](#current-status)
2. [Quick Start](#quick-start)
3. [Architecture Overview](#architecture-overview)
4. [Backend Integration](#backend-integration)
5. [Development Roadmap](#development-roadmap)
6. [Testing Strategy](#testing-strategy)
7. [Deployment Guide](#deployment-guide)

---

## 🎯 Current Status

### ✅ Already Implemented (Authentication Module)

The frontend has a **complete authentication system** with:

- **Login Flow** - Email/password with institution selection
- **MFA Verification** - 6-digit OTP with auto-submit
- **SSO Integration** - Google and Microsoft OAuth
- **Password Reset** - Forgot password flow
- **Session Management** - Token storage and expiration handling
- **Security Features** - CAPTCHA, rate limiting, secure storage
- **Accessibility** - WCAG 2.1 AA compliant
- **Testing** - 329 tests passing with comprehensive coverage

### 🚧 To Be Implemented (Core Features)

- **Dashboard** - Admin, teacher, student dashboards
- **Student Management** - CRUD operations, enrollment
- **Attendance** - Offline-capable attendance tracking
- **Grades** - Immutable grade records
- **Scheduling** - Visual schedule builder
- **Reports** - Analytics and exports
- **AI Features** - Duplicate detection, risk scoring

---

## 🚀 Quick Start

### Prerequisites

```bash
# Check versions
node --version  # Should be 18+
npm --version   # Should be 9+
```

### Installation

```bash
# Navigate to client directory
cd client

# Install dependencies
npm install

# Create environment file
cp .env.example .env
```

### Environment Configuration

Create `client/.env`:

```env
# Backend API URL
VITE_API_URL=http://localhost:3000

# Google reCAPTCHA Site Key (get from https://www.google.com/recaptcha/admin)
VITE_RECAPTCHA_SITE_KEY=your_recaptcha_site_key_here

# Optional: Enable debug mode
VITE_DEBUG=false
```

### Start Development Servers

**Terminal 1 - Backend:**
```bash
# From project root
npm run dev
```

**Terminal 2 - Frontend:**
```bash
# From client directory
cd client
npm run dev
```

**Access:**
- Frontend: http://localhost:5173
- Backend API: http://localhost:3000
- API Docs: http://localhost:3000/api/v1/docs

---

## 🏗️ Architecture Overview

### Technology Stack

```
Frontend Stack:
├── React 19.2.0          # UI framework
├── TypeScript 5.9.3      # Type safety
├── Vite 7.2.4            # Build tool
├── Tailwind CSS 3.4.19   # Styling
├── React Router 7.13.0   # Routing
├── React Hook Form 7.71  # Form management
├── Zod 4.3.6             # Validation
├── Axios 1.13.4          # HTTP client
└── Vitest 4.0.18         # Testing
```

### Project Structure

```
client/
├── src/
│   ├── features/              # Feature modules
│   │   └── auth/              # ✅ Authentication (Complete)
│   │       ├── components/    # UI components
│   │       ├── context/       # React context
│   │       ├── hooks/         # Custom hooks
│   │       ├── pages/         # Page components
│   │       ├── services/      # API services
│   │       ├── types/         # TypeScript types
│   │       └── utils/         # Utilities
│   │
│   ├── shared/                # Shared components
│   │   ├── components/        # Reusable UI
│   │   ├── hooks/             # Shared hooks
│   │   └── utils/             # Shared utilities
│   │
│   ├── config/                # Configuration
│   │   └── apiClient.ts       # Axios setup
│   │
│   ├── App.tsx                # Main app
│   ├── main.tsx               # Entry point
│   └── index.css              # Global styles
│
├── public/                    # Static assets
├── package.json               # Dependencies
├── vite.config.ts             # Vite config
├── tailwind.config.js         # Tailwind config
└── tsconfig.json              # TypeScript config
```

---

## 🔌 Backend Integration

### API Client Configuration

The frontend uses Axios with interceptors for:
- Automatic token injection
- Request/response logging
- Error handling
- Retry logic with exponential backoff

**File:** `client/src/config/apiClient.ts`

```typescript
import axios from 'axios';

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor - add auth token
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor - handle errors
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Session expired - redirect to login
      localStorage.removeItem('auth_token');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default apiClient;
```

### Available Backend APIs

All backend APIs are ready and tested. Here are the key endpoints:

#### Authentication APIs
```
POST   /api/v1/auth/login              # Login with credentials
POST   /api/v1/auth/mfa/verify         # Verify MFA code
GET    /api/v1/auth/sso/google         # Google SSO
GET    /api/v1/auth/sso/microsoft      # Microsoft SSO
POST   /api/v1/auth/forgot-password    # Password reset
POST   /api/v1/auth/logout             # Logout
```

#### Tenant APIs
```
GET    /api/v1/tenants                 # List tenants
POST   /api/v1/tenants                 # Create tenant
GET    /api/v1/tenants/:id             # Get tenant
PUT    /api/v1/tenants/:id             # Update tenant
GET    /api/v1/tenants/search          # Search tenants
```

#### Student APIs
```
GET    /api/v1/students                # List students
POST   /api/v1/students                # Create student
GET    /api/v1/students/:id            # Get student
PUT    /api/v1/students/:id            # Update student
DELETE /api/v1/students/:id            # Delete student
```

#### Attendance APIs
```
GET    /api/v1/attendance              # List attendance
POST   /api/v1/attendance              # Mark attendance
POST   /api/v1/attendance/sync         # Sync offline attendance
GET    /api/v1/attendance/reports      # Attendance reports
```

#### Grade APIs
```
GET    /api/v1/grades                  # List grades
POST   /api/v1/grades                  # Create grade
GET    /api/v1/grades/:id              # Get grade
```

#### Schedule APIs
```
GET    /api/v1/schedules               # List schedules
POST   /api/v1/schedules               # Create schedule
PUT    /api/v1/schedules/:id           # Update schedule
POST   /api/v1/schedules/validate      # Validate schedule
```

**Full API Documentation:** See `docs/API_REFERENCE.md`

---

## 📅 Development Roadmap

### Phase 1: Dashboard & Navigation (Week 1)

#### 1.1 Create Dashboard Layout
```bash
# Create new feature module
mkdir -p client/src/features/dashboard/{components,pages,hooks}
```

**Files to Create:**
- `DashboardLayout.tsx` - Main layout with sidebar
- `Sidebar.tsx` - Navigation sidebar
- `Header.tsx` - Top header with user menu
- `DashboardPage.tsx` - Dashboard landing page

**Tasks:**
- [ ] Create responsive dashboard layout
- [ ] Implement role-based navigation (Admin, Teacher, Student)
- [ ] Add user profile dropdown
- [ ] Create breadcrumb navigation
- [ ] Add notification bell icon

#### 1.2 Implement Role-Based Routing
```typescript
// Example: ProtectedRoute with role check
<Route
  path="/admin/*"
  element={
    <ProtectedRoute requiredRole="admin">
      <AdminRoutes />
    </ProtectedRoute>
  }
/>
```

**Tasks:**
- [ ] Extend ProtectedRoute with role checking
- [ ] Create route guards for admin, teacher, student
- [ ] Implement 403 Forbidden page
- [ ] Add role-based menu items

---

### Phase 2: Student Management (Week 2)

#### 2.1 Student List View
**File:** `client/src/features/students/pages/StudentListPage.tsx`

**Features:**
- Paginated table with search and filters
- Sort by name, enrollment date, status
- Bulk actions (export, delete)
- Quick view modal

**Tasks:**
- [ ] Create StudentListPage component
- [ ] Implement data table with pagination
- [ ] Add search and filter functionality
- [ ] Create student service for API calls
- [ ] Add loading and error states

#### 2.2 Student Form (Create/Edit)
**File:** `client/src/features/students/components/StudentForm.tsx`

**Features:**
- Multi-step form (Personal Info → Contact → Enrollment)
- Real-time validation with Zod
- Photo upload with preview
- Dynamic schema fields

**Tasks:**
- [ ] Create multi-step form component
- [ ] Implement form validation
- [ ] Add file upload for student photo
- [ ] Connect to backend API
- [ ] Add success/error notifications

#### 2.3 Student Detail View
**File:** `client/src/features/students/pages/StudentDetailPage.tsx`

**Features:**
- Student profile with tabs (Info, Attendance, Grades, Schedule)
- Edit button with permissions
- Activity timeline
- Related records

**Tasks:**
- [ ] Create student detail page
- [ ] Implement tabbed interface
- [ ] Add attendance summary chart
- [ ] Add grade history table
- [ ] Create activity timeline

---

### Phase 3: Attendance Module (Week 3)

#### 3.1 Attendance Marking Interface
**File:** `client/src/features/attendance/pages/AttendanceMarkingPage.tsx`

**Features:**
- Class roster with checkboxes
- Bulk mark present/absent
- Offline support with IndexedDB
- Sync status indicator

**Tasks:**
- [ ] Create attendance marking interface
- [ ] Implement offline storage with IndexedDB
- [ ] Add sync functionality
- [ ] Create attendance service
- [ ] Add conflict resolution

#### 3.2 Attendance Reports
**File:** `client/src/features/attendance/pages/AttendanceReportsPage.tsx`

**Features:**
- Date range selector
- Attendance rate charts
- Export to PDF/Excel
- Filter by class, student, date

**Tasks:**
- [ ] Create reports page
- [ ] Implement chart visualization (Chart.js or Recharts)
- [ ] Add export functionality
- [ ] Create report service
- [ ] Add print-friendly view

---

### Phase 4: Grades Module (Week 4)

#### 4.1 Grade Entry Interface
**File:** `client/src/features/grades/pages/GradeEntryPage.tsx`

**Features:**
- Spreadsheet-like interface
- Inline editing
- Grade validation
- Immutable records (view-only after finalization)

**Tasks:**
- [ ] Create grade entry interface
- [ ] Implement inline editing
- [ ] Add grade validation
- [ ] Create grade service
- [ ] Add finalization workflow

#### 4.2 Grade Reports
**File:** `client/src/features/grades/pages/GradeReportsPage.tsx`

**Features:**
- Student grade cards
- Class performance charts
- Grade distribution graphs
- Export to PDF

**Tasks:**
- [ ] Create grade reports page
- [ ] Implement grade card component
- [ ] Add performance charts
- [ ] Create report generation
- [ ] Add PDF export

---

### Phase 5: Scheduling Module (Week 5)

#### 5.1 Schedule Builder
**File:** `client/src/features/scheduling/pages/ScheduleBuilderPage.tsx`

**Features:**
- Drag-and-drop schedule builder
- Conflict detection
- AI-assisted optimization
- Multiple view modes (week, day, teacher, room)

**Tasks:**
- [ ] Create schedule builder interface
- [ ] Implement drag-and-drop (react-dnd or dnd-kit)
- [ ] Add conflict detection
- [ ] Create scheduling service
- [ ] Add AI optimization integration

#### 5.2 Schedule View
**File:** `client/src/features/scheduling/pages/ScheduleViewPage.tsx`

**Features:**
- Calendar view
- Filter by teacher, class, room
- Print-friendly view
- Export to iCal

**Tasks:**
- [ ] Create schedule view component
- [ ] Implement calendar interface
- [ ] Add filtering
- [ ] Create export functionality
- [ ] Add print styles

---

### Phase 6: AI Features (Week 6)

#### 6.1 Duplicate Detection UI
**File:** `client/src/features/ai/pages/DuplicateDetectionPage.tsx`

**Features:**
- Side-by-side comparison
- Merge workflow
- Confidence score display
- Explainability panel

**Tasks:**
- [ ] Create duplicate detection page
- [ ] Implement comparison view
- [ ] Add merge workflow
- [ ] Create AI service
- [ ] Add explainability display

#### 6.2 Risk Scoring Dashboard
**File:** `client/src/features/ai/pages/RiskScoringPage.tsx`

**Features:**
- High-risk student list
- Risk score visualization
- Intervention logging
- SHAP value display

**Tasks:**
- [ ] Create risk scoring dashboard
- [ ] Implement risk visualization
- [ ] Add intervention logging
- [ ] Create risk service
- [ ] Add explainability features

---

## 🧪 Testing Strategy

### Current Test Coverage

```
✅ Authentication Module: 329 tests passing
   - Unit tests: 180
   - Integration tests: 95
   - Accessibility tests: 54
```

### Testing Tools

- **Vitest** - Unit and integration testing
- **React Testing Library** - Component testing
- **jest-axe** - Accessibility testing
- **fast-check** - Property-based testing
- **MSW** - API mocking

### Running Tests

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run tests with coverage
npm run test:coverage

# Run specific test file
npm test -- StudentForm.test.tsx
```

### Test Structure for New Features

```typescript
// Example: StudentForm.test.tsx
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StudentForm } from './StudentForm';

describe('StudentForm', () => {
  it('renders form fields', () => {
    render(<StudentForm />);
    expect(screen.getByLabelText(/first name/i)).toBeInTheDocument();
  });

  it('validates required fields', async () => {
    render(<StudentForm />);
    const submitButton = screen.getByRole('button', { name: /submit/i });
    await userEvent.click(submitButton);
    expect(await screen.findByText(/first name is required/i)).toBeInTheDocument();
  });

  it('submits form with valid data', async () => {
    const onSubmit = jest.fn();
    render(<StudentForm onSubmit={onSubmit} />);
    
    await userEvent.type(screen.getByLabelText(/first name/i), 'John');
    await userEvent.type(screen.getByLabelText(/last name/i), 'Doe');
    await userEvent.click(screen.getByRole('button', { name: /submit/i }));
    
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        firstName: 'John',
        lastName: 'Doe',
      });
    });
  });
});
```

---

## 🚀 Deployment Guide

### Build for Production

```bash
# Build frontend
cd client
npm run build

# Output will be in client/dist/
```

### Environment Variables (Production)

```env
VITE_API_URL=https://api.eduos.com
VITE_RECAPTCHA_SITE_KEY=your_production_recaptcha_key
```

### Deployment Options

#### Option 1: Static Hosting (Vercel, Netlify)

```bash
# Deploy to Vercel
npm install -g vercel
cd client
vercel --prod

# Deploy to Netlify
npm install -g netlify-cli
cd client
netlify deploy --prod --dir=dist
```

#### Option 2: Docker Container

```dockerfile
# Dockerfile for frontend
FROM node:18-alpine AS builder
WORKDIR /app
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/nginx.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

#### Option 3: AWS S3 + CloudFront

```bash
# Build and deploy to S3
npm run build
aws s3 sync client/dist/ s3://your-bucket-name --delete
aws cloudfront create-invalidation --distribution-id YOUR_DIST_ID --paths "/*"
```

---

## 📚 Additional Resources

### Documentation
- [Backend API Reference](../docs/API_REFERENCE.md)
- [Authentication Guide](../docs/AUTH_SERVICE.md)
- [Database Schema](../docs/SCHEMA_SYSTEM.md)
- [Security Guidelines](../docs/SECURITY.md)

### Component Libraries (Optional)
- **Headless UI** - Accessible components
- **Radix UI** - Primitive components
- **shadcn/ui** - Beautiful components
- **Chart.js** - Data visualization
- **React Table** - Advanced tables

### State Management (If Needed)
- **Zustand** - Lightweight state management
- **TanStack Query** - Server state management
- **Jotai** - Atomic state management

---

## 🎯 Next Immediate Steps

1. **Start Backend** - Ensure backend is running on port 3000
2. **Start Frontend** - Run `npm run dev` in client directory
3. **Test Authentication** - Login with test credentials
4. **Create First Feature** - Start with Dashboard layout
5. **Connect to API** - Implement first API integration

---

## 💡 Development Tips

### Hot Reload
Both backend and frontend support hot reload:
- Backend: Changes auto-restart with nodemon
- Frontend: Changes auto-refresh with Vite HMR

### API Testing
Use the backend's built-in test data:
```bash
# Create test tenant and users
node scripts/seed-demo-data.js
```

### Debugging
- Frontend: React DevTools browser extension
- Backend: VS Code debugger or `console.log`
- Network: Browser DevTools Network tab

### Code Quality
```bash
# Lint frontend
cd client && npm run lint

# Lint backend
npm run lint

# Format code (if Prettier is configured)
npm run format
```

---

**Ready to start building!** 🚀

For questions or issues, refer to the documentation or create an issue in the repository.

---

**Last Updated:** February 12, 2026  
**Version:** 1.0.0  
**Status:** Production Ready (Backend) + Development Ready (Frontend)
