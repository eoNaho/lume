import { Platform } from 'react-native';
import { registerWidgetTaskHandler, requestWidgetUpdate } from 'react-native-android-widget';
import { logFailure } from '@/core/diagnostics';
import { docStore, withLocalDocuments } from '@/data/docStore';
import { COLL } from '@/domain/actions';
import { THEMES_COLLECTION } from '@/theme/custom';
import { advanceRecommendationIndex, loadWidgetBundle } from './data';
import { ALL_WIDGET_NAMES, WIDGET_NAMES, type LumeWidgetName } from './model';
import { renderWidgetByName } from './render';

const collections = [COLL.books, COLL.progress, COLL.sessions, 'settings', THEMES_COLLECTION];
const widgetNameSet = new Set<string>(ALL_WIDGET_NAMES);

function isLumeWidget(name: string): name is LumeWidgetName {
  return widgetNameSet.has(name);
}

/** O Android pode chamar qualquer um dos 7 widgets antes de o app estar aberto. */
export function registerReadingWidget() {
  if (Platform.OS !== 'android') return;
  registerWidgetTaskHandler(async ({ widgetInfo, widgetAction, clickActionData, renderWidget }) => {
    if (!isLumeWidget(widgetInfo.widgetName) || widgetAction === 'WIDGET_DELETED') return;
    try {
      const bundle = await withLocalDocuments(collections, async (store) => {
        if (
          widgetAction === 'WIDGET_CLICK' &&
          widgetInfo.widgetName === WIDGET_NAMES.recommend &&
          clickActionData?.action === 'NEXT_REC'
        ) {
          await advanceRecommendationIndex(store);
        }
        return loadWidgetBundle(store);
      });
      renderWidget(
        renderWidgetByName(widgetInfo.widgetName, bundle, {
          width: widgetInfo.width || undefined,
          height: widgetInfo.height || undefined,
        }),
      );
    } catch (error) {
      console.warn('Não foi possível atualizar o widget', error);
    }
  });
}

/** Atualiza todos os widgets ativos na tela inicial quando os dados locais mudam. */
export async function refreshAllWidgets() {
  if (Platform.OS !== 'android') return;
  const bundle = await loadWidgetBundle(docStore);
  await Promise.all(
    ALL_WIDGET_NAMES.map((widgetName) =>
      requestWidgetUpdate({
        widgetName,
        renderWidget: ({ width, height }) =>
          renderWidgetByName(widgetName, bundle, {
            width: width || undefined,
            height: height || undefined,
          }),
      }).catch(logFailure(`widget:${widgetName}`)),
    ),
  );
}

export function startReadingWidget() {
  if (Platform.OS !== 'android') return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      void refreshAllWidgets().catch(logFailure('widget'));
    }, 400);
  };
  const subscriptions = collections.map((collection) => docStore.subscribe(collection, refresh));
  refresh();
  return () => {
    clearTimeout(timer);
    subscriptions.forEach((unsubscribe) => unsubscribe());
  };
}
