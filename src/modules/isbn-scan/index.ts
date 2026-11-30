import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { IsbnScanButton, ScanIsbnScreen } from './ScanIsbnScreen';

export default defineModule({
  id: 'isbn-scan',
  dependsOn: ['library'],
  collections: [COLL.books],
  screens: [{ name: 'ScanIsbn', component: ScanIsbnScreen }],
  slots: [{ slot: 'library.actions', order: 16, component: IsbnScanButton }],
});
