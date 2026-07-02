import React from 'react';
import {
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

type Props = Omit<PressableProps, 'style'> & {
  activeOpacity?: number;
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
};

/** Pressable con feedback de opacidad equivalente a TouchableOpacity (API congelada en RN). */
export default function OpacityPressable({
  activeOpacity = 0.2,
  style,
  ...rest
}: Props) {
  return (
    <Pressable
      {...rest}
      style={(state) => {
        const base = typeof style === 'function' ? style(state) : style;
        return [base, state.pressed && { opacity: activeOpacity }];
      }}
    />
  );
}
