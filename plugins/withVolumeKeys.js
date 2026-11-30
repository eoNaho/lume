const { withMainActivity } = require('@expo/config-plugins');

/** Volume para cima/baixo vira página no leitor (evento JS `lume.volume`). */
function withVolumeKeys(config) {
  return withMainActivity(config, (mod) => {
    let src = mod.modResults.contents;
    if (src.includes('lume.volume')) return mod;
    if (!src.includes('import android.view.KeyEvent')) {
      src = src.replace(/(package [^\n]+\n)/, '$1import android.view.KeyEvent\nimport com.facebook.react.modules.core.DeviceEventManagerModule\n');
    }
    if (!src.includes('override fun onKeyDown')) {
      src = src.replace(
        /override fun onCreate/,
        `override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
    if (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN || keyCode == KeyEvent.KEYCODE_VOLUME_UP) {
      val dir = if (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN) 1 else -1
      try {
        val ctx = reactNativeHost.reactInstanceManager.currentReactContext
        ctx?.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)?.emit("lume.volume", dir)
      } catch (_: Throwable) { }
      return true
    }
    return super.onKeyDown(keyCode, event)
  }

  override fun onCreate`,
      );
    }
    mod.modResults.contents = src;
    return mod;
  });
}

module.exports = withVolumeKeys;
