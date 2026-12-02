const base = require('./jest-local-sqlite.config.cjs');
module.exports = { ...base, testRegex: '/tests/integration/backend/jobs/.*\\.integration\\.ts$' };
