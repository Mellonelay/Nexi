const { jest: config } = require('../package.json');
module.exports = {
  ...config,
  rootDir: '../..',
  // The shared test setup intentionally mocks SqlitePrismaService. This isolated
  // integration suite must exercise the real Prisma client instead.
  setupFiles: [],
  // Route these real-SQLite integration tests outside the default mocked Jest suite.
  testPathIgnorePatterns: ["/node_modules/"],
  // Use the exact mutually exclusive native-suite partition from the main config.
  testRegex: config.testPathIgnorePatterns
    .filter((path) => path.endsWith('.spec.ts'))
    .map((path) => path.replace('<rootDir>', '').replaceAll('.', '\\.') + '$'),
};
