'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, type ReactNode } from 'react';
import { Steps } from '@/components/Steps';

export interface FlowStepProps {
  title: ReactNode;
  /** 1-based step in a flow, with the total. Leave out for result screens. */
  step?: { current: number; total: number };
  /** Room for a form of two columns. */
  wide?: boolean;
  children: ReactNode;
}

/**
 * One screen of a step-by-step flow (sign up, ID check). Moves focus to the heading
 * when the step changes, so a screen reader announces the new screen.
 */
export function FlowStep({ title, step, wide = false, children }: FlowStepProps) {
  const t = useTranslations('common');
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    // A new step is a new screen: start at the top, as a page load would.
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="col-l">
      <div className={wide ? 'fm-wide col' : 'narrow col'}>
        {step && (
          <Steps
            current={step.current}
            total={step.total}
            label={t('steps', { current: step.current, total: step.total })}
          />
        )}
        <h1 className="d2" ref={heading} tabIndex={-1} style={{ outline: 'none' }}>
          {title}
        </h1>
        {children}
      </div>
    </div>
  );
}
