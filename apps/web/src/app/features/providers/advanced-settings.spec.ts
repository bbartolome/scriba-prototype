import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AdvancedSettings } from './advanced-settings';
import {
  advancedControls,
  advancedProblems,
  type AdvancedProblems,
} from './provider-fields';
import { TEXTS } from './providers-texts';

// The advanced group on its own, with the host computing the problems from the group's values as the
// edit form and the guided flow do (SHL-27 decisions: the advanced group). A problem opens the group.
// After that the author's own toggle decides, so a value typed through an invalid one does not close it.

@Component({
  imports: [AdvancedSettings],
  template: '<app-advanced-settings [group]="group" [problems]="problems()" />',
})
class AdvancedHost {
  readonly group = advancedControls();
  readonly problems = signal<AdvancedProblems>({});

  constructor() {
    this.group.valueChanges.subscribe(() => {
      this.problems.set(advancedProblems(this.group.getRawValue()));
    });
  }
}

async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

async function render(): Promise<ComponentFixture<AdvancedHost>> {
  await TestBed.configureTestingModule({
    imports: [AdvancedHost],
  }).compileComponents();
  const fixture = TestBed.createComponent(AdvancedHost);
  await settle(fixture);
  return fixture;
}

function disclosureOf(fixture: ComponentFixture<unknown>): HTMLDetailsElement {
  const details = (
    fixture.nativeElement as HTMLElement
  ).querySelector<HTMLDetailsElement>('details');
  if (!details) throw new Error('No disclosure.');
  return details;
}

function timeoutOf(fixture: ComponentFixture<unknown>): HTMLInputElement {
  const input = (
    fixture.nativeElement as HTMLElement
  ).querySelector<HTMLInputElement>('input[name="timeout"]');
  if (!input) throw new Error('No timeout field.');
  return input;
}

/** Types one key at a time: the value grows by that key, and each key fires an input event. */
async function typeKeys(
  fixture: ComponentFixture<unknown>,
  input: HTMLInputElement,
  keys: string,
): Promise<void> {
  for (const key of keys) {
    input.value += key;
    input.dispatchEvent(new Event('input'));
    await settle(fixture);
  }
}

/** The author opens or closes the disclosure, as a click on its summary does. */
async function toggle(
  fixture: ComponentFixture<unknown>,
  open: boolean,
): Promise<void> {
  disclosureOf(fixture).open = open;
  disclosureOf(fixture).dispatchEvent(new Event('toggle'));
  await settle(fixture);
}

describe('advanced settings disclosure', () => {
  it('a value cleared and then typed key by key keeps the disclosure open once a problem opened it', async () => {
    const fixture = await render();
    expect(disclosureOf(fixture).open).toBe(false);

    // Clearing the timeout leaves it invalid, so the disclosure opens by itself.
    const timeout = timeoutOf(fixture);
    timeout.value = '';
    timeout.dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(disclosureOf(fixture).open).toBe(true);

    // Typing 300000 key by key: after "3" the value is valid, and the disclosure must stay open.
    for (const key of '300000') {
      await typeKeys(fixture, timeout, key);
      expect(disclosureOf(fixture).open).toBe(true);
    }
    expect(fixture.componentInstance.group.controls.timeout.value).toBe(300000);
  });

  it('after the author closes the disclosure, a problem that stays does not close or reopen it by force', async () => {
    const fixture = await render();
    const timeout = timeoutOf(fixture);
    timeout.value = '';
    timeout.dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(disclosureOf(fixture).open).toBe(true);

    // The author closes it while the problem still shows: the author's close stands, through each edit.
    await toggle(fixture, false);
    for (const value of ['-1', '-15']) {
      timeout.value = value;
      timeout.dispatchEvent(new Event('input'));
      await settle(fixture);
      expect(disclosureOf(fixture).open).toBe(false);
    }

    // The author opens it again, and a valid value does not close it.
    await toggle(fixture, true);
    timeout.value = '7';
    timeout.dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(disclosureOf(fixture).open).toBe(true);
  });

  it('a problem that appears after the author closed the disclosure opens it again', async () => {
    const fixture = await render();
    const timeout = timeoutOf(fixture);
    await toggle(fixture, false);
    expect(disclosureOf(fixture).open).toBe(false);

    // The problem appears now, so the disclosure opens: no error hides in a closed group.
    timeout.value = '-1';
    timeout.dispatchEvent(new Event('input'));
    await settle(fixture);
    expect(disclosureOf(fixture).open).toBe(true);
    expect(fixture.componentInstance.problems().timeout).toBe(
      TEXTS.wholeAtLeastZero,
    );
  });
});
