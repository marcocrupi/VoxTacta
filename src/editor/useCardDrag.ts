/**
 * @format
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  LayoutAnimation,
} from 'react-native';
import { prepareMove, type CardMove } from '../library/operations';
import type { Card, Grid } from '../library/types';
import type { GridDrag } from '../ui/CardGrid';
import type { CellFrame } from '../ui/gridGeometry';

type Drag = {
  source: Card;
  origin: CellFrame;
  cells: readonly CellFrame[];
  identifier: number;
  pageX: number;
  pageY: number;
  locationX: number;
  locationY: number;
  offset: Animated.ValueXY;
  target: CellFrame;
};

function useMotionAllowed() {
  const allowed = useRef(false);
  useEffect(() => {
    // Stay still until known. A settings change wins over a late initial read.
    let waiting = true;
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      reduced => {
        waiting = false;
        allowed.current = !reduced;
      },
    );
    AccessibilityInfo.isReduceMotionEnabled().then(
      reduced => {
        if (waiting) {
          allowed.current = !reduced;
        }
      },
      () => {},
    );
    return () => {
      waiting = false;
      subscription.remove();
    };
  }, []);
  return allowed;
}

/** Hit-test the finger against the original slots, never against sliding views. */
function targetAt(drag: Drag, dx: number, dy: number) {
  const x = drag.origin.x + drag.locationX + dx;
  const y = drag.origin.y + drag.locationY + dy;
  return drag.cells.find(
    cell =>
      x >= cell.x &&
      x < cell.x + cell.width &&
      y >= cell.y &&
      y < cell.y + cell.height,
  );
}

export function useCardDrag(
  grid: Grid,
  enabled: boolean,
  submit: (move: CardMove) => void,
  selection?: { source: Card; onCancel: () => void },
) {
  const active = useRef<Drag | null>(null);
  const [lifted, setLifted] = useState<Drag | null>(null);
  const [preview, setPreview] = useState<CardMove | null>(null);
  const motion = useMotionAllowed();

  const cancel = useCallback(() => {
    active.current = null;
    setLifted(null);
    setPreview(null);
  }, []);

  useLayoutEffect(() => {
    cancel();
    return () => {
      active.current = null;
    };
  }, [grid, enabled, cancel]);

  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        cancel();
      }
    });
    return () => listener.remove();
  }, [cancel]);

  const drag: GridDrag = {
    lifted,
    immediateKey: selection?.source.id,
    onLift(key, origin, cells, { nativeEvent: e }) {
      // Keep the sheet's snapshot for the same stale-source checks as a tap.
      const source = selection?.source ?? grid.cards.find(c => c.id === key);
      if (!enabled || source?.id !== key || active.current || e.touches.length !== 1) {
        return;
      }
      const start = {
        source,
        origin,
        cells,
        identifier: e.identifier,
        pageX: e.pageX,
        pageY: e.pageY,
        locationX: e.locationX,
        locationY: e.locationY,
        offset: new Animated.ValueXY(),
        target: origin,
      };
      active.current = start;
      setLifted(start);
    },
    onTouchMove({ nativeEvent: e }) {
      const current = active.current;
      if (!current) {
        return;
      }
      if (e.identifier !== current.identifier || e.touches.length !== 1) {
        cancel();
        return;
      }
      const dx = e.pageX - current.pageX;
      const dy = e.pageY - current.pageY;
      // Keep the entire card visible, even when held by a corner. Only
      // the drawing is constrained. A finger outside still cancels.
      const { origin, cells } = current;
      const last = cells[cells.length - 1];
      current.offset.setValue({
        x: Math.max(-origin.x, Math.min(dx, last.x - origin.x)),
        y: Math.max(-origin.y, Math.min(dy, last.y - origin.y)),
      });
      const target = targetAt(current, dx, dy);
      // Keep the preview while crossing a gap. A release there still cancels.
      if (target && current.target !== target) {
        active.current = { ...current, target };
        if (motion.current) {
          LayoutAnimation.configureNext({
            duration: 170,
            update: { type: 'easeInEaseOut' },
          });
        }
        setPreview(
          target === current.origin
            ? null
            : prepareMove(grid, current.source, target.row, target.column),
        );
      }
    },
    onTouchEnd({ nativeEvent: e }) {
      const current = active.current;
      if (!current) {
        return;
      }
      cancel();
      if (
        !enabled ||
        e.identifier !== current.identifier ||
        e.touches.length !== 0
      ) {
        return;
      }
      const target = targetAt(
        current,
        e.pageX - current.pageX,
        e.pageY - current.pageY,
      );
      if (target === current.origin) {
        selection?.onCancel();
      } else if (target) {
        submit(prepareMove(grid, current.source, target.row, target.column));
      }
    },
    cancel,
  };

  return {
    drag: enabled ? drag : undefined,
    dragging: !!lifted,
    preview,
  };
}
