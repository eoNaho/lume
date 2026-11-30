import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { create } from 'zustand';
import { usePrefs } from '@/core/prefs';
import { docStore } from '@/data/docStore';
import { importBooks } from '@/data/server/files';
import type { ThemeMode } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { Text } from '@/ui/Text';

const KEY = 'firstSteps';
type Step = 'import' | 'theme' | 'goal' | 'done';
const useFirstSteps = create<{ step: Step }>(() => ({ step: 'done' }));
const titles = { import: 'Importe seu primeiro livro', theme: 'Escolha o tema', goal: 'Defina sua meta diária', done: '' };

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
  }).catch(() => {});
}

export function FirstStepsSection() {
  const step = useFirstSteps((state) => state.step);
  return <Button label="Primeiros passos" onPress={() => void moveTo(step === 'done' ? 'import' : step)} />;
}

export function FirstSteps() {
  const step = useFirstSteps((state) => state.step);
  const { mode, dailyGoalMin } = usePrefs((state) => state.prefs);
  const set = usePrefs((state) => state.set);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const next = (target: Step) => {
    setFeedback('');
    void moveTo(target).catch(() => setFeedback('Não consegui salvar esta etapa. Tente novamente.'));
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
      setFeedback('Não consegui importar o arquivo. Tente novamente ou avance para escolher o tema.');
    } finally {
      setBusy(false);
    }
  };

  const modes: { id: ThemeMode; label: string }[] = [
    { id: 'amoled', label: 'AMOLED' }, { id: 'light', label: 'Claro' },
    { id: 'dark', label: 'Escuro' }, { id: 'system', label: 'Sistema' },
  ];
  const stepNumber = step === 'import' ? 1 : step === 'theme' ? 2 : 3;

  return (
    <Sheet open={step !== 'done'} title={titles[step]} onClose={() => { if (!busy) next('done'); }}>
      <ScrollView contentContainerStyle={{ gap: 10 }}>
      <Text variant="small" color="dim">Passo {stepNumber} de 3</Text>
      {step === 'import' ? <>
        <Text variant="body">Escolha um EPUB, PDF, CBZ ou TXT do aparelho.</Text>
        <Button label={busy ? 'Importando…' : 'Escolher arquivo'} variant="accent" onPress={busy ? undefined : () => void pick()} />
        <Button label="Importar depois" variant="ghost" onPress={busy ? undefined : () => next('theme')} />
      </> : null}
      {step === 'theme' ? <>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {modes.map(({ id, label }) => <Button key={id} label={label}
            selected={mode === id} variant={mode === id ? 'accent' : 'ghost'} onPress={() => set({ mode: id, themeId: '' })} />)}
        </View>
        <Button label="Continuar" variant="accent" onPress={() => next('goal')} />
      </> : null}
      {step === 'goal' ? <>
        <Text variant="body">Quantos minutos você quer ler por dia?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[10, 20, 30].map((minutes) => <Button key={minutes} label={`${minutes} min`}
            selected={dailyGoalMin === minutes} variant={dailyGoalMin === minutes ? 'accent' : 'ghost'} onPress={() => set({ dailyGoalMin: minutes })} />)}
        </View>
        <Button label="Concluir" variant="accent" onPress={() => next('done')} />
      </> : null}
      {feedback ? <Text variant="small" color="accent" accessibilityLiveRegion="polite">{feedback}</Text> : null}
      {step !== 'done' ? <Button label="Pular primeiros passos" variant="ghost" onPress={busy ? undefined : () => next('done')} /> : null}
      </ScrollView>
    </Sheet>
  );
}
