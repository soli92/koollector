const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// Nel browser expo-sqlite carica SQLite da un file WASM.
config.resolver.assetExts.push("wasm");

module.exports = config;
