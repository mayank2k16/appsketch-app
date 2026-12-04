import * as React from 'react';
import { Animated, Dimensions, Easing } from 'react-native';

/** Bottom sheets rise straight up from the screen's bottom edge and stop:
 *  a timed ease-out, no spring, so they never overshoot and settle back
 *  (owner: sheets "appear from bottom, that's it"). The Modal's own fade
 *  handles the dim backdrop and the close. Returns the sheet's style. */
export const SHEET_IN_MS = 280;

export function useSheetSlide(visible: boolean) {
  const y = React.useRef(
    new Animated.Value(Dimensions.get('window').height)
  ).current;
  React.useEffect(() => {
    if (!visible) {
      y.setValue(Dimensions.get('window').height);
      return;
    }
    Animated.timing(y, {
      toValue: 0,
      duration: SHEET_IN_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [visible, y]);
  return { transform: [{ translateY: y }] };
}
