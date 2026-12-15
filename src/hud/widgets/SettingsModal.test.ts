import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, SettingsStore } from '../../state/settings';
import { CLOSE_BTN, RESET_BTN, rowRect, SettingsModal, swatchRect } from './SettingsModal';

const center = (r: { x: number; y: number; w: number; h: number }) =>
  [r.x + r.w / 2, r.y + r.h / 2] as const;

// Row indices as declared in SettingsModal.
const MONOCOLOR = 0;
const COLOR = 1;
const SOUNDS = 4;

describe('SettingsModal', () => {
  let store: SettingsStore;
  let modal: SettingsModal;

  beforeEach(() => {
    store = new SettingsStore(undefined);
    modal = new SettingsModal(store);
    modal.toggle();
    modal.update(0);
  });

  it('captures all clicks only while open', () => {
    expect(modal.hitTest()).toBe(true);
    modal.toggle();
    expect(modal.hitTest()).toBe(false);
  });

  it('toggles a boolean setting when its row is clicked', () => {
    modal.onClick(...center(rowRect(SOUNDS)));
    expect(store.get().sounds).toBe(false);
    modal.onClick(...center(rowRect(SOUNDS)));
    expect(store.get().sounds).toBe(true);
  });

  it('ignores the colour picker until monocolor is enabled', () => {
    modal.onClick(...center(swatchRect(COLOR, 1)));
    expect(store.get().monocolorColor).toBe('green');

    modal.onClick(...center(rowRect(MONOCOLOR)));
    modal.onClick(...center(swatchRect(COLOR, 1)));
    expect(store.get().monocolorColor).toBe('red');
  });

  it('requires a confirming second click to reset', () => {
    store.update({ sounds: false });
    modal.onClick(...center(RESET_BTN));
    expect(store.get().sounds).toBe(false);
    modal.update(1000);
    modal.onClick(...center(RESET_BTN));
    expect(store.get()).toEqual(DEFAULT_SETTINGS);
  });

  it('reset confirmation expires', () => {
    store.update({ sounds: false });
    modal.onClick(...center(RESET_BTN));
    modal.update(5000);
    modal.onClick(...center(RESET_BTN)); // re-arms instead of resetting
    expect(store.get().sounds).toBe(false);
  });

  it('closes via the close button or a click outside the panel', () => {
    modal.onClick(...center(CLOSE_BTN));
    expect(modal.open).toBe(false);
    modal.toggle();
    modal.onClick(5, 5);
    expect(modal.open).toBe(false);
  });
});
