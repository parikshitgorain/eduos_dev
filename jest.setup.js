/**
 * Jest Setup File
 * 
 * Global test configuration and mocks
 */

// Suppress console.error and console.warn during tests
// This keeps test output clean while still testing error handling
// The actual error handling code still runs and is tested
const originalError = console.error;
const originalWarn = console.warn;

beforeAll(() => {
  console.error = jest.fn();
  console.warn = jest.fn();
});

afterAll(async () => {
  console.error = originalError;
  console.warn = originalWarn;
  
  // Close all database connections
  try {
    const db = require('./src/config/database');
    if (db && db.destroy) {
      await db.destroy();
    }
  } catch (error) {
    // Database might not be initialized
  }
  
  // Close Redis connections
  try {
    const redis = require('./src/config/redis');
    if (redis && redis.disconnect) {
      await redis.disconnect();
    }
  } catch (error) {
    // Redis might not be initialized
  }
  
  // Clear all timers
  jest.clearAllTimers();
});

// You can still access the mocked calls if needed for debugging:
// console.error.mock.calls
