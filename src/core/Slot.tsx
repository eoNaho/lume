import { Fragment } from 'react';
import { registry } from './registry';
import type { SlotName, SlotPropsMap } from './module';

/**
 * Renderiza tudo que os módulos encaixaram neste ponto de extensão.
 *
 *   <Slot name="detail.actions" props={{ book }} />
 */
export function Slot<K extends SlotName>({ name, props }: { name: K; props?: SlotPropsMap[K] }) {
  const items = registry.slot(name);
  if (items.length === 0) return null;
  return (
    <>
      {items.map((s, i) => {
        const C = s.component;
        return (
          <Fragment key={`${name}-${i}`}>
            <C {...(props ?? {})} />
          </Fragment>
        );
      })}
    </>
  );
}
