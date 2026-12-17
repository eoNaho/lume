import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { DiagnosticsScreen, LibraryDiagnosticsSection } from './LibraryDiagnosticsSection';

export default defineModule({
  id: 'libraryDiagnostics',
  dependsOn: ['settings'],
  collections: [COLL.books, COLL.collections],
  screens: [{ name: 'LibraryDiagnostics', component: DiagnosticsScreen }],
  slots: [{ slot: 'settings.sections', group: 'advanced', order: 89, component: LibraryDiagnosticsSection }],
});
