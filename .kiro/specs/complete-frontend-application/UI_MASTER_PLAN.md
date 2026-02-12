# UI Master Plan: Complete EduOS Frontend Application

## Document Information

**Version:** 1.0  
**Status:** Draft for Review  
**Purpose:** Define the complete UI/UX design system based on existing Login page implementation  
**Golden Master:** `client/src/features/auth/pages/LoginPage.tsx` and `client/tailwind.config.js`

---

## Table of Contents

1. [Style Guide](#1-style-guide)
2. [Dashboard Shell Layout](#2-dashboard-shell-layout)
3. [Module UI Compositions](#3-module-ui-compositions)
4. [Component Library](#4-component-library)
5. [Responsive Behavior](#5-responsive-behavior)
6. [Accessibility Patterns](#6-accessibility-patterns)
7. [App Architecture](#7-app-architecture)

---

## 1. Style Guide

### 1.1 Color Palette (Extracted from tailwind.config.js)

**Primary Colors (Indigo)**
```css
primary-50:  #EEF2FF  /* Lightest backgrounds */
primary-100: #E0E7FF  /* Light backgrounds */
primary-200: #C7D2FE  /* Borders, dividers */
primary-300: #A5B4FC  /* Disabled states */
primary-400: #818CF8  /* Hover states */
primary-500: #4F46E5  /* DEFAULT - Main brand color */
primary-600: #4F46E5  /* Buttons, links, active states */
primary-700: #4338CA  /* Button hover */
primary-800: #3730A3  /* Dark accents */
primary-900: #312E81  /* Darkest accents */
```

**Semantic Colors**
```css
/* Success - Green */
green-50:  #F0FDF4
green-200: #BBF7D0
green-600: #16A34A
green-900: #14532D

/* Error - Red */
red-50:   #FEF2F2
red-200:  #FECACA
red-500:  #EF4444
red-600:  #DC2626
red-900:  #7F1D1D

/* Warning - Yellow */
yellow-50:  #FEFCE8
yellow-200: #FEF08A
yellow-600: #CA8A04
yellow-800: #854D0E
yellow-900: #713F12

/* Info - Blue */
blue-50:  #EFF6FF
blue-200: #BFDBFE
blue-600: #2563EB
blue-900: #1E3A8A

/* Neutral - Gray */
gray-50:  #F9FAFB  /* Page backgrounds */
gray-100: #F3F4F6  /* Disabled backgrounds */
gray-300: #D1D5DB  /* Borders */
gray-400: #9CA3AF  /* Disabled buttons, placeholders */
gray-600: #4B5563  /* Secondary text */
gray-900: #111827  /* Primary text */
```

**Background Strategy**
- Page background: `bg-gray-50`
- Card/Panel background: `bg-white`
- Hover states: `hover:bg-gray-100`
- Active/Selected: `bg-primary-50` with `border-primary-600`

### 1.2 Typography

**Font Family**
- System font stack (default Tailwind)
- No custom fonts loaded

**Text Sizes**
```css
text-4xl:  36px  /* Page titles (e.g., "EduOS" logo) */
text-sm:   14px  /* Body text, form labels, buttons */
text-xs:   12px  /* Helper text, captions */
```

**Font Weights**
```css
font-medium: 500  /* Form labels, button text */
font-bold:   700  /* Page titles, headings */
```

**Text Colors**
```css
text-primary-600: #4F46E5  /* Links, brand text */
text-gray-900:    #111827   /* Primary body text */
text-gray-600:    #4B5563   /* Secondary text */
text-gray-400:    #9CA3AF   /* Placeholder text */
text-red-600:     #DC2626   /* Error messages */
```

### 1.3 Spacing & Layout

**Custom Spacing (from tailwind.config.js)**
```css
spacing-18:  4.5rem  (72px)
spacing-88:  22rem   (352px)
spacing-120: 30rem   (480px)
```

**Common Spacing Patterns**
```css
/* Form spacing */
space-y-4:  16px vertical gap between form fields
space-y-6:  24px vertical gap between sections

/* Padding */
p-3:  12px  /* Small padding (alerts, badges) */
p-4:  16px  /* Medium padding (cards) */
p-8:  32px  /* Large padding (main cards) */
px-3: 12px horizontal
py-2.5: 10px vertical (buttons)
py-3: 12px vertical (inputs)

/* Margins */
mt-1: 4px   /* Error message spacing */
mt-2: 8px   /* Small vertical spacing */
gap-2: 8px  /* Icon + text spacing */
gap-3: 12px /* Toast content spacing */
gap-4: 16px /* Footer links spacing */
```

### 1.4 Border Radius

```css
rounded:    0.25rem (4px)   /* Small elements */
rounded-md: 0.375rem (6px)  /* Inputs, buttons, alerts */
rounded-lg: 0.5rem (8px)    /* Cards, modals */
rounded-full: 9999px        /* Circular elements, pills */
```

### 1.5 Shadows

```css
shadow-sm: 0 1px 2px 0 rgb(0 0 0 / 0.05)      /* Subtle elevation */
shadow-md: 0 4px 6px -1px rgb(0 0 0 / 0.1)    /* Cards (Login card) */
shadow-lg: 0 10px 15px -3px rgb(0 0 0 / 0.1)  /* Toasts, modals */
```

### 1.6 Focus States

**Focus Ring Pattern**
```css
focus:outline-none 
focus:ring-2 
focus:ring-primary-500 
focus:ring-offset-2
```

Applied to:
- All interactive elements (buttons, links, inputs)
- Minimum 2px ring width for visibility
- Primary-500 color for brand consistency

### 1.7 Transitions & Animations

**Transitions**
```css
transition-colors  /* Button hover, link hover */
transition-opacity /* Action button hover */
```

**Custom Animations (from tailwind.config.js)**
```css
@keyframes slide-down {
  0%   { transform: translate(-50%, -100%); opacity: 0; }
  100% { transform: translate(-50%, 0); opacity: 1; }
}

animate-slide-down: 0.3s ease-out  /* Toast notifications */
animate-spin: /* Loading spinners */
```

---

## 2. Dashboard Shell Layout

### 2.1 Overall Structure

```
┌─────────────────────────────────────────────────────────┐
│  Header (fixed top, h-16, bg-white, shadow-sm)         │
│  [Logo] [Breadcrumbs]    [Search] [Notifications] [👤] │
├──────────┬──────────────────────────────────────────────┤
│          │                                              │
│ Sidebar  │  Main Content Area                          │
│ (fixed)  │  (bg-gray-50, p-6)                          │
│ w-64     │                                              │
│ bg-white │  ┌────────────────────────────────────┐     │
│ shadow   │  │  Page Title (text-2xl font-bold)  │     │
│          │  └────────────────────────────────────┘     │
│ [Nav]    │                                              │
│ [Items]  │  ┌────────────────────────────────────┐     │
│          │  │  Content Card (bg-white rounded-lg)│     │
│          │  │  shadow-md p-6                     │     │
│          │  │                                    │     │
│          │  │  [Module Content Here]            │     │
│          │  │                                    │     │
│          │  └────────────────────────────────────┘     │
│          │                                              │
└──────────┴──────────────────────────────────────────────┘
```

### 2.2 Header Component

**Dimensions**
- Height: `h-16` (64px)
- Background: `bg-white`
- Shadow: `shadow-sm`
- Position: `fixed top-0 left-0 right-0 z-40`

**Content Layout**
```tsx
<header className="h-16 bg-white shadow-sm fixed top-0 left-0 right-0 z-40">
  <div className="h-full px-4 flex items-center justify-between">
    {/* Left: Logo + Breadcrumbs */}
    <div className="flex items-center gap-4">
      <button className="lg:hidden" aria-label="Toggle menu">
        {/* Hamburger icon for mobile */}
      </button>
      <h1 className="text-xl font-bold text-primary-600">EduOS</h1>
      <nav aria-label="Breadcrumb">
        {/* Breadcrumb component */}
      </nav>
    </div>

    {/* Right: Search + Notifications + Profile */}
    <div className="flex items-center gap-4">
      <div className="hidden md:block">
        {/* Search input */}
      </div>
      <button className="relative" aria-label="Notifications">
        {/* Bell icon with badge */}
      </button>
      <button className="flex items-center gap-2" aria-label="User menu">
        {/* Avatar + name */}
      </button>
    </div>
  </div>
</header>
```

### 2.3 Sidebar Component

**Desktop Dimensions**
- Width: `w-64` (256px)
- Background: `bg-white`
- Shadow: `shadow-md`
- Position: `fixed left-0 top-16 bottom-0`
- Overflow: `overflow-y-auto`

**Mobile Behavior**
- Hidden by default: `hidden lg:block`
- Overlay when open: `fixed inset-0 z-50 bg-black/50`
- Slide-in animation from left

**Navigation Structure**
```tsx
<aside className="w-64 bg-white shadow-md fixed left-0 top-16 bottom-0 overflow-y-auto hidden lg:block">
  <nav className="p-4 space-y-1" aria-label="Main navigation">
    {/* Navigation items */}
    <a 
      href="/dashboard" 
      className="flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium
                 text-gray-900 hover:bg-gray-100
                 aria-[current=page]:bg-primary-50 aria-[current=page]:text-primary-600"
      aria-current="page"
    >
      <DashboardIcon className="w-5 h-5" />
      <span>Dashboard</span>
    </a>

    {/* Collapsible section */}
    <div>
      <button 
        className="w-full flex items-center justify-between px-3 py-2 rounded-md text-sm font-medium
                   text-gray-900 hover:bg-gray-100"
        aria-expanded="true"
      >
        <div className="flex items-center gap-3">
          <StudentsIcon className="w-5 h-5" />
          <span>Students</span>
        </div>
        <ChevronDownIcon className="w-4 h-4" />
      </button>
      
      {/* Sub-items (indented) */}
      <div className="ml-8 mt-1 space-y-1">
        <a href="/students/list" className="block px-3 py-2 rounded-md text-sm text-gray-600 hover:bg-gray-100">
          Student List
        </a>
        <a href="/students/add" className="block px-3 py-2 rounded-md text-sm text-gray-600 hover:bg-gray-100">
          Add Student
        </a>
      </div>
    </div>
  </nav>
</aside>
```

### 2.4 Main Content Area

**Layout**
```tsx
<main className="lg:ml-64 mt-16 min-h-screen bg-gray-50 p-6">
  {/* Page Title */}
  <div className="mb-6">
    <h1 className="text-2xl font-bold text-gray-900">Page Title</h1>
    <p className="mt-1 text-sm text-gray-600">Page description</p>
  </div>

  {/* Content Card */}
  <div className="bg-white rounded-lg shadow-md p-6">
    {/* Module content */}
  </div>
</main>
```

### 2.5 Mobile Responsive Behavior

**Breakpoints**
- Mobile: `< 768px` (default)
- Tablet: `md: >= 768px`
- Desktop: `lg: >= 1024px`

**Mobile Adaptations**
1. Sidebar hidden by default, shown via hamburger menu
2. Header search hidden, shown in dropdown
3. Breadcrumbs truncated or hidden
4. Content padding reduced: `p-4` instead of `p-6`
5. Tables switch to card view
6. Multi-column layouts stack vertically

---

## 3. Module UI Compositions

### 3.1 Student List Table

**Layout Structure**
```tsx
<div className="bg-white rounded-lg shadow-md">
  {/* Header with actions */}
  <div className="p-6 border-b border-gray-200">
    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
      {/* Search */}
      <div className="flex-1 max-w-md">
        <input 
          type="search"
          placeholder="Search students..."
          className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm
                     focus:outline-none focus:ring-2 focus:ring-primary-500"
        />
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2">
        <button className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md
                           hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary-500">
          <FilterIcon className="w-4 h-4 inline mr-2" />
          Filter
        </button>
        <button className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md
                           hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500">
          <PlusIcon className="w-4 h-4 inline mr-2" />
          Add Student
        </button>
      </div>
    </div>

    {/* Filters (when expanded) */}
    <div className="mt-4 flex flex-wrap gap-2">
      <select className="px-3 py-2 border border-gray-300 rounded-md text-sm">
        <option>All Classes</option>
      </select>
      <select className="px-3 py-2 border border-gray-300 rounded-md text-sm">
        <option>All Statuses</option>
      </select>
    </div>
  </div>

  {/* Table */}
  <div className="overflow-x-auto">
    <table className="w-full">
      <thead className="bg-gray-50 border-b border-gray-200">
        <tr>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
            <input type="checkbox" className="rounded" />
          </th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
            Student
          </th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
            Email
          </th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
            Class
          </th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
            Status
          </th>
          <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
            Actions
          </th>
        </tr>
      </thead>
      <tbody className="bg-white divide-y divide-gray-200">
        <tr className="hover:bg-gray-50">
          <td className="px-6 py-4">
            <input type="checkbox" className="rounded" />
          </td>
          <td className="px-6 py-4">
            <div className="flex items-center gap-3">
              <img src="..." alt="" className="w-10 h-10 rounded-full" />
              <div>
                <div className="text-sm font-medium text-gray-900">John Doe</div>
                <div className="text-sm text-gray-500">ID: 12345</div>
              </div>
            </div>
          </td>
          <td className="px-6 py-4 text-sm text-gray-900">john@example.com</td>
          <td className="px-6 py-4 text-sm text-gray-900">Class 10A</td>
          <td className="px-6 py-4">
            <span className="px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800">
              Active
            </span>
          </td>
          <td className="px-6 py-4 text-right text-sm">
            <button className="text-primary-600 hover:text-primary-700">Edit</button>
            <button className="ml-3 text-gray-600 hover:text-gray-700">View</button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  {/* Pagination */}
  <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between">
    <div className="text-sm text-gray-600">
      Showing 1 to 10 of 100 results
    </div>
    <div className="flex items-center gap-2">
      <button className="px-3 py-1 border border-gray-300 rounded-md text-sm hover:bg-gray-50">
        Previous
      </button>
      <button className="px-3 py-1 bg-primary-600 text-white rounded-md text-sm">1</button>
      <button className="px-3 py-1 border border-gray-300 rounded-md text-sm hover:bg-gray-50">2</button>
      <button className="px-3 py-1 border border-gray-300 rounded-md text-sm hover:bg-gray-50">3</button>
      <button className="px-3 py-1 border border-gray-300 rounded-md text-sm hover:bg-gray-50">
        Next
      </button>
    </div>
  </div>
</div>
```

**Mobile Card View (< 768px)**
```tsx
<div className="md:hidden space-y-4">
  {/* Student Card */}
  <div className="bg-white border border-gray-200 rounded-lg p-4">
    <div className="flex items-start justify-between">
      <div className="flex items-center gap-3">
        <img src="..." alt="" className="w-12 h-12 rounded-full" />
        <div>
          <div className="font-medium text-gray-900">John Doe</div>
          <div className="text-sm text-gray-500">ID: 12345</div>
        </div>
      </div>
      <span className="px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800">
        Active
      </span>
    </div>
    <div className="mt-3 space-y-2 text-sm">
      <div className="flex justify-between">
        <span className="text-gray-500">Email:</span>
        <span className="text-gray-900">john@example.com</span>
      </div>
      <div className="flex justify-between">
        <span className="text-gray-500">Class:</span>
        <span className="text-gray-900">Class 10A</span>
      </div>
    </div>
    <div className="mt-4 flex gap-2">
      <button className="flex-1 px-3 py-2 text-sm font-medium text-primary-600 border border-primary-600 rounded-md">
        View
      </button>
      <button className="flex-1 px-3 py-2 text-sm font-medium text-white bg-primary-600 rounded-md">
        Edit
      </button>
    </div>
  </div>
</div>
```

### 3.2 Attendance Grid

**Layout Structure**
```tsx
<div className="bg-white rounded-lg shadow-md p-6">
  {/* Header */}
  <div className="flex items-center justify-between mb-6">
    <div>
      <h2 className="text-lg font-bold text-gray-900">Mark Attendance</h2>
      <p className="text-sm text-gray-600">Class 10A - Mathematics</p>
    </div>
    <div className="flex items-center gap-2">
      <input 
        type="date" 
        className="px-3 py-2 border border-gray-300 rounded-md text-sm"
        value={today}
      />
      <button className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md">
        Save Attendance
      </button>
    </div>
  </div>

  {/* Bulk Actions */}
  <div className="mb-4 flex flex-wrap gap-2">
    <button className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200">
      Mark All Present
    </button>
    <button className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200">
      Mark All Absent
    </button>
  </div>

  {/* Student Grid */}
  <div className="space-y-2">
    {students.map(student => (
      <div key={student.id} className="flex items-center justify-between p-3 border border-gray-200 rounded-md hover:bg-gray-50">
        <div className="flex items-center gap-3">
          <img src={student.photo} alt="" className="w-10 h-10 rounded-full" />
          <div>
            <div className="text-sm font-medium text-gray-900">{student.name}</div>
            <div className="text-xs text-gray-500">Roll: {student.rollNumber}</div>
          </div>
        </div>

        {/* Status Buttons */}
        <div className="flex gap-2">
          <button 
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors
                       ${status === 'present' 
                         ? 'bg-green-600 text-white' 
                         : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
          >
            Present
          </button>
          <button 
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors
                       ${status === 'absent' 
                         ? 'bg-red-600 text-white' 
                         : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
          >
            Absent
          </button>
          <button 
            className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors
                       ${status === 'late' 
                         ? 'bg-yellow-600 text-white' 
                         : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
          >
            Late
          </button>
        </div>
      </div>
    ))}
  </div>

  {/* Offline Indicator */}
  <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-md flex items-center gap-2">
    <WifiOffIcon className="w-5 h-5 text-yellow-600" />
    <span className="text-sm text-yellow-800">
      Offline mode: 3 records pending sync
    </span>
    <button className="ml-auto text-sm font-medium text-yellow-800 hover:underline">
      Sync Now
    </button>
  </div>
</div>
```

### 3.3 Grade Entry Spreadsheet

**Layout Structure**
```tsx
<div className="bg-white rounded-lg shadow-md">
  {/* Header */}
  <div className="p-6 border-b border-gray-200">
    <div className="flex items-center justify-between">
      <div>
        <h2 className="text-lg font-bold text-gray-900">Grade Entry</h2>
        <p className="text-sm text-gray-600">Midterm Exam - Mathematics</p>
      </div>
      <div className="flex gap-2">
        <button className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-md">
          Import CSV
        </button>
        <button className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md">
          Save Grades
        </button>
      </div>
    </div>
  </div>

  {/* Spreadsheet */}
  <div className="overflow-x-auto">
    <table className="w-full border-collapse">
      <thead className="bg-gray-50 sticky top-0">
        <tr>
          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase border-b border-r border-gray-200">
            Student
          </th>
          <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase border-b border-r border-gray-200">
            Score (0-100)
          </th>
          <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase border-b border-r border-gray-200">
            Grade
          </th>
          <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase border-b border-gray-200">
            Status
          </th>
        </tr>
      </thead>
      <tbody>
        <tr className="hover:bg-gray-50">
          <td className="px-4 py-3 border-b border-r border-gray-200">
            <div className="flex items-center gap-2">
              <img src="..." alt="" className="w-8 h-8 rounded-full" />
              <span className="text-sm font-medium text-gray-900">John Doe</span>
            </div>
          </td>
          <td className="px-4 py-3 border-b border-r border-gray-200">
            <input 
              type="number"
              min="0"
              max="100"
              className="w-full px-2 py-1 text-center border border-gray-300 rounded focus:ring-2 focus:ring-primary-500"
              value={85}
            />
          </td>
          <td className="px-4 py-3 text-center border-b border-r border-gray-200">
            <span className="text-sm font-medium text-gray-900">A</span>
          </td>
          <td className="px-4 py-3 text-center border-b border-gray-200">
            <span className="px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800">
              Saved
            </span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>

  {/* Footer Stats */}
  <div className="p-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between text-sm">
    <div className="flex gap-6">
      <div>
        <span className="text-gray-500">Average:</span>
        <span className="ml-2 font-medium text-gray-900">78.5</span>
      </div>
      <div>
        <span className="text-gray-500">Highest:</span>
        <span className="ml-2 font-medium text-gray-900">95</span>
      </div>
      <div>
        <span className="text-gray-500">Lowest:</span>
        <span className="ml-2 font-medium text-gray-900">45</span>
      </div>
    </div>
    <div className="text-gray-600">
      25 of 30 students graded
    </div>
  </div>
</div>
```

### 3.4 Dashboard Stats Cards

**Layout Structure**
```tsx
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
  {/* Stat Card */}
  <div className="bg-white rounded-lg shadow-md p-6">
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm font-medium text-gray-600">Total Students</p>
        <p className="mt-2 text-3xl font-bold text-gray-900">1,234</p>
        <p className="mt-2 text-sm text-green-600 flex items-center gap-1">
          <ArrowUpIcon className="w-4 h-4" />
          <span>12% from last month</span>
        </p>
      </div>
      <div className="p-3 bg-primary-50 rounded-lg">
        <UsersIcon className="w-8 h-8 text-primary-600" />
      </div>
    </div>
  </div>

  {/* More stat cards... */}
</div>
```

### 3.5 Form Layouts (Multi-Step)

**Layout Structure**
```tsx
<div className="bg-white rounded-lg shadow-md">
  {/* Progress Steps */}
  <div className="px-6 py-4 border-b border-gray-200">
    <nav aria-label="Progress">
      <ol className="flex items-center justify-between">
        <li className="flex items-center">
          <span className="flex items-center justify-center w-8 h-8 rounded-full bg-primary-600 text-white text-sm font-medium">
            1
          </span>
          <span className="ml-2 text-sm font-medium text-gray-900">Personal Info</span>
        </li>
        <div className="flex-1 h-0.5 bg-gray-200 mx-4"></div>
        <li className="flex items-center">
          <span className="flex items-center justify-center w-8 h-8 rounded-full bg-gray-200 text-gray-600 text-sm font-medium">
            2
          </span>
          <span className="ml-2 text-sm font-medium text-gray-600">Contact</span>
        </li>
        <div className="flex-1 h-0.5 bg-gray-200 mx-4"></div>
        <li className="flex items-center">
          <span className="flex items-center justify-center w-8 h-8 rounded-full bg-gray-200 text-gray-600 text-sm font-medium">
            3
          </span>
          <span className="ml-2 text-sm font-medium text-gray-600">Enrollment</span>
        </li>
      </ol>
    </nav>
  </div>

  {/* Form Content */}
  <div className="p-6">
    <form className="space-y-6">
      {/* Form fields */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label htmlFor="firstName" className="block text-sm font-medium text-gray-700 mb-1">
            First Name <span className="text-red-500">*</span>
          </label>
          <input 
            type="text"
            id="firstName"
            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm
                       focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
        <div>
          <label htmlFor="lastName" className="block text-sm font-medium text-gray-700 mb-1">
            Last Name <span className="text-red-500">*</span>
          </label>
          <input 
            type="text"
            id="lastName"
            className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm
                       focus:outline-none focus:ring-2 focus:ring-primary-500"
          />
        </div>
      </div>
    </form>
  </div>

  {/* Footer Actions */}
  <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
    <button className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50">
      Back
    </button>
    <button className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700">
      Next Step
    </button>
  </div>
</div>
```

---

## 4. Component Library

### 4.1 Buttons

**Primary Button**
```tsx
<button className="px-4 py-2.5 text-sm font-medium text-white bg-primary-600 rounded-md shadow-sm
                   hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500
                   disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors">
  Button Text
</button>
```

**Secondary Button**
```tsx
<button className="px-4 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md
                   hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500
                   disabled:bg-gray-100 disabled:cursor-not-allowed transition-colors">
  Button Text
</button>
```

**Danger Button**
```tsx
<button className="px-4 py-2.5 text-sm font-medium text-white bg-red-600 rounded-md shadow-sm
                   hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-red-500
                   disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors">
  Delete
</button>
```

**Icon Button**
```tsx
<button className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md
                   focus:outline-none focus:ring-2 focus:ring-primary-500"
        aria-label="Edit">
  <PencilIcon className="w-5 h-5" />
</button>
```

### 4.2 Form Inputs

**Text Input**
```tsx
<div>
  <label htmlFor="input-id" className="block text-sm font-medium text-gray-700 mb-1">
    Label Text <span className="text-red-500">*</span>
  </label>
  <input 
    type="text"
    id="input-id"
    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900
               placeholder-gray-400 bg-white
               focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent
               disabled:bg-gray-100 disabled:cursor-not-allowed
               aria-[invalid=true]:border-red-500"
    placeholder="Enter text..."
    aria-required="true"
    aria-invalid="false"
  />
  {/* Error message */}
  <p className="mt-1 text-sm text-red-600" role="alert">
    Error message here
  </p>
</div>
```

**Select Dropdown**
```tsx
<select className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 bg-white
                   focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent
                   disabled:bg-gray-100 disabled:cursor-not-allowed">
  <option value="">Select an option</option>
  <option value="1">Option 1</option>
  <option value="2">Option 2</option>
</select>
```

**Checkbox**
```tsx
<div className="flex items-center">
  <input 
    type="checkbox"
    id="checkbox-id"
    className="h-4 w-4 text-primary-600 border-gray-300 rounded
               focus:ring-primary-500 cursor-pointer"
  />
  <label htmlFor="checkbox-id" className="ml-2 text-sm text-gray-900 cursor-pointer">
    Checkbox label
  </label>
</div>
```

**Radio Button**
```tsx
<div className="flex items-center">
  <input 
    type="radio"
    id="radio-id"
    name="radio-group"
    className="h-4 w-4 text-primary-600 border-gray-300
               focus:ring-primary-500 cursor-pointer"
  />
  <label htmlFor="radio-id" className="ml-2 text-sm text-gray-900 cursor-pointer">
    Radio label
  </label>
</div>
```

**Textarea**
```tsx
<textarea 
  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900
             placeholder-gray-400 bg-white resize-vertical
             focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
  rows={4}
  placeholder="Enter description..."
></textarea>
```

### 4.3 Badges & Status Indicators

**Status Badge**
```tsx
{/* Success */}
<span className="px-2 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800">
  Active
</span>

{/* Error */}
<span className="px-2 py-1 text-xs font-medium rounded-full bg-red-100 text-red-800">
  Inactive
</span>

{/* Warning */}
<span className="px-2 py-1 text-xs font-medium rounded-full bg-yellow-100 text-yellow-800">
  Pending
</span>

{/* Info */}
<span className="px-2 py-1 text-xs font-medium rounded-full bg-blue-100 text-blue-800">
  Draft
</span>

{/* Neutral */}
<span className="px-2 py-1 text-xs font-medium rounded-full bg-gray-100 text-gray-800">
  Archived
</span>
```

**Notification Badge**
```tsx
<div className="relative">
  <BellIcon className="w-6 h-6 text-gray-600" />
  <span className="absolute -top-1 -right-1 flex items-center justify-center w-5 h-5 text-xs font-medium text-white bg-red-600 rounded-full">
    3
  </span>
</div>
```

### 4.4 Alerts & Messages

**Info Alert**
```tsx
<div className="p-4 bg-blue-50 border border-blue-200 rounded-md flex items-start gap-3" role="alert">
  <InformationCircleIcon className="w-5 h-5 text-blue-600 flex-shrink-0" />
  <div className="flex-1">
    <p className="text-sm font-medium text-blue-900">Information</p>
    <p className="mt-1 text-sm text-blue-800">This is an informational message.</p>
  </div>
  <button className="text-blue-600 hover:text-blue-800" aria-label="Dismiss">
    <XMarkIcon className="w-5 h-5" />
  </button>
</div>
```

**Success Alert**
```tsx
<div className="p-4 bg-green-50 border border-green-200 rounded-md flex items-start gap-3" role="alert">
  <CheckCircleIcon className="w-5 h-5 text-green-600 flex-shrink-0" />
  <div className="flex-1">
    <p className="text-sm font-medium text-green-900">Success</p>
    <p className="mt-1 text-sm text-green-800">Operation completed successfully.</p>
  </div>
</div>
```

**Error Alert**
```tsx
<div className="p-4 bg-red-50 border border-red-200 rounded-md flex items-start gap-3" role="alert">
  <ExclamationCircleIcon className="w-5 h-5 text-red-600 flex-shrink-0" />
  <div className="flex-1">
    <p className="text-sm font-medium text-red-900">Error</p>
    <p className="mt-1 text-sm text-red-800">An error occurred. Please try again.</p>
  </div>
</div>
```

**Warning Alert**
```tsx
<div className="p-4 bg-yellow-50 border border-yellow-200 rounded-md flex items-start gap-3" role="alert">
  <ExclamationTriangleIcon className="w-5 h-5 text-yellow-600 flex-shrink-0" />
  <div className="flex-1">
    <p className="text-sm font-medium text-yellow-900">Warning</p>
    <p className="mt-1 text-sm text-yellow-800">Please review before proceeding.</p>
  </div>
</div>
```

### 4.5 Modals

**Modal Structure**
```tsx
{/* Backdrop */}
<div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
     onClick={onClose}
     role="dialog"
     aria-modal="true"
     aria-labelledby="modal-title">
  
  {/* Modal */}
  <div className="bg-white rounded-lg shadow-xl max-w-md w-full"
       onClick={(e) => e.stopPropagation()}>
    
    {/* Header */}
    <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
      <h2 id="modal-title" className="text-lg font-bold text-gray-900">
        Modal Title
      </h2>
      <button 
        onClick={onClose}
        className="text-gray-400 hover:text-gray-600"
        aria-label="Close modal">
        <XMarkIcon className="w-6 h-6" />
      </button>
    </div>

    {/* Body */}
    <div className="px-6 py-4">
      <p className="text-sm text-gray-600">
        Modal content goes here...
      </p>
    </div>

    {/* Footer */}
    <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2">
      <button className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50">
        Cancel
      </button>
      <button className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700">
        Confirm
      </button>
    </div>
  </div>
</div>
```

### 4.6 Loading States

**Spinner (from LoadingIndicator.tsx)**
```tsx
<div className="flex items-center justify-center">
  <div className="w-6 h-6 border-2 border-primary-600 border-t-transparent rounded-full animate-spin"
       role="status"
       aria-label="Loading">
    <span className="sr-only">Loading...</span>
  </div>
</div>
```

**Skeleton Loader**
```tsx
<div className="animate-pulse space-y-4">
  <div className="h-4 bg-gray-200 rounded w-3/4"></div>
  <div className="h-4 bg-gray-200 rounded w-1/2"></div>
  <div className="h-4 bg-gray-200 rounded w-5/6"></div>
</div>
```

**Table Skeleton**
```tsx
<div className="animate-pulse">
  <div className="h-10 bg-gray-200 rounded mb-2"></div>
  <div className="h-10 bg-gray-100 rounded mb-2"></div>
  <div className="h-10 bg-gray-100 rounded mb-2"></div>
  <div className="h-10 bg-gray-100 rounded"></div>
</div>
```

### 4.7 Toast Notifications (from Toast.tsx)

**Toast Component** - Already implemented, follows the pattern:
- Fixed position: `top-4 left-1/2 transform -translate-x-1/2`
- Animation: `animate-slide-down` (0.3s ease-out)
- Types: error, success, info, warning
- Auto-dismiss: 5 seconds default
- Optional action button

### 4.8 Empty States

**Empty State**
```tsx
<div className="text-center py-12">
  <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-gray-100 mb-4">
    <InboxIcon className="w-8 h-8 text-gray-400" />
  </div>
  <h3 className="text-lg font-medium text-gray-900 mb-2">No students found</h3>
  <p className="text-sm text-gray-600 mb-6">
    Get started by adding your first student.
  </p>
  <button className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md hover:bg-primary-700">
    Add Student
  </button>
</div>
```

---

## 5. Responsive Behavior

### 5.1 Breakpoint Strategy

**Tailwind Breakpoints**
```css
sm:  640px   /* Small tablets */
md:  768px   /* Tablets */
lg:  1024px  /* Desktops */
xl:  1280px  /* Large desktops */
2xl: 1536px  /* Extra large screens */
```

**Usage Pattern**
- Mobile-first approach (default styles for mobile)
- Progressive enhancement with `md:` and `lg:` prefixes
- Key breakpoint: `lg:1024px` for sidebar visibility

### 5.2 Layout Adaptations

**Grid Columns**
```tsx
{/* 1 column mobile, 2 tablet, 4 desktop */}
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
  {/* Cards */}
</div>

{/* 1 column mobile, 2 desktop */}
<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
  {/* Form fields */}
</div>
```

**Flex Direction**
```tsx
{/* Stack on mobile, row on desktop */}
<div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
  {/* Content */}
</div>
```

**Visibility**
```tsx
{/* Hide on mobile, show on desktop */}
<div className="hidden lg:block">
  {/* Desktop-only content */}
</div>

{/* Show on mobile, hide on desktop */}
<div className="lg:hidden">
  {/* Mobile-only content */}
</div>
```

### 5.3 Touch Targets

**Minimum Size: 44x44px (WCAG AA)**
```tsx
{/* Button with proper touch target */}
<button className="min-h-[44px] min-w-[44px] px-4 py-2">
  Button
</button>

{/* Link with proper touch target */}
<a href="/" className="inline-flex items-center min-h-[44px] px-2 py-2">
  Link Text
</a>
```

---

## 6. Accessibility Patterns

### 6.1 ARIA Attributes

**Landmarks**
```tsx
<header role="banner">
<nav role="navigation" aria-label="Main navigation">
<main role="main" aria-label="Main content">
<footer role="contentinfo">
```

**Live Regions**
```tsx
{/* Polite announcements */}
<div role="alert" aria-live="polite" aria-atomic="true">
  Success message
</div>

{/* Assertive announcements (errors) */}
<div role="alert" aria-live="assertive" aria-atomic="true">
  Error message
</div>
```

**Form Accessibility**
```tsx
<input 
  aria-label="Email address"
  aria-required="true"
  aria-invalid={hasError}
  aria-describedby={hasError ? "email-error" : undefined}
/>
{hasError && (
  <p id="email-error" role="alert">Error message</p>
)}
```

### 6.2 Keyboard Navigation

**Focus Management**
- All interactive elements must be keyboard accessible
- Logical tab order (top to bottom, left to right)
- Focus trap in modals
- Skip links for main content

**Focus Indicators**
```tsx
focus:outline-none 
focus:ring-2 
focus:ring-primary-500 
focus:ring-offset-2
```

### 6.3 Screen Reader Support

**Hidden Text**
```tsx
<span className="sr-only">Screen reader only text</span>
```

**Icon Labels**
```tsx
<button aria-label="Close modal">
  <XMarkIcon className="w-6 h-6" aria-hidden="true" />
</button>
```

**Image Alt Text**
```tsx
<img src="..." alt="Descriptive text" />
{/* Decorative images */}
<img src="..." alt="" aria-hidden="true" />
```

---

## 7. App Architecture

### 7.1 Architecture Diagram

```mermaid
graph TB
    subgraph "Browser"
        A[App.tsx<br/>Root Component]
        A --> B[AuthProvider<br/>Authentication Context]
        A --> C[ToastProvider<br/>Notification Context]
        A --> D[React Router<br/>Routing]
        
        D --> E[Public Routes]
        D --> F[Protected Routes]
        
        E --> G[LoginPage]
        E --> H[ForgotPasswordPage]
        E --> I[MFAPage]
        E --> J[SSOCallbackPage]
        
        F --> K[DashboardLayout<br/>Shell with Sidebar + Header]
        
        K --> L[Dashboard]
        K --> M[Students Module]
        K --> N[Attendance Module]
        K --> O[Grades Module]
        K --> P[Scheduling Module]
        K --> Q[Teachers Module]
        K --> R[Classes Module]
        K --> S[Reports Module]
        K --> T[Settings Module]
        
        M --> M1[StudentList]
        M --> M2[StudentDetail]
        M --> M3[StudentForm]
        
        N --> N1[AttendanceGrid]
        N --> N2[AttendanceReports]
        
        O --> O1[GradeEntry]
        O --> O2[GradeReports]
        
        subgraph "State Management"
            U[React Query<br/>Server State]
            V[Zustand<br/>Client State]
            W[IndexedDB<br/>Offline Storage]
        end
        
        subgraph "API Layer"
            X[Axios Client<br/>HTTP Requests]
            Y[Auth Interceptor]
            Z[Error Interceptor]
        end
        
        M --> U
        N --> U
        O --> U
        
        U --> X
        X --> Y
        X --> Z
        
        N --> W
    end
    
    subgraph "Backend API"
        API[REST API<br/>Node.js/Express]
    end
    
    X --> API
    
    style A fill:#4F46E5,color:#fff
    style K fill:#4F46E5,color:#fff
    style U fill:#10B981,color:#fff
    style X fill:#F59E0B,color:#fff
    style API fill:#EF4444,color:#fff
```

### 7.2 Folder Structure

```
client/src/
├── features/
│   ├── auth/
│   │   ├── components/
│   │   │   ├── LoginForm.tsx
│   │   │   ├── PasswordInput.tsx
│   │   │   ├── TenantSelector.tsx
│   │   │   └── SSOButtons.tsx
│   │   ├── pages/
│   │   │   ├── LoginPage.tsx
│   │   │   ├── ForgotPasswordPage.tsx
│   │   │   └── MFAPage.tsx
│   │   ├── hooks/
│   │   │   └── useAuth.ts
│   │   ├── context/
│   │   │   └── AuthContext.tsx
│   │   ├── services/
│   │   │   └── authService.ts
│   │   └── utils/
│   │       └── validationSchemas.ts
│   ├── dashboard/
│   │   ├── components/
│   │   │   ├── DashboardLayout.tsx
│   │   │   ├── Sidebar.tsx
│   │   │   ├── Header.tsx
│   │   │   └── StatsCard.tsx
│   │   └── pages/
│   │       └── DashboardPage.tsx
│   ├── students/
│   │   ├── components/
│   │   │   ├── StudentTable.tsx
│   │   │   ├── StudentCard.tsx
│   │   │   └── StudentForm.tsx
│   │   ├── pages/
│   │   │   ├── StudentListPage.tsx
│   │   │   └── StudentDetailPage.tsx
│   │   └── services/
│   │       └── studentService.ts
│   ├── attendance/
│   ├── grades/
│   └── ...
├── shared/
│   ├── components/
│   │   ├── ErrorDisplay.tsx
│   │   ├── LoadingIndicator.tsx
│   │   ├── Toast.tsx
│   │   └── Footer.tsx
│   ├── context/
│   │   └── ToastContext.tsx
│   ├── hooks/
│   │   ├── useToast.ts
│   │   └── useOffline.ts
│   └── utils/
│       └── apiClient.ts
├── config/
│   └── apiClient.ts
├── App.tsx
├── main.tsx
└── index.css
```

### 7.3 Data Flow

**Authentication Flow**
```
1. User enters credentials in LoginForm
2. LoginForm calls useAuth hook
3. useAuth calls authService.login()
4. authService makes API call via Axios
5. Response interceptor stores tokens
6. AuthContext updates user state
7. Router redirects to dashboard
8. Protected routes check auth state
```

**Data Fetching Flow (React Query)**
```
1. Component mounts
2. useQuery hook triggers fetch
3. React Query checks cache
4. If stale, makes API call
5. Updates cache with response
6. Component re-renders with data
7. Background refetch on window focus
```

**Offline Sync Flow (Attendance)**
```
1. User marks attendance offline
2. Data saved to IndexedDB
3. Sync indicator shows pending count
4. Network reconnects
5. useOfflineSync hook detects online
6. Queued records sent to API
7. Conflicts resolved (last-write-wins)
8. IndexedDB cleared on success
```

### 7.4 Route Structure

```tsx
<Routes>
  {/* Public Routes */}
  <Route path="/login" element={<LoginPage />} />
  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
  <Route path="/mfa" element={<MFAPage />} />
  <Route path="/sso/callback" element={<SSOCallbackPage />} />
  
  {/* Protected Routes */}
  <Route element={<ProtectedRoute />}>
    <Route element={<DashboardLayout />}>
      <Route path="/dashboard" element={<DashboardPage />} />
      
      {/* Students */}
      <Route path="/students" element={<StudentListPage />} />
      <Route path="/students/:id" element={<StudentDetailPage />} />
      <Route path="/students/new" element={<StudentFormPage />} />
      
      {/* Attendance */}
      <Route path="/attendance" element={<AttendanceGridPage />} />
      <Route path="/attendance/reports" element={<AttendanceReportsPage />} />
      
      {/* Grades */}
      <Route path="/grades" element={<GradeEntryPage />} />
      <Route path="/grades/reports" element={<GradeReportsPage />} />
      
      {/* More routes... */}
    </Route>
  </Route>
</Routes>
```

---

## Appendix A: Design Tokens Reference

### Color Variables (CSS Custom Properties)

```css
:root {
  /* Primary */
  --color-primary-50: #EEF2FF;
  --color-primary-600: #4F46E5;
  --color-primary-700: #4338CA;
  
  /* Semantic */
  --color-success: #16A34A;
  --color-error: #DC2626;
  --color-warning: #CA8A04;
  --color-info: #2563EB;
  
  /* Neutral */
  --color-gray-50: #F9FAFB;
  --color-gray-600: #4B5563;
  --color-gray-900: #111827;
  
  /* Spacing */
  --spacing-xs: 0.25rem;  /* 4px */
  --spacing-sm: 0.5rem;   /* 8px */
  --spacing-md: 1rem;     /* 16px */
  --spacing-lg: 1.5rem;   /* 24px */
  --spacing-xl: 2rem;     /* 32px */
  
  /* Border Radius */
  --radius-sm: 0.25rem;   /* 4px */
  --radius-md: 0.375rem;  /* 6px */
  --radius-lg: 0.5rem;    /* 8px */
  
  /* Shadows */
  --shadow-sm: 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --shadow-md: 0 4px 6px -1px rgb(0 0 0 / 0.1);
  --shadow-lg: 0 10px 15px -3px rgb(0 0 0 / 0.1);
}
```

---

## Appendix B: Component Checklist

When implementing any component, ensure:

- [ ] Follows color palette from tailwind.config.js
- [ ] Uses correct spacing (p-4, p-6, p-8, space-y-4, gap-2, etc.)
- [ ] Applies proper border-radius (rounded-md for inputs/buttons, rounded-lg for cards)
- [ ] Includes shadow-md for cards, shadow-sm for subtle elevation
- [ ] Has focus states (focus:ring-2 focus:ring-primary-500)
- [ ] Supports disabled states (disabled:bg-gray-100 disabled:cursor-not-allowed)
- [ ] Includes proper ARIA attributes (aria-label, aria-required, aria-invalid)
- [ ] Has screen reader text where needed (sr-only)
- [ ] Meets 44x44px touch target minimum
- [ ] Responsive on mobile (hidden lg:block, flex-col md:flex-row)
- [ ] Uses semantic HTML (header, nav, main, footer)
- [ ] Includes loading states (skeleton or spinner)
- [ ] Shows error states (red-600 text, red-500 border)
- [ ] Has proper keyboard navigation
- [ ] Matches Login page aesthetic

---

## Document Approval

**Status:** Draft - Awaiting User Approval

**Next Steps After Approval:**
1. Create design.md with technical architecture
2. Generate tasks.md with implementation plan
3. Begin component development

**Questions for User:**
1. Any modifications to the color palette?
2. Any additional UI patterns needed?
3. Preference for icon library (Heroicons already in use)?
4. Any specific animation requirements beyond slide-down?

---

**End of UI Master Plan**
