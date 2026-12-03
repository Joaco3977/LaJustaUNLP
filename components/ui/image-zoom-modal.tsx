
import { ThemedText } from '@/components/themed-text';
import React, { useEffect } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';

import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

type Props = {
  visible: boolean;
  image: any;
  onClose: () => void;
  backgroundColor: string;
};

const MIN_SCALE = 1;
const MAX_SCALE = 4;

export function ImageZoomModal({
  visible,
  image,
  onClose,
  backgroundColor,
}: Props) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);

  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);

  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);

  // ---------------- ZOOM CON DOS DEDOS ----------------

  const pinch = Gesture.Pinch()
    .onUpdate((event) => {
      const nextScale = savedScale.value * event.scale;

      scale.value = Math.min(
        Math.max(nextScale, MIN_SCALE),
        MAX_SCALE
      );
    })
    .onEnd(() => {
      savedScale.value = scale.value;

      if (scale.value === MIN_SCALE) {
        translateX.value = 0;
        translateY.value = 0;
        savedX.value = 0;
        savedY.value = 0;
      }
    });

  // ---------------- DESPLAZAMIENTO ----------------

  const pan = Gesture.Pan()
    .onUpdate((event) => {
      if (scale.value <= MIN_SCALE) return;

      translateX.value = savedX.value + event.translationX;
      translateY.value = savedY.value + event.translationY;
    })
    .onEnd(() => {
      savedX.value = translateX.value;
      savedY.value = translateY.value;
    });

  // Permite utilizar ambos gestos simultáneamente.
  const gesture = Gesture.Simultaneous(pinch, pan);

  // ---------------- ANIMACIÓN ----------------

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  // ---------------- REINICIAR AL ABRIR ----------------

  useEffect(() => {
    if (visible) {
      scale.value = 1;
      savedScale.value = 1;

      translateX.value = 0;
      translateY.value = 0;

      savedX.value = 0;
      savedY.value = 0;
    }
  }, [visible]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View
          style={[
            styles.container,
            { backgroundColor },
          ]}
        >
          <Pressable
            style={styles.close}
            onPress={onClose}
          >
            <ThemedText style={styles.closeText}>
              ✕
            </ThemedText>
          </Pressable>

          <GestureDetector gesture={gesture}>
            <Animated.View style={styles.center}>
              <Animated.Image
                source={image}
                style={[
                  styles.image,
                  animatedStyle,
                ]}
                resizeMode="contain"
              />
            </Animated.View>
          </GestureDetector>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  image: {
    width: '100%',
    height: '100%',
  },

  close: {
    position: 'absolute',
    top: 40,
    right: 20,
    zIndex: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },

  closeText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '800',
  },
});
