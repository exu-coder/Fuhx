import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ThemeControl } from '../components/ThemeControl';
afterEach(()=>{cleanup();vi.restoreAllMocks();localStorage.clear();document.documentElement.className='';});
it('defaults to Day and persists the selected Dark mode',()=>{
 render(<ThemeControl/>);
 expect(document.documentElement.classList.contains('light')).toBe(true);
 fireEvent.click(screen.getByRole('checkbox'));
 expect(document.documentElement.classList.contains('dark')).toBe(true);
 expect(localStorage.getItem('arafat-theme')).toBe('dark');
 cleanup();render(<ThemeControl/>);
 expect(document.documentElement.classList.contains('dark')).toBe(true);
 fireEvent.click(screen.getByRole('checkbox'));
 expect(document.documentElement.classList.contains('light')).toBe(true);
 expect(localStorage.getItem('arafat-theme')).toBe('light');
});
it('uses Day for a fresh visit even when the device prefers Dark',()=>{
 vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener:()=>{},removeEventListener:()=>{}}));
 render(<ThemeControl/>);expect(document.documentElement.classList.contains('light')).toBe(true);vi.unstubAllGlobals();
});
it('keeps Day available when browser storage is blocked',()=>{
 vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw new Error('blocked');});
 vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw new Error('blocked');});
 render(<ThemeControl/>);expect(document.documentElement.classList.contains('light')).toBe(true);
 fireEvent.click(screen.getByRole('checkbox'));expect(document.documentElement.classList.contains('dark')).toBe(true);
});
