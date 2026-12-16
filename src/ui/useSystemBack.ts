import { useLayoutEffect } from 'react';
import { BackHandler } from 'react-native';

// One owner per screen. Android delivers modal Back to onRequestClose first.
// A busy owner consumes Back without bypassing the corresponding button lock.
export function useSystemBack(active: boolean, leave: () => void) {
  useLayoutEffect(() => {
    if (!active) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        leave();
        return true;
      },
    );
    return () => subscription.remove();
  }, [active, leave]);
}
