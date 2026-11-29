const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// A pasta server/ da RAIZ é outro projeto (Node); o Metro não deve vigiá-la nem empacotá-la.
// (Atenção: src/data/server/ do app é diferente e precisa continuar visível.)
const serverRoot = path.join(__dirname, 'server').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
config.resolver.blockList = [new RegExp(`^${serverRoot}[\\\\/].*`)];

module.exports = config;
