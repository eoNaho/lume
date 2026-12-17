import { defineModule } from '@/core/module';
import { UpdateNotice, UpdatesSection } from './UpdatesSection';
import { startUpdateChecks } from './store';

export default defineModule({
  id: 'updates',
  dependsOn: ['settings'],
  slots: [
    { slot: 'settings.sections', group: 'advanced', order: 15, component: UpdatesSection },
    { slot: 'home.body', order: 5, component: UpdateNotice },
  ],
  setup: startUpdateChecks,
});
