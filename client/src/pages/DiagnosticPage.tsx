/**
 * Diagnostic Page
 * Simple page to test if routing and rendering works
 */

export function DiagnosticPage() {
  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-lg shadow-lg p-8">
          <h1 className="text-3xl font-bold text-green-600 mb-4">
            ✅ Frontend is Working!
          </h1>
          
          <div className="space-y-4">
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <h2 className="text-xl font-semibold text-green-800 mb-2">
                System Status
              </h2>
              <ul className="space-y-2 text-green-700">
                <li>✅ React is rendering</li>
                <li>✅ Routing is working</li>
                <li>✅ Tailwind CSS is loaded</li>
                <li>✅ TypeScript is compiled</li>
                <li>✅ Vite dev server is running</li>
              </ul>
            </div>
            
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h2 className="text-xl font-semibold text-blue-800 mb-2">
                Authentication Status
              </h2>
              <p className="text-blue-700">
                🔓 Authentication is BYPASSED for testing
              </p>
              <p className="text-sm text-blue-600 mt-2">
                You can access all pages without logging in
              </p>
            </div>
            
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
              <h2 className="text-xl font-semibold text-purple-800 mb-2">
                Available Pages
              </h2>
              <div className="grid grid-cols-2 gap-2 mt-3">
                <a href="/dashboard" className="text-purple-600 hover:text-purple-800 hover:underline">
                  → Dashboard
                </a>
                <a href="/students" className="text-purple-600 hover:text-purple-800 hover:underline">
                  → Students
                </a>
                <a href="/attendance" className="text-purple-600 hover:text-purple-800 hover:underline">
                  → Attendance
                </a>
                <a href="/grades" className="text-purple-600 hover:text-purple-800 hover:underline">
                  → Grades
                </a>
                <a href="/schedule" className="text-purple-600 hover:text-purple-800 hover:underline">
                  → Schedule
                </a>
                <a href="/teachers" className="text-purple-600 hover:text-purple-800 hover:underline">
                  → Teachers
                </a>
                <a href="/classes" className="text-purple-600 hover:text-purple-800 hover:underline">
                  → Classes
                </a>
                <a href="/reports" className="text-purple-600 hover:text-purple-800 hover:underline">
                  → Reports
                </a>
              </div>
            </div>
            
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <h2 className="text-xl font-semibold text-yellow-800 mb-2">
                Browser Console Check
              </h2>
              <p className="text-yellow-700 mb-2">
                Press F12 to open DevTools and check:
              </p>
              <ul className="space-y-1 text-sm text-yellow-600">
                <li>• Console tab: Look for errors (red text)</li>
                <li>• Network tab: Check if requests are failing</li>
                <li>• Application tab: Check IndexedDB for offline data</li>
              </ul>
            </div>
            
            <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
              <h2 className="text-xl font-semibold text-gray-800 mb-2">
                Environment Info
              </h2>
              <div className="text-sm text-gray-600 space-y-1">
                <p><strong>Node ENV:</strong> {import.meta.env.MODE}</p>
                <p><strong>Dev Mode:</strong> {import.meta.env.DEV ? 'Yes' : 'No'}</p>
                <p><strong>Base URL:</strong> {import.meta.env.BASE_URL}</p>
                <p><strong>Timestamp:</strong> {new Date().toLocaleString()}</p>
              </div>
            </div>
            
            <div className="mt-6 p-4 bg-gradient-to-r from-blue-500 to-purple-600 rounded-lg text-white">
              <h3 className="text-lg font-semibold mb-2">
                🎉 If you see this page, everything is working!
              </h3>
              <p className="text-sm">
                Click any link above to test other pages, or use the sidebar navigation.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
