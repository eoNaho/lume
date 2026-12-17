import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { DictionarySection } from './DictionarySection';
import { DictionarySheet } from './DictionarySheet';
import { DICT_COLLECTION } from './service';
import { VocabularyScreen } from './VocabularyScreen';

/**
 * Dicionário: ao selecionar uma palavra no leitor, mostra a definição (dicionários offline importados e,
 * se permitido, Wiktionary) e deixa guardá-la no vocabulário. Escuta `reader:word` e se encaixa em `reader.overlay`.
 */
export default defineModule({
  id: 'dictionary',
  dependsOn: ['reader', 'settings'],
  collections: [COLL.vocabulary, COLL.books, DICT_COLLECTION],
  screens: [{ name: 'Vocabulary', component: VocabularyScreen }],
  slots: [
    { slot: 'reader.overlay', order: 10, component: DictionarySheet },
    { slot: 'settings.sections', group: 'reading', order: 60, component: DictionarySection },
  ],
});
