import { categorizeAqi, evaluateAqiStatus } from '../src/services/aqiService.js';
import { calculateExposureImpact, estimatePm25FromAqi } from '../src/services/impactService.js';

describe('AQI categorisation and Safe Mode', () => {
  test('categorizeAqi maps all 6 bands accurately from Good to Hazardous', () => {
    expect(categorizeAqi(25).label).toBe('Good');
    expect(categorizeAqi(75).label).toBe('Moderate');
    expect(categorizeAqi(125).label).toBe('Unhealthy for Sensitive Groups');
    expect(categorizeAqi(180).label).toBe('Unhealthy');
    expect(categorizeAqi(260).label).toBe('Very Unhealthy');
    expect(categorizeAqi(365).label).toBe('Hazardous');
  });

  test('evaluateAqiStatus activates Safe Mode when AQI > 300 or vulnerable members exist', () => {
    const safeByAqi = evaluateAqiStatus(320, ['adults']);
    expect(safeByAqi.safeMode).toBe(true);

    const safeByMember = evaluateAqiStatus(90, ['adults', 'asthma_prone']);
    expect(safeByMember.safeMode).toBe(true);
    expect(safeByMember.vulnerablePresent).toBe(true);

    const normal = evaluateAqiStatus(85, ['adults']);
    expect(normal.safeMode).toBe(false);
  });
});

describe('Impact-score simulator formula', () => {
  test('calculateExposureImpact computes baseline and multiplicative reductions accurately', () => {
    const baseline = calculateExposureImpact({
      aqi: 250,
      pm25: 150,
      activeActions: [],
      outdoorHours: 2,
    });
    expect(baseline.totalReductionPercent).toBe(0);
    expect(baseline.baselineExposureScore).toBe(baseline.projectedExposureScore);

    const reduced = calculateExposureImpact({
      aqi: 250,
      pm25: 150,
      activeActions: ['wear_n95_mask', 'switch_to_metro'],
      outdoorHours: 2,
    });
    // 1 - (1 - 0.30) * (1 - 0.20) = 1 - 0.56 = 0.44 => 44%
    expect(reduced.totalReductionPercent).toBe(44);
    expect(reduced.projectedEffectivePm25).toBeLessThan(reduced.baselineEffectivePm25);
  });

  test('calculateExposureImpact caps total reduction at 90% and ignores unknown actions', () => {
    const extreme = calculateExposureImpact({
      aqi: 400,
      activeActions: [
        'wear_n95_mask',
        'switch_to_metro',
        'smart_ventilation_sealing',
        'hepa_or_diy_purifier',
        'clean_cooking_shift',
        'stop_open_burning',
        'unknown_magic_device',
      ],
      outdoorHours: 4,
    });
    expect(extreme.totalReductionPercent).toBeLessThanOrEqual(90);
    expect(extreme.appliedActions).not.toContain('unknown_magic_device');
  });

  test('estimatePm25FromAqi returns monotonically increasing realistic PM2.5 estimates', () => {
    expect(estimatePm25FromAqi(50)).toBeLessThan(estimatePm25FromAqi(150));
    expect(estimatePm25FromAqi(150)).toBeLessThan(estimatePm25FromAqi(350));
  });
});
