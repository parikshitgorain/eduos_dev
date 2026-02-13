# 🧪 Frontend Testing Guide - EduOS Platform

## 🚀 Quick Start

### 1. Start the Development Server

```bash
cd client
npm run dev
```

The app will be available at: **http://localhost:5173/**

### 2. Test the Diagnostic Page FIRST ⭐

**IMPORTANT**: Before testing other pages, visit the diagnostic page:

**http://localhost:5173/diagnostic**

This page will verify:
- ✅ React is rendering correctly
- ✅ Routing is working
- ✅ Tailwind CSS is loaded
- ✅ TypeScript is compiled
- ✅ Vite dev server is running
- 🔓 Authentication bypass is enabled
- 📋 Links to all available pages

**If the diagnostic page is blank**, there's a fundamental issue with the build/dev server.
**If the diagnostic page works**, you can proceed to test other pages.

### 3. Access the Application

**Authentication is BYPASSED for testing!**

You can directly access any page without logging in:

- **🔍 Diagnostic** (START HERE): http://localhost:5173/diagnostic
- **Dashboard**: http://localhost:5173/dashboard
- **Students**: http://localhost:5173/students
- **Attendance**: http://localhost:5173/attendance
- **Grades**: http://localhost:5173/grades
- **Schedule**: http://localhost:5173/schedule
- **Teachers**: http://localhost:5173/teachers
- **Classes**: http://localhost:5173/classes
- **Reports**: http://localhost:5173/reports
- **Settings**: http://localhost:5173/settings

---

## 🔍 Troubleshooting Blank Pages

### FIRST: Test the Diagnostic Page

**Visit**: http://localhost:5173/diagnostic

This is your first stop for troubleshooting. The diagnostic page will tell you:
- ✅ If React is rendering
- ✅ If routing is working
- ✅ If Tailwind CSS is loaded
- ✅ If the build is successful
- ✅ Current environment info
- 📋 Links to test all other pages

**Result Analysis**:
- **Diagnostic page works** → Issue is with specific pages (continue below)
- **Diagnostic page is blank** → Fundamental build/server issue (see Step 3)

### Issue: Pages Show Blank/White Screen

**Possible Causes:**

1. **JavaScript Errors** - Check browser console (F12)
2. **Missing Dependencies** - Run `npm install`
3. **Build Errors** - Check terminal for Vite errors
4. **Translation Keys Missing** - i18n not initialized
5. **Component Errors** - Specific page component failing

### Solution Steps:

#### Step 1: Check Browser Console (MOST IMPORTANT)
```
1. Open browser (Chrome/Firefox)
2. Press F12 to open DevTools
3. Go to Console tab
4. Look for red error messages
5. Copy the error message for debugging
```

**Common Console Errors**:
- `Cannot find module` → Missing import or file
- `undefined is not a function` → Component error
- `Failed to fetch` → Network/API error
- `i18n` errors → Translation issue
- `Uncaught TypeError` → JavaScript error

#### Step 2: Check Dev Server Terminal
```bash
# Look for errors in the terminal where you ran npm run dev
# Common errors:
# - Module not found
# - Syntax errors
# - Import errors
# - TypeScript errors
```

#### Step 3: Clear Cache and Restart
```bash
# Stop dev server (Ctrl+C)
cd client

# Clear node_modules and reinstall
rm -rf node_modules
npm install

# Clear Vite cache
rm -rf node_modules/.vite

# Restart dev server
npm run dev
```

#### Step 4: Check Translation Files
```bash
# Verify translation files exist
ls -la client/src/locales/en/

# Should see:
# - common.json
# - auth.json
# - students.json
# - etc.
```

---

## 🎯 Testing Each Module

### Phase 1: Foundation (✅ Complete)

#### Dashboard
- **URL**: http://localhost:5173/dashboard
- **What to Test**:
  - ✅ Sidebar navigation visible
  - ✅ Header with user profile
  - ✅ Quick stats cards
  - ✅ Responsive layout (resize browser)
  - ✅ Language switcher works

#### Sidebar Navigation
- **What to Test**:
  - ✅ Click each menu item
  - ✅ Active item highlighted
  - ✅ Icons display correctly
  - ✅ Mobile: Hamburger menu works
  - ✅ Keyboard navigation (Tab key)

#### Header
- **What to Test**:
  - ✅ User profile dropdown
  - ✅ Language switcher
  - ✅ Offline indicator (go offline to test)
  - ✅ Notifications icon

### Phase 2: Core Data Modules (✅ Complete)

#### Students Module
- **URL**: http://localhost:5173/students
- **What to Test**:
  - ✅ Student list displays
  - ✅ Search functionality
  - ✅ Filters work (class, status, date)
  - ✅ Pagination works
  - ✅ Add student button
  - ✅ Student card/table view toggle
  - ✅ Click student to view details

#### Teachers Module
- **URL**: http://localhost:5173/teachers
- **What to Test**:
  - ✅ Teacher list displays
  - ✅ Search and filters
  - ✅ Teacher profile view
  - ✅ Assigned classes display

#### Classes Module
- **URL**: http://localhost:5173/classes
- **What to Test**:
  - ✅ Class list displays
  - ✅ Enrollment counts
  - ✅ Class roster view
  - ✅ Class schedule view

### Phase 3: Offline Engine (✅ Complete)

#### Attendance Module
- **URL**: http://localhost:5173/attendance
- **What to Test**:
  - ✅ Attendance grid displays
  - ✅ Mark attendance (present/absent/late/excused)
  - ✅ Bulk mark all students
  - ✅ Calendar view
  - ✅ **Offline Mode**:
    1. Open DevTools (F12)
    2. Go to Network tab
    3. Check "Offline" checkbox
    4. Mark attendance
    5. Check "Pending sync" indicator
    6. Uncheck "Offline"
    7. Click "Sync Now"
    8. Verify sync completes
  - ✅ Conflict resolution UI
  - ✅ Sync status indicator

---

## 🧪 Testing Offline Functionality

### Test Scenario 1: Mark Attendance Offline

```
1. Go to http://localhost:5173/attendance
2. Open DevTools (F12) → Network tab
3. Check "Offline" checkbox
4. Mark attendance for several students
5. Verify:
   - ✅ Attendance marked successfully
   - ✅ "Offline" badge shows in header
   - ✅ "X pending records" shows
   - ✅ Data stored in IndexedDB
6. Uncheck "Offline" checkbox
7. Click "Sync Now" button
8. Verify:
   - ✅ Sync progress shows
   - ✅ "All synced" message appears
   - ✅ Pending count = 0
```

### Test Scenario 2: Conflict Resolution

```
1. Mark attendance offline
2. Simulate server conflict (modify same record on server)
3. Go online and sync
4. Verify:
   - ✅ Conflict detected
   - ✅ Conflict resolution UI shows
   - ✅ Side-by-side comparison visible
   - ✅ Can choose local or server version
   - ✅ Conflict resolved after selection
```

### Test Scenario 3: Queue Management

```
1. Go offline
2. Mark attendance for multiple sessions
3. Check sync queue:
   - ✅ All records queued
   - ✅ Chronological order
   - ✅ Pending count accurate
4. Go online
5. Sync all records
6. Verify:
   - ✅ All records synced
   - ✅ Queue cleared
   - ✅ No errors
```

---

## 🎨 Testing Responsive Design

### Desktop (>1024px)
```
1. Resize browser to full width
2. Verify:
   - ✅ Sidebar always visible
   - ✅ Content uses full width
   - ✅ Tables display all columns
   - ✅ No horizontal scrolling
```

### Tablet (768px - 1024px)
```
1. Resize browser to ~900px width
2. Verify:
   - ✅ Sidebar collapsible
   - ✅ Content adapts
   - ✅ Touch-friendly buttons
```

### Mobile (<768px)
```
1. Resize browser to ~375px width (iPhone size)
2. Verify:
   - ✅ Hamburger menu appears
   - ✅ Sidebar hidden by default
   - ✅ Cards stack vertically
   - ✅ Tables scroll horizontally
   - ✅ Touch targets ≥ 44x44px
   - ✅ No content cut off
```

---

## ♿ Testing Accessibility

### Keyboard Navigation
```
1. Use only keyboard (no mouse)
2. Press Tab to navigate
3. Verify:
   - ✅ Focus visible on all elements
   - ✅ Logical tab order
   - ✅ Can access all features
   - ✅ Enter/Space activates buttons
   - ✅ Escape closes modals
```

### Screen Reader Testing
```
1. Enable screen reader:
   - Windows: NVDA (free)
   - Mac: VoiceOver (Cmd+F5)
2. Navigate the app
3. Verify:
   - ✅ All content announced
   - ✅ Button labels clear
   - ✅ Form labels associated
   - ✅ Error messages announced
   - ✅ Loading states announced
```

### Color Contrast
```
1. Check text readability
2. Verify:
   - ✅ Normal text: 4.5:1 ratio
   - ✅ Large text: 3:1 ratio
   - ✅ Buttons have clear labels
   - ✅ Icons have text alternatives
```

---

## 🌍 Testing Internationalization

### Language Switching
```
1. Go to any page
2. Click language switcher in header
3. Select different language (Hindi, Bengali, etc.)
4. Verify:
   - ✅ All UI text updates
   - ✅ No layout breaks
   - ✅ No missing translations
   - ✅ Language persists on refresh
```

### Currency Formatting
```
1. Go to pages with money (Reports, Payments)
2. Verify:
   - ✅ Indian Rupee symbol (₹)
   - ✅ Lakh/Crore notation
   - ✅ Example: ₹1,00,000 (1 Lakh)
```

### Date Formatting
```
1. Check dates throughout app
2. Verify:
   - ✅ DD/MM/YYYY format
   - ✅ Example: 13/02/2026
```

---

## 🐛 Common Issues and Fixes

### Issue 1: Blank Page on Load

**Symptoms**: White screen, no content

**Fix**:
```bash
# Check browser console for errors
# Common fix: Clear cache
cd client
rm -rf node_modules/.vite
npm run dev
```

### Issue 2: "Module not found" Error

**Symptoms**: Import errors in console

**Fix**:
```bash
cd client
npm install
npm run dev
```

### Issue 3: Translations Not Working

**Symptoms**: Keys like "nav.dashboard" showing instead of text

**Fix**:
```bash
# Check if translation files exist
ls client/src/locales/en/

# If missing, they should be created in Phase 1
# For now, English fallback should work
```

### Issue 4: Offline Mode Not Working

**Symptoms**: Can't mark attendance offline

**Fix**:
```bash
# Check IndexedDB in DevTools
# Application tab → IndexedDB → eduos-db

# Verify tables exist:
# - attendance
# - operations
# - cache
```

### Issue 5: Sidebar Not Showing

**Symptoms**: No navigation menu

**Fix**:
```javascript
// Check UIStore state
// In browser console:
localStorage.getItem('ui-store')

// Should see sidebarOpen: true
```

---

## 📊 Testing Checklist

### Before Testing
- [ ] Dev server running (`npm run dev`)
- [ ] Browser DevTools open (F12)
- [ ] Console tab visible for errors
- [ ] Network tab ready for offline testing

### Phase 1 Tests
- [ ] Dashboard loads
- [ ] Sidebar navigation works
- [ ] Header displays correctly
- [ ] Language switcher works
- [ ] Responsive on mobile/tablet/desktop
- [ ] Keyboard navigation works

### Phase 2 Tests
- [ ] Students list loads
- [ ] Teachers list loads
- [ ] Classes list loads
- [ ] Search and filters work
- [ ] Pagination works
- [ ] Detail pages load

### Phase 3 Tests
- [ ] Attendance grid loads
- [ ] Can mark attendance
- [ ] Offline mode works
- [ ] Sync indicator shows
- [ ] Manual sync works
- [ ] Conflict resolution works
- [ ] Queue management works

### Accessibility Tests
- [ ] Keyboard navigation complete
- [ ] Screen reader compatible
- [ ] Color contrast sufficient
- [ ] Touch targets adequate
- [ ] Focus indicators visible

### Responsive Tests
- [ ] Desktop (>1024px) works
- [ ] Tablet (768-1024px) works
- [ ] Mobile (<768px) works
- [ ] No horizontal scrolling
- [ ] Content readable at all sizes

---

## 🔧 Development Tools

### Browser DevTools (F12)

**Console Tab**:
- View JavaScript errors
- Check log messages
- Test code snippets

**Network Tab**:
- Monitor API calls
- Test offline mode
- Check request/response

**Application Tab**:
- View IndexedDB data
- Check localStorage
- Inspect service workers

**Elements Tab**:
- Inspect HTML structure
- Check CSS styles
- Test responsive design

### React DevTools Extension

Install: https://react.dev/learn/react-developer-tools

**Features**:
- Inspect component tree
- View props and state
- Profile performance
- Debug hooks

---

## 📝 Reporting Issues

When you find a bug, report with:

1. **URL**: Which page?
2. **Steps**: How to reproduce?
3. **Expected**: What should happen?
4. **Actual**: What actually happened?
5. **Console**: Any error messages?
6. **Screenshot**: Visual of the issue

**Example**:
```
URL: http://localhost:5173/students
Steps:
1. Click "Add Student" button
2. Fill form
3. Click "Save"

Expected: Student added to list
Actual: Blank page appears
Console: TypeError: Cannot read property 'name' of undefined
Screenshot: [attach image]
```

---

## ✅ Success Criteria

The frontend is working correctly when:

- ✅ All pages load without errors
- ✅ Navigation works smoothly
- ✅ Offline mode functions properly
- ✅ Responsive on all screen sizes
- ✅ Accessible with keyboard and screen reader
- ✅ Translations work for all languages
- ✅ No console errors
- ✅ Performance is smooth (no lag)

---

## 🚀 Next Steps

After verifying Phase 1-3:

1. **Phase 4**: Grades, Scheduling, Reports modules
2. **Phase 5**: AI features, optimization, polish

---

**Happy Testing!** 🎉

If pages are still blank, check:
1. Browser console for errors
2. Dev server terminal for build errors
3. Network tab for failed requests
4. This guide's troubleshooting section
