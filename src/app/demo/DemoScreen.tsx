/**
 * Design System Foundation demonstration screen. Temporary: it replaces the
 * React Native starter screen until M1 adds the communication screen. Cards
 * do not speak and nothing is stored or edited here.
 *
 * Interface strings are Italian and local to this demonstration; the i18n
 * catalog arrives with M1 (D13).
 *
 * @format
 */

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button } from '../../ui/Button';
import { CardGrid } from '../../ui/CardGrid';
import { Screen } from '../../ui/Screen';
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
    <Screen testID="demo-screen">
      <View style={styles.formats}>
        {demoGrids.map(option => (
          <Button
            key={option.id}
            label={`${option.rows} × ${option.columns}`}
            accessibilityLabel={`Griglia di prova: ${option.rows} righe, ${option.columns} colonne`}
            selected={option.id === grid.id}
            onPress={() => setGridId(option.id)}
          />
        ))}
      </View>
      <CardGrid
        // A new grid starts with fresh measurements.
        key={grid.id}
        rows={grid.rows}
        columns={grid.columns}
        cards={grid.cards}
        testID="demo-grid"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  formats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
});
