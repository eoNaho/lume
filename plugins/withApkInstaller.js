const { withAndroidManifest } = require('@expo/config-plugins');

/** Torna o instalador visível para a consulta feita pelo expo-file-system no Android 11+. */
module.exports = function withApkInstaller(config) {
  return withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    const queries = manifest.queries ?? (manifest.queries = [{}]);
    if (!queries.length) queries.push({});
    const intents = queries[0].intent ?? (queries[0].intent = []);
    const mime = 'application/vnd.android.package-archive';
    const exists = queries.some((query) => (query.intent ?? []).some((intent) =>
      (intent.action ?? []).some((action) => action.$?.['android:name'] === 'android.intent.action.VIEW')
      && (intent.data ?? []).some((data) => data.$?.['android:mimeType'] === mime),
    ));
    if (!exists) intents.push({
      action: [{ $: { 'android:name': 'android.intent.action.VIEW' } }],
      data: [{ $: { 'android:mimeType': mime } }],
    });
    return mod;
  });
};
