import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, SettingsStore } from '../../state/settings';
import {
  CAL_PERSIST_TOGGLE,
  CAL_DEFAULTS_BTN,
  CAL_DONE_BTN,
  CALIBRATE_BTN,
  CLOSE_BTN,
  RESET_BTN,
  rowRect,
  SettingsModal,
  stepperRect,
  swatchRect,
} from './SettingsModal';

const center = (r: { x: number; y: number; w: number; h: number }) =>
  [r.x + r.w / 2, r.y + r.h / 2] as const;

// Row indices as declared in SettingsModal.
const MONOCOLOR = 0;
const COLOR = 1;
const SOUNDS = 4;
const HAND_TRACKING = 7;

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

  it('toggles hand tracking', () => {
    modal.onClick(...center(rowRect(HAND_TRACKING)));
    expect(store.get().handTracking).toBe(true);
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

  describe('calibration page', () => {
    beforeEach(() => modal.onClick(...center(CALIBRATE_BTN)));

    it('opens from the main page', () => {
      expect(modal.page).toBe('calibrate');
    });

    it('steps values with +/- and clamps them', () => {
      modal.onClick(...center(stepperRect(0, 1))); // FOV +2
      expect(store.get().calibration.hfovDeg).toBe(82);
      modal.onClick(...center(stepperRect(1, -1))); // X -0.5
      expect(store.get().calibration.offsetXDeg).toBe(-0.5);
      for (let i = 0; i < 100; i++) modal.onClick(...center(stepperRect(0, 1)));
      expect(store.get().calibration.hfovDeg).toBe(120);
    });

    it('restores default calibration', () => {
      modal.onClick(...center(stepperRect(2, 1)));
      modal.onClick(...center(CAL_DEFAULTS_BTN));
      expect(store.get().calibration).toEqual(DEFAULT_SETTINGS.calibration);
    });

    it('toggles persistent tracking', () => {
      modal.onClick(...center(CAL_PERSIST_TOGGLE));
      expect(store.get().persistentTracking).toBe(true);
    });

    it('sends clicks outside the panel to point-to-align and returns via Done', () => {
      const aligned: { x: number; y: number }[] = [];
      modal = new SettingsModal(
        store,
        () => null,
        (p) => aligned.push(p),
      );
      modal.toggle();
      modal.onClick(...center(CALIBRATE_BTN));
      modal.onClick(1000, 1000);
      expect(aligned).toEqual([{ x: 1000, y: 1000 }]);
      expect(modal.open).toBe(true);
      modal.onClick(...center(CAL_DONE_BTN));
      expect(modal.page).toBe('main');
    });
  });
});
