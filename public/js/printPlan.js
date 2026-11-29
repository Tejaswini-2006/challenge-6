/**
 * Builds a clean plain-text summary of the Family Clean Air Plan for clipboard/share.
 * @param {object} plan
 * @param {object} state
 * @returns {string}
 */
export function buildShareSummary(plan, state) {
  const lines = [
    `Family Clean Air Plan — ${state.city} (AQI ${state.aqi}, ${state.categoryLabel})`,
    plan.safe_mode_active ? `SAFE MODE ACTIVE: ${plan.safe_mode_banner}` : '',
    '',
    'Priority Top 3 Today:',
    ...(plan.priority_top_3 || []).map(
      (item, idx) =>
        `${idx + 1}. ${item.title}: ${item.action} (Est. PM2.5 reduction: ${item.impact_explainer?.estimated_pm2_5_exposure_reduction_percent || 'varies'})`
    ),
    '',
    `Best outdoor window: ${plan.morning_evening_routine?.best_outdoor_window || '-'}`,
    `Worst smog window: ${plan.morning_evening_routine?.worst_outdoor_window || '-'}`,
    '',
    `Disclaimer: ${plan.medical_disclaimer}`,
  ];
  return lines.filter(Boolean).join('\n');
}

/**
 * Shares the Family Clean Air Plan via Web Share API or copies it to clipboard.
 * @param {object} plan
 * @param {object} state
 * @param {Function} showToast
 * @returns {Promise<void>}
 */
export async function shareOrCopyPlan(plan, state, showToast) {
  const summary = buildShareSummary(plan, state);
  if (navigator.share) {
    try {
      await navigator.share({
        title: `Family Clean Air Plan — ${state.city}`,
        text: summary,
      });
      return;
    } catch {
      // Fall back to clipboard copy if share sheet is dismissed
    }
  }

  try {
    await navigator.clipboard.writeText(summary);
    showToast('Family Clean Air Plan summary copied to clipboard.');
  } catch {
    showToast('Use Print / Save PDF to export your Family Clean Air Plan.');
  }
}
