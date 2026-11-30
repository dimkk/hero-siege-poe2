(function installRuntime(root, build) {
  const runtime = build();
  if (typeof module === 'object' && module.exports) module.exports = runtime;
  root.GloamwardRuntime = runtime;
})(globalThis, function buildRuntime() {
  const EFFECT_LIFETIME_MS = 750;

  function effectAge(effectAt, wallClockNow = Date.now()) {
    const stamp = Number(effectAt);
    const current = Number(wallClockNow);
    if (!Number.isFinite(stamp) || !Number.isFinite(current)) return EFFECT_LIFETIME_MS;
    return Math.max(0, Math.min(EFFECT_LIFETIME_MS, current - stamp));
  }

  function acceptsResponse(responseEpoch, currentEpoch, sequence, lastAppliedSequence) {
    return responseEpoch === currentEpoch
      && Number.isFinite(sequence)
      && sequence > lastAppliedSequence;
  }

  function shouldPollCampaign(time, lastPoll, inBattle, interval = 1800) {
    return !inBattle && time - lastPoll >= interval;
  }

  return { EFFECT_LIFETIME_MS, effectAge, acceptsResponse, shouldPollCampaign };
});
