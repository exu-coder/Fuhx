import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { KellyLoader } from '../components/KellyLoader';
afterEach(()=>{cleanup();vi.useRealTimers();});
it('releases the blocking loader after 12 seconds even without completion',()=>{
 vi.useFakeTimers();render(<KellyLoader label="Checking UID"/>);
 expect(screen.getByRole('status')).toHaveTextContent('0%');
 act(()=>vi.advanceTimersByTime(12000));
 expect(screen.getByRole('status')).toHaveTextContent('Checking UID…');
 expect(screen.getByRole('status')).not.toHaveTextContent('%');
});
