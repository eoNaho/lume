import { useMemo, useRef } from 'react';
import { View } from 'react-native';
import { buildPdfExtractionDocument } from '@/data/books/pdfExtractionHtml';
import { WebView, type WebViewHandle } from '@/ui/WebView';
import { useCoverJob, type CoverJob } from './job';

function Renderer({ job }: { job: CoverJob }) {
  const web = useRef<WebViewHandle>(null);
  const source = useMemo(() => {
    // lazy: o pdf.js (1,4 MB) só é carregado quando há um PDF para processar
    const { PDF_JS, PDF_WORKER_JS } = require('@/data/books/pdfjs.generated') as typeof import('@/data/books/pdfjs.generated');
    return { html: buildPdfExtractionDocument(PDF_JS, PDF_WORKER_JS), baseUrl: 'about:blank' };
  }, []);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}>
      <WebView
        ref={web}
        source={source}
        originWhitelist={['about:blank', 'data:*']}
        javaScriptEnabled
        domStorageEnabled={false}
        allowFileAccess={false}
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={({ url }) => url === 'about:blank' || url.startsWith('data:')}
        onMessage={(event) => job.receive(event.nativeEvent.data, (script) => web.current?.injectJavaScript(script))}
      />
    </View>
  );
}

/** Encaixado em `app.background`: WebView invisível que só existe enquanto um PDF está sendo processado. */
export function CoverWorker() {
  const job = useCoverJob((s) => s.job);
  return job ? <Renderer key={job.id} job={job} /> : null;
}
