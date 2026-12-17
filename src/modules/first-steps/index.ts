import { defineModule } from '@/core/module';
import { COLL } from '@/domain/actions';
import { FirstSteps, FirstStepsSection, startFirstSteps } from './FirstStepsSection';

export default defineModule({
  id: 'firstSteps',
  dependsOn: ['settings', 'files'],
  collections: [COLL.books],
  slots: [
    { slot: 'app.background', component: FirstSteps },
    { slot: 'settings.sections', group: 'reading', order: 5, component: FirstStepsSection },
  ],
  setup: ({ isFirstRun }) => startFirstSteps(isFirstRun),
});
