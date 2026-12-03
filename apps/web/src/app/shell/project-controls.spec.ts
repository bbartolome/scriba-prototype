import { Breakpoints } from '@angular/cdk/layout';
import { describe, expect, it } from 'vitest';
import { PHONE_QUERY } from './project-controls';

describe('the phone device class of the project pages (SHL-29)', () => {
  it('P1 is the CDK handset query, so a landscape phone (844 by 390) takes the phone sizes too', () => {
    expect(PHONE_QUERY).toBe(Breakpoints.Handset);
    expect(PHONE_QUERY).toContain('(orientation: landscape)');
  });
});
