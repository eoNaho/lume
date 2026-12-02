import { Platform } from 'react-native';
import { registerWidgetTaskHandler, requestWidgetUpdate } from 'react-native-android-widget';
import { docStore, withLocalDocuments } from '@/data/docStore';
import { COLL } from '@/domain/actions';
import { THEMES_COLLECTION } from '@/theme/custom';
import { ReadingWidget } from './ReadingWidget';
import { widgetData } from './data';
import { logFailure } from '@/core/diagnostics';

const NAME = 'LumeReading';
const collections = [COLL.books, COLL.progress, COLL.sessions, 'settings', THEMES_COLLECTION];

/** O Android pode chamar o widget antes de o app estar aberto. */
export function registerReadingWidget() {
  if (Platform.OS !== 'android') return;
  registerWidgetTaskHandler(async ({ widgetInfo, widgetAction, renderWidget }) => {
    if (widgetInfo.widgetName !== NAME || widgetAction === 'WIDGET_DELETED') return;
    try {
      const data = await withLocalDocuments(collections, async (store) => widgetData(store));
      renderWidget(<ReadingWidget {...data} />);
    } catch (error) {
      console.warn('Não foi possível atualizar o widget', error);
    }
  });
}

export function startReadingWidget() {
  if (Platform.OS !== 'android') return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      void requestWidgetUpdate({ widgetName: NAME, renderWidget: () => <ReadingWidget {...widgetData(docStore)} /> }).catch(logFailure('widget'));
    }, 400);
  };
  const subscriptions = collections.map((collection) => docStore.subscribe(collection, refresh));
  refresh();
  return () => { clearTimeout(timer); subscriptions.forEach((unsubscribe) => unsubscribe()); };
}
