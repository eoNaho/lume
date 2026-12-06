import { defineModule } from '@/core/module';
import { OrganizerEntry, OrganizerScreen } from './OrganizadorScreen';

/**
 * Organizador: descreva aqui, em uma frase, o que este módulo faz.
 * Regras: não importe outro módulo; converse por slots, eventos e coleções (veja AGENTS.md).
 */
export default defineModule({
  id: 'organizador',
  dependsOn: ['library', 'collections', 'libraryDiagnostics'],
  collections: ['books'],
  screens: [{ name: 'Organizer', component: OrganizerScreen }],
  slots: [{ slot: 'library.actions', order: 20, component: OrganizerEntry }],
});
