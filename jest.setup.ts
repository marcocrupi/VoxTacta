/**
 * Global Jest setup. Mock only native boundaries here; see docs/TESTING.md.
 *
 * @format
 */

import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';

// Native boundary: safe-area insets are measured natively. Without native
// metrics the real SafeAreaProvider renders no children in Jest. The library's
// official mock supplies fixed metrics (320x640 frame, zero insets).
jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);
