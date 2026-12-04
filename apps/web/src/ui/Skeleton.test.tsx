// SPDX-License-Identifier: AGPL-3.0-only
import { act, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '../i18n/i18n.ts';
import { SKELETON_DELAY_MS, SkeletonRegion, TextSkeleton } from './Skeleton.tsx';

describe('SkeletonRegion', () => {
  it('is announced at once and shows its bones after the delay', () => {
    vi.useFakeTimers();
    const { container } = render(
      <I18nextProvider i18n={createI18n('en')}>
        <SkeletonRegion>
          <TextSkeleton lines={2} />
        </SkeletonRegion>
      </I18nextProvider>,
    );
    const region = screen.getByRole('status', { name: 'Loading…' });
    expect(region.getAttribute('aria-busy')).toBe('true');
    expect(container.querySelectorAll('.bone')).toHaveLength(0);
    act(() => {
      vi.advanceTimersByTime(SKELETON_DELAY_MS);
    });
    expect(container.querySelectorAll('.bone')).toHaveLength(2);
  });
});
