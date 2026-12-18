import type { ComponentType, Ref } from 'react';
import { WebView as RNWebView, type WebViewMessageEvent } from 'react-native-webview';

/**
 * react-native-webview 14 declara as props como interseção de iOS+Android+Windows, que o TypeScript
 * estrito reduz a `never`. Este wrapper tipa só o que o app usa; o componente em si é o original.
 */
export interface WebViewHandle {
  injectJavaScript(script: string): void;
  reload(): void;
}

export interface AppWebViewProps {
  ref?: Ref<WebViewHandle>;
  source: { html: string; baseUrl?: string } | { uri: string };
  onMessage?: (e: WebViewMessageEvent) => void;
  originWhitelist?: string[];
  javaScriptEnabled?: boolean;
  domStorageEnabled?: boolean;
  allowFileAccess?: boolean;
  allowFileAccessFromFileURLs?: boolean;
  allowingReadAccessToURL?: string;
  scalesPageToFit?: boolean;
  setSupportMultipleWindows?: boolean;
  onShouldStartLoadWithRequest?: (req: { url: string }) => boolean;
  overScrollMode?: 'always' | 'content' | 'never';
  showsVerticalScrollIndicator?: boolean;
  /** Itens extras na barra nativa de seleção de texto (Android e iOS). */
  menuItems?: { key: string; label: string }[];
  onCustomMenuSelection?: (e: { nativeEvent: { key: string; label: string; selectedText: string } }) => void;
  style?: object;
  containerStyle?: object;
}

export const WebView = RNWebView as unknown as ComponentType<AppWebViewProps>;
export type { WebViewMessageEvent };
