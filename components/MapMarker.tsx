import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Marker } from '@maplibre/maplibre-react-native';

interface MapMarkerProps {
  coordinate: [number, number];
  id?: string;
  calloutText?: string;
  markerWidth?: number;
  markerHeight?: number;
}

export const MapMarker: React.FC<MapMarkerProps> = ({
  coordinate,
  id,
  markerWidth = 40,
  markerHeight = 22,
}) => {
  return (
    <Marker id={id} lngLat={coordinate} anchor="bottom">
      <View style={styles.markerContainer}>
        <View style={{ width: markerWidth, height: markerHeight }}>
          <Image
            accessibilityIgnoresInvertColors
            source={require('../assets/images/icon-protest-base.png')}
            style={styles.markerImage}
            resizeMode="contain"
          />
        </View>
      </View>
    </Marker>
  );
};

const styles = StyleSheet.create({
  markerContainer: {
    padding: 4,
  },
  markerImage: {
    width: '100%',
    height: '100%',
  },
});
