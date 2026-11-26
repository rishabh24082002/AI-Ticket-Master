// Runs before any module is imported, so config/env.js sees test values.
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-that-is-long-enough-1234567890';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-that-is-long-enough-1234567890';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.ANTHROPIC_API_KEY = '';
