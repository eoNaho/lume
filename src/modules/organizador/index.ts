import { defineModule } from '@/core/module';
import { OrganizerEntry, OrganizerScreen } from './OrganizadorScreen';

/**
 * Central de organização e revisão de possíveis duplicados da biblioteca.
 */
export default defineModule({
  id: 'organizador',
  dependsOn: ['library', 'collections', 'libraryDiagnostics'],
  collections: ['books'],
  screens: [{ name: 'Organizer', component: OrganizerScreen }],
  slots: [{ slot: 'library.actions', order: 20, component: OrganizerEntry }],
});
