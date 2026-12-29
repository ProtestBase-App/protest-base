import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useColorScheme } from '@/hooks/useColorScheme';
import { getThemeColors } from '@/utils/themeColors';
import { Image } from 'expo-image';
import { ThemedText } from '@/components/ThemedText';
import { BorderRadius, Typography } from '@/constants/DesignTokens';

interface OrganizerAvatarProps {
  avatarUrl: string | null | undefined;
  name: string;
  size?: number;
}

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].charAt(0).toUpperCase();
  return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase();
}

export const OrganizerAvatar: React.FC<OrganizerAvatarProps> = ({ avatarUrl, name, size = 42 }) => {
  const colorScheme = useColorScheme();
  const themeColors = getThemeColors(colorScheme);
  const [hasError, setHasError] = useState(false);
  const initials = getInitials(name);

  const fontSize = Math.floor(size * 0.4);

  return (
    <View
      style={[
        styles.initialsContainer,
        {
          width: size,
          height: size,
          borderRadius: BorderRadius.full,
          backgroundColor: themeColors.cta,
        },
      ]}
    >
      <ThemedText style={[styles.initialsText, { fontSize, color: '#FFFFFF' }]}>
        {initials}
      </ThemedText>

      {!!avatarUrl && !hasError && (
        <Image
          source={avatarUrl}
          style={[styles.avatar, { width: size, height: size, borderRadius: BorderRadius.full }]}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={200}
          onError={() => setHasError(true)}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  avatar: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  initialsContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  initialsText: {
    fontFamily: Typography.families.semiBold,
    textAlign: 'center',
  },
});

export default OrganizerAvatar;
