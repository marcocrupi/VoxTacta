/**
 * The communication screen over the synthetic demonstration grids, with the
 * temporary format buttons of the Design System Foundation. Its cards speak
 * through the speech controller of the composition root (M1). Nothing is
 * imported, edited or stored here.
 *
 * @format
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CommunicationScreen } from '../../communicate/CommunicationScreen';
import { t } from '../../i18n';
import { Button } from '../../ui/Button';
import { spacing } from '../../ui/tokens';
import { defaultDemoGridId, demoGrids } from './demoGrids';

/**
 * The grid takes the whole screen except one compact row of format buttons.
 * Their visible text is the format alone; VoiceOver reads the full name.
 */
export function DemoScreen() {
  const [gridId, setGridId] = useState(defaultDemoGridId);
  const grid = demoGrids.find(candidate => candidate.id === gridId);
  if (!grid) {
    throw new Error(`Unknown demonstration grid ${gridId}`);
  }

  return (
    <CommunicationScreen
      grid={grid}
      controls={
        <View style={styles.formats}>
          {demoGrids.map(option => (
            <Button
              key={option.id}
              label={t('demoGridFormat')(option.rows, option.columns)}
              accessibilityLabel={t('demoGridName')(
                option.rows,
                option.columns,
              )}
              selected={option.id === grid.id}
              onPress={() => setGridId(option.id)}
            />
          ))}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  formats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.xs,
  },
});
