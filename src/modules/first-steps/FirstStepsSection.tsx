import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { create } from 'zustand';
import { useT } from '@/core/i18n';
import { usePrefs } from '@/core/prefs';
import { docStore } from '@/data/docStore';
import { importBooks } from '@/data/server/files';
import type { ThemeMode } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';
import { logFailure } from '@/core/diagnostics';

const KEY = 'firstSteps';
type Step = 'import' | 'theme' | 'goal' | 'done';
const useFirstSteps = create<{ step: Step }>(() => ({ step: 'done' }));

async function moveTo(step: Step) {
  await docStore.setMeta(KEY, step);
  useFirstSteps.setState({ step });
}

export function startFirstSteps(isFirstRun: boolean) {
  void docStore.getMeta(KEY).then((saved) => {
    if (saved === 'import' || saved === 'theme' || saved === 'goal') {
      useFirstSteps.setState({ step: saved });
    } else if (isFirstRun && saved === null) {
      return moveTo('import');
    }
  }).catch(logFailure('primeiros passos'));
}

export function FirstStepsSection() {
  const step = useFirstSteps((state) => state.step);
  const t = useT();
  return <Button label={t('firstSteps.button')} onPress={() => void moveTo(step === 'done' ? 'import' : step)} />;
}

export function FirstSteps() {
  const t = useT();
  const step = useFirstSteps((state) => state.step);
  const { mode, dailyGoalMin } = usePrefs((state) => state.prefs);
  const set = usePrefs((state) => state.set);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const next = (target: Step) => {
    setFeedback('');
    void moveTo(target).catch(() => setFeedback(t('firstSteps.saveError')));
  };

  const pick = async () => {
    if (busy) return;
    setBusy(true);
    setFeedback('');
    try {
      const result = await importBooks();
      if (result.added.length || result.restored.length || result.duplicates.length) await moveTo('theme');
      else if (result.failed.length) setFeedback(result.failed[0].error);
    } catch {
      setFeedback(t('firstSteps.import.error'));
    } finally {
      setBusy(false);
    }
  };

  const modes: { id: ThemeMode; label: string }[] = [
    { id: 'amoled', label: 'AMOLED' }, { id: 'light', label: t('firstSteps.theme.light') },
    { id: 'dark', label: t('firstSteps.theme.dark') }, { id: 'system', label: t('firstSteps.theme.system') },
  ];
  const stepNumber = step === 'import' ? 1 : step === 'theme' ? 2 : 3;

  return (
    <Sheet open={step !== 'done'} title={step === 'done' ? '' : t(`firstSteps.stepTitle.${step}`)} onClose={() => { if (!busy) next('done'); }}>
      <ScrollView contentContainerStyle={{ gap: 10 }}>
      <Text variant="small" color="dim">{t('firstSteps.step', { n: stepNumber, total: 3 })}</Text>
      {step === 'import' ? <>
        <Text variant="body">{t('firstSteps.import.body')}</Text>
        <Button label={t(busy ? 'firstSteps.import.busy' : 'firstSteps.import.pick')} variant="accent" onPress={busy ? undefined : () => void pick()} />
        <Button label={t('firstSteps.import.later')} variant="ghost" onPress={busy ? undefined : () => next('theme')} />
      </> : null}
      {step === 'theme' ? <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {modes.map(({ id, label }) => <Button key={id} label={label}
            selected={mode === id} variant={mode === id ? 'accent' : 'ghost'} onPress={() => set({ mode: id, themeId: '' })} />)}
        </View>
        <Button label={t('firstSteps.continue')} variant="accent" onPress={() => next('goal')} />
      </> : null}
      {step === 'goal' ? <>
        <Text variant="body">{t('firstSteps.goal.question')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[10, 20, 30].map((minutes) => <Button key={minutes} label={t('firstSteps.goal.minutes', { n: minutes })}
            selected={dailyGoalMin === minutes} variant={dailyGoalMin === minutes ? 'accent' : 'ghost'} onPress={() => set({ dailyGoalMin: minutes })} />)}
        </View>
        <Button label={t('firstSteps.goal.finish')} variant="accent" onPress={() => next('done')} />
      </> : null}
      {feedback ? <Text variant="small" color="accent" accessibilityLiveRegion="polite">{feedback}</Text> : null}
      {step !== 'done' ? <Button label={t('firstSteps.skip')} variant="ghost" onPress={busy ? undefined : () => next('done')} /> : null}
      </ScrollView>
    </Sheet>
  );
}
