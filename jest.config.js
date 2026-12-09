// Agent artifacts and local skill copies are never test or module inputs.
const agentPaths = [
  '<rootDir>/\\.agent-artifacts/',
  '<rootDir>/\\.agents/',
  '<rootDir>/\\.claude/',
];

module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/jest.setup.ts'],
  testPathIgnorePatterns: ['/node_modules/', ...agentPaths],
  modulePathIgnorePatterns: agentPaths,
};
