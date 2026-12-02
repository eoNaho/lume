import { Fragment, type ComponentType } from 'react';
import { registry } from './registry';
import type { SlotName, SlotPropsMap } from './module';

/**
 * Renderiza tudo que os módulos encaixaram neste ponto de extensão.
 *
 *   <Slot name="detail.actions" props={{ book }} />
 */
export function Slot<K extends SlotName>({ name, props }: { name: K } & (keyof SlotPropsMap[K] extends never ? { props?: SlotPropsMap[K] } : SlotPropsMap[K] extends Record<string, never> ? { props?: SlotPropsMap[K] } : { props: SlotPropsMap[K] })) {
  const items = registry.slot(name);
  if (items.length === 0) return null;
  return (
    <>
      {items.map((s, i) => {
        const C = s.component as ComponentType<SlotPropsMap[K]>;
        return (
          <Fragment key={`${name}-${i}`}>
            <C {...(props ?? {} as SlotPropsMap[K])} />
          </Fragment>
        );
      })}
    </>
  );
}
