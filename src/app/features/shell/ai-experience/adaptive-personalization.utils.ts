export type ConfidenceBand = 'low' | 'medium' | 'high';

export interface AdaptivePersonalizationProfile {
  readonly schemaVersion: 1;
  readonly userId: string;
  readonly learningPaused: boolean;
  readonly pinnedApps: readonly string[];
  readonly appOpenFrequencyBuckets: Readonly<Record<string, number>>;
  readonly preferredDensity?: 'standard' | 'compact';
  readonly repeatedSplitPairs: Readonly<Record<string, number>>;
  readonly recentWorkspaces: readonly string[];
  readonly dismissedSuggestions: readonly string[];
}

export interface AdaptiveRecommendation {
  readonly suggestionId: string;
  readonly kind: 'save-split-layout' | 'pin-frequent-app';
  readonly signalSummary: string;
  readonly confidenceBand: ConfidenceBand;
  readonly expiresAtMs: number;
  readonly proposedChange: Readonly<Record<string, unknown>>;
  readonly requiresOptIn: true;
}

const FORBIDDEN_SIGNAL_KEYS = new Set<string>([
  'stockData',
  'customerData',
  'financialData',
  'credentials',
  'token',
  'accessToken',
  'rawSearchText',
  'hiddenContent',
  'documentText',
  'businessPayload'
]);

const ALLOWED_SIGNAL_KEYS = new Set<string>([
  'pinnedApps',
  'appOpenFrequencyBuckets',
  'preferredDensity',
  'repeatedSplitPairs',
  'recentWorkspaces',
  'dismissedSuggestions',
  'learningPaused'
]);

export function createDefaultPersonalizationProfile(userId: string): AdaptivePersonalizationProfile {
  return {
    schemaVersion: 1,
    userId,
    learningPaused: false,
    pinnedApps: [],
    appOpenFrequencyBuckets: {},
    repeatedSplitPairs: {},
    recentWorkspaces: [],
    dismissedSuggestions: []
  };
}

export function validateSignalPatch(patch: Readonly<Record<string, unknown>>): { valid: boolean; rejectedKeys: readonly string[] } {
  const rejected: string[] = [];
  for (const key of Object.keys(patch)) {
    if (FORBIDDEN_SIGNAL_KEYS.has(key) || !ALLOWED_SIGNAL_KEYS.has(key)) {
      rejected.push(key);
    }
  }
  return { valid: rejected.length === 0, rejectedKeys: rejected };
}

export function recordAppOpenSignal(
  profile: AdaptivePersonalizationProfile,
  appId: string
): AdaptivePersonalizationProfile {
  if (profile.learningPaused) return profile;
  const current = profile.appOpenFrequencyBuckets[appId] ?? 0;
  return {
    ...profile,
    appOpenFrequencyBuckets: { ...profile.appOpenFrequencyBuckets, [appId]: current + 1 }
  };
}

export function recordSplitPairSignal(
  profile: AdaptivePersonalizationProfile,
  leftAppId: string,
  rightAppId: string
): AdaptivePersonalizationProfile {
  if (profile.learningPaused || leftAppId === rightAppId) return profile;
  const pairKey = [leftAppId, rightAppId].sort().join('+');
  const current = profile.repeatedSplitPairs[pairKey] ?? 0;
  return {
    ...profile,
    repeatedSplitPairs: { ...profile.repeatedSplitPairs, [pairKey]: current + 1 }
  };
}

export function generateOptInRecommendations(
  profile: AdaptivePersonalizationProfile,
  nowMs: number,
  thresholds: { splitPairMinCount?: number; frequentAppMinCount?: number } = {}
): readonly AdaptiveRecommendation[] {
  if (profile.learningPaused) return [];
  const splitMin = thresholds.splitPairMinCount ?? 3;
  const freqMin = thresholds.frequentAppMinCount ?? 5;
  const dismissed = new Set(profile.dismissedSuggestions);
  const pinned = new Set(profile.pinnedApps);
  const results: AdaptiveRecommendation[] = [];

  for (const [pairKey, count] of Object.entries(profile.repeatedSplitPairs)) {
    const id = `split:${pairKey}`;
    if (count >= splitMin && !dismissed.has(id)) {
      results.push({
        suggestionId: id,
        kind: 'save-split-layout',
        signalSummary: `${pairKey} ikilisi ${count} kez birlikte açıldı.`,
        confidenceBand: count >= splitMin + 2 ? 'high' : 'medium',
        expiresAtMs: nowMs + 7 * 86_400_000,
        proposedChange: { pairKey },
        requiresOptIn: true
      });
    }
  }

  for (const [appId, count] of Object.entries(profile.appOpenFrequencyBuckets)) {
    const id = `pin:${appId}`;
    if (count >= freqMin && !pinned.has(appId) && !dismissed.has(id)) {
      results.push({
        suggestionId: id,
        kind: 'pin-frequent-app',
        signalSummary: `${appId} son oturumlarda ${count} kez açıldı.`,
        confidenceBand: count >= freqMin + 3 ? 'high' : 'medium',
        expiresAtMs: nowMs + 7 * 86_400_000,
        proposedChange: { appId },
        requiresOptIn: true
      });
    }
  }
  return results;
}

export function dismissRecommendation(
  profile: AdaptivePersonalizationProfile,
  suggestionId: string
): AdaptivePersonalizationProfile {
  if (profile.dismissedSuggestions.includes(suggestionId)) return profile;
  return { ...profile, dismissedSuggestions: [...profile.dismissedSuggestions, suggestionId] };
}

export function clearPersonalizationHistory(profile: AdaptivePersonalizationProfile): AdaptivePersonalizationProfile {
  return {
    ...createDefaultPersonalizationProfile(profile.userId),
    learningPaused: profile.learningPaused,
    preferredDensity: profile.preferredDensity,
    pinnedApps: profile.pinnedApps
  };
}
