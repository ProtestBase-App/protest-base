const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.blockList = [
  ...[config.resolver.blockList ?? []].flat(),
  /(^|[\\/])\.env\.(?!(?:local|development|production)(?:\.local)?$)[^\\/]+$/,
];

module.exports = config;
