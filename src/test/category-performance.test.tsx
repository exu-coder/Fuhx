import { render, fireEvent } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { CategoryProductCard } from '../components/CategoryProductCard';
import { Tilt } from '../components/Fly';
vi.mock('../lib/viewport', () => ({ observeViewport: () => () => {} }));
it('selects the real product ID and cancels touch press without selecting', () => {
  const select = vi.fn();
  const view = render(<CategoryProductCard id="real-product" name="220 likes" description="220 likes" price={4} image="/art.jpg" membership={false} selected={false} index={0} onSelect={select} />);
  const button = view.getByRole('button', { name: 'Select 220 likes' });
  fireEvent.pointerDown(button, { pointerType: 'touch', clientX: 50, clientY: 30 });
  fireEvent.pointerCancel(button);
  expect(select).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(select).toHaveBeenCalledWith('real-product');
  view.unmount();
});
it('measures bounds once per pointer press instead of on every move', () => {
  const view = render(<Tilt><span>product</span></Tilt>);
  const el = view.container.firstElementChild;
  if (!(el instanceof HTMLElement)) throw new Error('Missing tilt element');
  const bounds = vi.spyOn(el, 'getBoundingClientRect');
  fireEvent.pointerDown(el);
  for (let i = 0; i < 10; i++) fireEvent.pointerMove(el);
  expect(bounds).toHaveBeenCalledTimes(1);
  fireEvent.pointerCancel(el);
  fireEvent.pointerDown(el);
  expect(bounds).toHaveBeenCalledTimes(2);
  view.unmount();
});