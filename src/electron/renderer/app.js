'use strict';

// Client identity — ids, labels and display order — comes from the shared
// catalog (loaded as a script before this file). Destructured to the bare
// names the call sites below already use.
const {
  CLIENT_LABELS: clientLabels,
  KNOWN_CLIENT_LIST: KNOWN_CLIENTS
} = window.TokenMonitorClientCatalog;
// Limits provider identity comes from its own shared catalog, bound here rather
// than at its first use below because the icon tables are derived from it.
const { LIMIT_PROVIDER_CATALOG: LIMIT_PROVIDERS, LIMIT_PROVIDER_IDS } = window.TokenMonitorLimitProviders;
const limitUsageItemsApi = window.TokenMonitorLimitUsageItems;
const { clientColors, fallbackModelColors, modelVendorFor, modelColor } = window.TokenMonitorUsageCharts;
const motionPreferenceApi = window.TokenMonitorMotionPreference;
const tokenNumberAnimationApi = window.TokenMonitorTokenNumberAnimation;
const glassRenderingApi = window.TokenMonitorGlassRendering;
const fontSettingsApi = window.TokenMonitorFontSettings;
const statsRenderSchedulerApi = window.TokenMonitorStatsRenderScheduler;
const allTimeSessionsApi = window.TokenMonitorAllTimeSessions;
const tokenRateApi = window.TokenMonitorTokenRate;
const { tokenRatePerSecond, tokenBurnPerMinute } = tokenRateApi;
const reducedMotionMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const vendorPresentationApi = window.TokenMonitorVendorPresentation;
// Marks come from the vendor presentation table, which is also what installs
// the .row-icon-<id> masks, so a listed id always has a mask behind it. Usage
// rows (clients, sessions, models) carry the coloured vendors; Limits rows can
// also show the marks that have no colour of their own (Factory, the relays).
const clientsWithIcon = new Set(vendorPresentationApi.VENDOR_IDS);
const limitMarksWithIcon = new Set(vendorPresentationApi.MARK_IDS);

function osIconFor(platform) {
  const prefix = String(platform || '').toLowerCase().split('-')[0];
  if (prefix === 'darwin') return 'apple';
  if (prefix === 'win32') return 'windows';
  if (prefix === 'linux' || prefix === 'freebsd' || prefix === 'openbsd') return 'linux';
  return null;
}

function iconKindFor(rowData, breakdown) {
  if (!toolIconsEnabled(state.settings?.showToolIcons)) return { kind: 'dot' };
  if (breakdown === 'device') {
    const os = osIconFor(rowData.platform);
    return os ? { kind: 'icon', iconClass: `row-icon-os-${os}` } : { kind: 'dot' };
  }
  if (breakdown === 'model') {
    if (rowData.key === 'unknown') {
      return rowData.modelSource === 'codex'
        ? { kind: 'icon', iconClass: 'row-icon-codex' }
        : { kind: 'dot' };
    }
    const vendor = modelVendorFor(rowData.key);
    return vendor && clientsWithIcon.has(vendor)
      ? { kind: 'icon', iconClass: `row-icon-${vendor} model-icon` }
      : { kind: 'icon', iconClass: 'row-icon-token-monitor' };
  }
  if (breakdown === 'session') {
    return rowData.client && clientsWithIcon.has(rowData.client)
      ? { kind: 'icon', iconClass: `row-icon-${rowData.client}` }
      : { kind: 'dot' };
  }
  if (breakdown === 'project') return { kind: 'icon', iconClass: 'row-icon-project' };
  const iconSet = breakdown === 'limits' ? limitMarksWithIcon : clientsWithIcon;
  return iconSet.has(rowData.key)
    ? { kind: 'icon', iconClass: `row-icon-${rowData.key}` }
    : { kind: 'dot' };
}
const TRAY_ICON_VARIANTS = [
  { id: 'claude-brand', label: 'Claude', after: 'claude' },
  { id: 'chatgpt', label: 'ChatGPT', after: 'codex' }
];
// The ids the tray has artwork for. Providers are derived for the same reason as
// above and had drifted from it: Alibaba Cloud was added to the mark set but not
// here, so the picker previewed its logo from the svg while the tray itself,
// which draws only what deliverTrayProviderIcons rasterized, fell back to "A".
const trayIconProviderIds = new Set([
  ...clientsWithIcon,
  ...LIMIT_PROVIDER_IDS,
  ...TRAY_ICON_VARIANTS.map((provider) => provider.id)
]);
const DEFAULT_LIMIT_PROVIDER_ORDER = LIMIT_PROVIDERS.map((provider) => provider.id).join(',');
const limitProviderOrderApi = window.TokenMonitorLimitProviderOrder;
const limitProviderPresentationApi = window.TokenMonitorLimitProviderPresentation;
const codexAccountControlApi = window.TokenMonitorCodexAccountControl;

function limitProviderColor(providerId) {
  const module = state.pluginCatalog?.limits?.modules?.find(module => module.id === providerId);
  if (module) return window.TokenMonitorPluginViews.presentationColor(module.presentation, clientColors);
  if (providerId === 'factory') return clientColors.droid;
  return clientColors[providerId] || clientColors.default;
}
const limitResetMotionApi = window.TokenMonitorLimitResetMotion;
const limitResetAnimator = window.TokenMonitorLimitResetAnimator.createLimitResetAnimator({
  document,
  motion: limitResetMotionApi,
  prefersReducedMotion: () => prefersReducedMotion(),
  formatPercent: (value) => formatPercent(value),
  requestAnimationFrame: (frame) => requestAnimationFrame(frame),
  cancelAnimationFrame: (handle) => cancelAnimationFrame(handle),
  performance
});
const homeLimitMotion = window.TokenMonitorHomeLimitMotion.createHomeLimitMotion({
  motion: limitResetMotionApi,
  resetEasing: window.TokenMonitorLimitResetAnimator.EASING,
  numbers: tokenNumberAnimationApi,
  numberMode: () => tokenNumberAnimationApi.normalize(state.settings?.tokenNumberAnimation),
  prefersReducedMotion: () => prefersReducedMotion(),
  formatPercent: (value) => formatPercent(value)
});
const appUpdatePresentationApi = window.TokenMonitorAppUpdatePresentation;
const accountIdentityApi = window.TokenMonitorAccountIdentity;
const clientSourceCacheApi = window.TokenMonitorClientSourceCache;
const serviceStatusPresentationApi = window.TokenMonitorServiceStatusPresentation;
const clientDisplayPreferencesApi = window.TokenMonitorClientDisplayPreferences;
const qoderDisplayApi = window.TokenMonitorQoderDisplay;
const viewDisplayPreferencesApi = window.TokenMonitorViewDisplayPreferences;
const homeOverviewApi = window.TokenMonitorHomeOverview;
const homeModulePreferencesApi = window.TokenMonitorHomeModulePreferences;
const fixedPeriodRangesApi = window.TokenMonitorFixedPeriodRanges;
const { limitFillPercent, limitModeSuffix } = window.TokenMonitorLimitDisplayMode;
const i18n = window.TokenMonitorI18n;
const currencyApi = window.TokenMonitorCurrency;
const subscriptionApi = window.TokenMonitorSubscriptionDisplay;
// What a recorded subscription reads. Shared with the Limits view, which builds
// the same sentences into the plan cell's tooltip — so this page and that one
// cannot describe one record two ways.
const subscriptionText = window.TokenMonitorSubscriptionText;
const subscriptionUi = window.TokenMonitorSubscriptionUi;
const subscriptionEditorApi = window.TokenMonitorSubscriptionEditor;
const compactTokenApi = window.TokenMonitorCompactTokens;
const detailTokenDisplayApi = window.TokenMonitorDetailTokenDisplay;
const trayLayoutApi = window.TokenMonitorTrayLayout;
const sessionRowsApi = window.TokenMonitorSessionRows;
const breakdownRenderPolicyApi = window.TokenMonitorBreakdownRenderPolicy;
const {
  barScaleMax,
  breakdownPage,
  rowRenderFingerprint,
  rowWidth,
  shouldAnimateBreakdownRows,
  visibleBreakdownNumberRows,
  toolIconsEnabled
} = breakdownRenderPolicyApi;
const deviceBreakdownApi = window.TokenMonitorDeviceBreakdown;
const deviceIconsApi = window.TokenMonitorDeviceIcons;
const toolDetailsApi = window.TokenMonitorToolDetails;
const usageAttributionRowsApi = window.TokenMonitorUsageAttributionRows;
const projectRowsApi = window.TokenMonitorProjectRows;
const sessionDetailApi = window.TokenMonitorSessionDetail;
const WINDOW_BEHAVIOR_VALUES = ['floating', 'normal', 'desktop'];
const deviceAccent = '#73bdf5';
const deviceStaleColor = '#8c97a7';
const baseBreakdownOrder = ['tool', 'model'];
const VIEW_DISPLAY_OPTIONS = [
  { id: 'home', labelKey: 'views.home' },
  { id: 'limits', labelKey: 'views.limits' },
  { id: 'tool', labelKey: 'views.tool' },
  { id: 'model', labelKey: 'views.model' }
];
const viewPeriodValues = new Set(fixedPeriodRangesApi.PERIOD_TAB_OPTIONS);
const viewBreakdownValues = new Set(['home', ...baseBreakdownOrder, 'limits']);
const HOME_MODULE_OPTIONS = [
  { id: 'limits', labelKey: 'home.limits', viewId: 'limits' },
  { id: 'tool', labelKey: 'home.tools', viewId: 'tool' },
  { id: 'model', labelKey: 'home.models', viewId: 'model' }
];
const pluginViewsApi = window.TokenMonitorPluginViews;
const pluginPlacementsApi = window.TokenMonitorPluginPlacements;
// Assigned in the Plugins block below; read lazily by Home, tray and settings.
let pluginViewHost = null;
let pluginContent = null;
let pluginMainPages = null;
function pluginPageOptions() { return window.TokenMonitorPluginMainPages?.entries(state.pluginCatalog) || []; }
const VIEW_SWITCHER_LONG_PRESS_MS = 420;
const VIEW_SWITCHER_HOVER_CLOSE_MS = 160;
const VIEW_ICON_CLASSES = {
  home: 'view-icon-home',
  tool: 'view-icon-tool',
  status: 'view-icon-status',
  device: 'view-icon-device',
  model: 'view-icon-model',
  project: 'view-icon-project',
  session: 'view-icon-session',
  limits: 'view-icon-limits',
  trends: 'view-icon-trends',
  subscriptions: 'view-icon-subscriptions'
};
// Mirrors SERVICE_STATUS_PROVIDERS in src/electron/serviceStatus.js — same ids,
// labels and order — so the rows and the settings list render before the first
// fetch. The two lists must stay in sync.
const SERVICE_STATUS_PLACEHOLDERS = [
  { id: 'claude', label: 'Claude', pageUrl: 'https://status.claude.com' },
  { id: 'openai', label: 'OpenAI', pageUrl: 'https://status.openai.com' },
  { id: 'opencode', label: 'OpenCode', pageUrl: 'https://status.opencode.ai' },
  { id: 'cursor', label: 'Cursor', pageUrl: 'https://status.cursor.com' },
  { id: 'factory', label: 'Factory Droid', pageUrl: 'https://status.factory.ai' },
  { id: 'kimi', label: 'Kimi', pageUrl: 'https://status.moonshot.cn' },
  { id: 'github', label: 'Copilot', pageUrl: 'https://www.githubstatus.com' },
  { id: 'zed', label: 'Zed', pageUrl: 'https://status.zed.dev' },
  { id: 'deepseek', label: 'DeepSeek', pageUrl: 'https://status.deepseek.com' },
  { id: 'devin', label: 'Devin', pageUrl: 'https://www.devinstatus.com' },
  { id: 'minimax', label: 'MiniMax (China)', pageUrl: 'https://status.minimaxi.com' },
  { id: 'minimax-intl', label: 'MiniMax (International)', pageUrl: 'https://status.minimax.io' }
];
const SERVICE_PROVIDER_OPTIONS = SERVICE_STATUS_PLACEHOLDERS.map((entry) => ({ id: entry.id, label: entry.label }));
const serviceStatusProviderPreferencesApi = window.TokenMonitorServiceStatusProviderPreferences;
const REFRESH_BUTTON_FEEDBACK_MS = 700;
const LIVE_TOKEN_RATE_ACTIVE_MS = 8000;
const LIVE_TOKEN_RATE_CLEAR_MS = 3 * 60 * 1000;
const CODEX_PENDING_ACTIVE_GRACE_MS = 30000;
const initialFloatingBubble = window.__TOKEN_MONITOR_INITIAL_FLOATING_BUBBLE__ || { collapsed: false, side: null };
const initialViewState = window.__TOKEN_MONITOR_INITIAL_VIEW_STATE__ || {};
let initialBreakdownPreferenceApplied = typeof initialViewState.breakdown === 'string';

function normalizeInitialViewValue(value, allowed, fallback) {
  const raw = String(value || '').trim();
  return allowed.has(raw) || (allowed === viewBreakdownValues && pluginPlacementsApi.isHomeToken(raw)) ? raw : fallback;
}

const state = { period: normalizeInitialViewValue(initialViewState.period, viewPeriodValues, 'today'), appUpdate: null, breakdown: normalizeInitialViewValue(initialViewState.breakdown, viewBreakdownValues, 'home'), viewSwitcherOpen: false, viewSwitcherHasOpened: false, limitDetailTooltipHasOpened: false, settings: null, windowVisible: new URLSearchParams(window.location.search).get('windowHidden') !== '1', stats: null, homeHistory: null, homeHistoryBusy: false, homeHistoryRequested: false, homeHistorySignature: '', homeHistoryRetries: 0, homeHistoryRetryTimer: null, homeActivityScrollLeft: null, homeActivityFollowEnd: true, homeActivityResizeObserver: null, serviceStatus: null, serviceStatusBusy: false, trendsActivating: false, mainSettingsView: 'home', homeLimitProvidersOpen: false, homeLimitSettingsExpanded: false, limitProviderSettingsExpanded: '', clientHealthExpanded: '', clientSources: clientSourceCacheApi.createClientSourceCache(), clientSourcesKey: '', clientSourcesRequest: 0, subscriptionEditingId: '', subscriptionEditor: null, subscriptionSaved: false, subscriptionFormBase: null, subscriptionEditorTransitionId: 0, subscriptionsShowEnded: false, subscriptionsEndedOpen: new Set(), subscriptionsHeroScope: 'month', serviceStatusTicker: null, refreshTimer: null, refreshBusy: false, refreshFeedbackTimer: null, currentTotal: 0, rowSignature: '', streamConnected: false, streamFailure: null, mode: 'idle', appInfo: null, systemDarkUi: false, tokscaleStatus: null, hubInfo: null, hubBuildStatus: null, cursorAccount: { status: null, error: '' }, cursorAccountExpanded: false, codexAccountExpanded: false, codexAccountError: '', codexSignInBusy: false, codexSignInFlowId: '', codexLoginUrl: '', codexLoginStatus: '', codexLoginOutput: '', codexWorkspaceChoices: [], codexWorkspaceId: '', codexActiveAccount: null, codexPendingActiveAccount: null, codexPendingActiveAccountUntil: 0, codexPendingActiveAccountTimer: null, customPricingExpanded: false, claudeAccountExpanded: false, claudePendingCheckSince: 0, opencodeProfileCount: 0, opencodeCookieExpanded: false, thirdPartyProfileCount: 0, thirdPartyAccountExpanded: false, deepseekAccountExpanded: false, deepseekPendingCheckSince: 0, minimaxAccountExpanded: false, factoryAccountExpanded: false, factoryPendingCheckSince: 0, clineAccountExpanded: false, clinePendingCheckSince: 0, zaiAccountExpanded: false, zaiPendingCheckSince: 0, zaiteamAccountExpanded: false, zaiteamPendingCheckSince: 0, volcengineAccountExpanded: false, volcenginePendingCheckSince: 0, qoderAccountExpanded: false, qoderPendingCheckSince: 0, kimiAccountExpanded: false, kimiPendingCheckSince: 0, ollamaAccountExpanded: false, ollamaPendingCheckSince: 0, mimoAccountExpanded: false, mimoAccountError: '', antigravityAccountExpanded: false, antigravityAccountError: '', antigravitySignInBusy: false, antigravityQuotaSourcePending: '', workbuddyAccountExpanded: false, workbuddyAccountError: '', workbuddySignInBusy: false, workbuddyCancelBusy: false, workbuddyMutationBusy: false, workbuddyLoginAttempt: 0, workbuddyLoginStatusKey: '', workbuddyAccountsRevision: 0, floatingBubble: initialFloatingBubble, suppressInitialNumberAnimation: window.__TOKEN_MONITOR_SUPPRESS_INITIAL_NUMBER_ANIMATION__ === true, openSession: null, detailSort: 'time', recordingWindowShortcut: false, windowShortcutInvalid: false, toolSearchQuery: '', limitProviderSearchQuery: '', accountPanelMessages: {} };
state.devinAccountExpanded = false;
state.devinPendingCheckSince = 0;
state.icloudStatus = null;
state.repositoryStars = null;
state.zedAccountExpanded = false;
state.zedPendingCheckSince = 0;
state.toolDetailMode = 'tokens';
state.codexResetForecast = null;
state.codexResetForecastBusy = false;
state.codexResetForecastRequestedAt = 0;
state.codexResetForecastRetryTimer = null;
state.untrackedWithData = [];
state.untrackedWithDataProbed = null;
state.untrackedWithDataPathsKey = '';
state.untrackedWithDataRequest = 0;
state.toolPreferenceRenderSignature = '';
state.toolPreferenceDetailSignature = '';
state.toolPreferenceSourceSignature = '';
state.customScanPathErrors = new Map();
state.limitProviderRenderSignature = '';
state.limitPanelRenderSignature = '';
state.settingsPushRevision = 0;
state.limitProviderSelectionRevision = 0;
state.pendingLimitProviderSelection = null;
state.homeHistoryLoadedSignature = '';
state.homeHistoryRetrySignature = '';
state.homeReturnVisible = false;
state.appUpdateNotesPresentedVersion = '';
state.periodMotionActive = false;
state.animateBarsFromZero = false;
state.animateChartsOnRender = true;
state.fixedPeriodHistory = null;
state.fixedPeriodHistoryBusy = false;
state.fixedPeriodHistoryRequested = false;
state.fixedPeriodHistoryFailed = false;
state.fixedPeriodHistorySignature = '';
state.fixedPeriodHistoryRetries = 0;
state.fixedPeriodHistoryRetrySignature = '';
state.fixedPeriodHistoryRetryTimer = null;
state.fixedPeriodHistoryPromise = null;
state.fixedPeriodHistoryCoordinator = null;
state.fixedPeriodSnapshot = null;
// Set while a fixed range is still loading: views keep their shape with pulsing
// ghosts under this reason instead of giving the page over to one line of text.
state.periodLoadingReason = '';
state.syncedFixedPeriod = null;
state.syncedFixedPeriodCache = new Map();
state.syncedFixedPeriodWarmup = null;
state.periodMenuOpen = false;
state.sessionToolFilter = '';
state.sessionPage = 0;
state.sessionPagerSignature = '';
state.sessionSearchOpen = false;
state.sessionSearchQuery = '';
state.sessionSort = 'recent';
state.sessionRowsCache = null;
let directBreakdownOverride = null;
state.homeActivitySettingsExpanded = false;
const defaultAppearance = { glassOpacity: 85, glassBlur: 0, backgroundImageOpacity: 28, zoomFactor: 1, systemGlass: false, windowsBackdrop: 'acrylic', macBackdrop: 'vibrancy', reduceMotion: 'system', tokenNumberAnimation: 'roll', showLiveDot: true, showToolIcons: true, titleIconOnly: true, showCompactTotalTokens: true, detailTokensUseCompactUnits: true, showLiveTokenRate: true, liveTokenRateScope: 'all', compactTokenUnits: 'western', settingsInTitlebar: false };
let nativeMaterialState = glassRenderingApi.normalizeNativeMaterialState();
let nativeMaterialRevision = 0;
let appearancePreview = {};
// Writes still in flight. Main applies the native material before it broadcasts
// the saved settings, so a material push landing in between must not repaint
// the appearance controls from the settings that write is replacing.
const pendingSettingsPatches = new Set();
let viewSwitcherLongPressTimer = null;
let viewSwitcherLongPressTriggered = false;
let viewSwitcherHoverCloseTimer = null;
let viewSwitcherRenderKey = '';
function startTokenRateBoost(event) {
  if (!tokenRateBoost.start(event)) return;
  try { event.currentTarget?.setPointerCapture?.(event.pointerId); } catch (_) {}
}
function suppressTokenRateClickAfterHold(event) {
  if (!tokenRateBoost.consumeClick()) return;
  event.stopImmediatePropagation();
}
function scrollSessionTools(direction) {
  els.sessionToolFilterItems.scrollBy({
    left: direction * els.sessionToolFilterItems.clientWidth * 0.75,
    behavior: prefersReducedMotion() ? 'instant' : 'smooth'
  });
}
function setSessionSearchOpen(open, { focus = false } = {}) {
  const next = Boolean(open);
  if (next !== state.sessionSearchOpen) {
    state.sessionSearchOpen = next;
    if (!next) state.sessionSearchQuery = '';
    state.sessionPage = 0;
    els.breakdown.scrollTop = 0;
    state.rowSignature = '';
    syncSessionSearchChrome();
  }
  if (next && focus) els.sessionSearchInput?.focus({ preventScroll: true });
}
const els = {
  liveTokenRateCard: document.getElementById('liveTokenRateCard'),
  widgetQuotaZone: document.getElementById('widgetQuotaZone'),
  liveTokenRateCardBody: document.getElementById('liveTokenRateCardBody'),
  sessionToolSubtotal: document.getElementById('sessionToolSubtotal'),
  sessionToolSubtotalLabel: document.getElementById('sessionToolSubtotalLabel'),
  sessionToolSubtotalShare: document.getElementById('sessionToolSubtotalShare'),
  sessionToolSubtotalTokens: document.getElementById('sessionToolSubtotalTokens'),
  sessionToolSubtotalCost: document.getElementById('sessionToolSubtotalCost'),
  shell: document.querySelector('.shell'),
  status: document.getElementById('status'),
  liveDot: document.getElementById('liveDot'),
  tokenRateReveal: document.getElementById('tokenRateReveal'),
  liveTokenRate: document.getElementById('liveTokenRate'),
  liveTokenRateValue: document.getElementById('liveTokenRateValue'),
  totalTokens: document.getElementById('totalTokens'),
  totalTokensCompact: document.getElementById('totalTokensCompact'),
  cost: document.getElementById('cost'),
  homePanel: document.getElementById('homePanel'),
  breakdown: document.getElementById('breakdown'),
  sessionPagerHost: document.getElementById('sessionPagerHost'),
  sessionToolFilter: document.getElementById('sessionToolFilter'),
  sessionToolFilterItems: document.getElementById('sessionToolFilterItems'),
  sessionToolPrevious: document.getElementById('sessionToolPrevious'),
  sessionToolNext: document.getElementById('sessionToolNext'),
  serviceStatusPanel: document.getElementById('serviceStatusPanel'),
  limitsPanel: document.getElementById('limitsPanel'),
  trendsPanel: document.getElementById('trendsPanel'),
  subscriptionTotalPanel: document.getElementById('subscriptionTotalPanel'),
  subscriptionsPanel: document.getElementById('subscriptionsPanel'),
  viewSwitcher: document.getElementById('viewSwitcher'),
  pinButton: document.getElementById('pinButton'),
  utilityActions: document.getElementById('utilityActions'),
  settingsButton: document.getElementById('settingsButton'),
  settingsPanel: document.getElementById('settingsPanel'),
  languageInput: document.getElementById('languageInput'),
  showLimitUsedInputs: Array.from(document.querySelectorAll('input[name="showLimitUsed"]')),
  floatingBubbleTriggerInputs: Array.from(document.querySelectorAll('input[name="floatingBubbleTrigger"]')),
  floatingBubbleContent: document.getElementById('floatingBubbleContent'),
  discordRpcInput: document.getElementById('discordRpcInput'),
  refreshButton: document.getElementById('refreshButton'),
  minButton: document.getElementById('minButton'),
  closeButton: document.getElementById('closeButton'),
  floatingBubbleTab: document.getElementById('floatingBubbleTab'),
  subscriptionList: document.getElementById('subscriptionList'),
  subscriptionAddForm: document.getElementById('subscriptionAddForm'),
  subscriptionAddToggle: document.getElementById('subscriptionAddToggle'),
  subscriptionAddDetails: document.getElementById('subscriptionAddDetails'),
  subscriptionEditorHost: document.getElementById('subscriptionEditorHost'),
  subscriptionNote: document.getElementById('subscriptionNote'),
  subscriptionOrphanNotice: document.getElementById('subscriptionOrphanNotice'),
  subscriptionOrphanText: document.getElementById('subscriptionOrphanText'),
  subscriptionOrphanAdopt: document.getElementById('subscriptionOrphanAdopt'),
  subscriptionOrphanDiscard: document.getElementById('subscriptionOrphanDiscard'),
  subscriptionSyncError: document.getElementById('subscriptionSyncError'),
  subscriptionTotalRow: document.getElementById('subscriptionTotalRow'),
  subscriptionEndedToggle: document.getElementById('subscriptionEndedToggle'),
  subscriptionCloseEditor: document.getElementById('subscriptionCloseEditor'),
  subscriptionSheet: document.getElementById('subscriptionSheet'),
  subscriptionScopeTabs: document.getElementById('subscriptionScopeTabs')
};
Object.assign(els, {
  openDashboardButton: document.getElementById('openDashboardButton'),
  sessionSortToggle: document.getElementById('sessionSortToggle'),
  sessionSearchToggle: document.getElementById('sessionSearchToggle'),
  sessionSearchHost: document.getElementById('sessionSearchHost'),
  sessionSearchInput: document.getElementById('sessionSearchInput'),
  sessionSearchClear: document.getElementById('sessionSearchClear'),
  sessionSearchStatus: document.getElementById('sessionSearchStatus'),
  fixedPeriodMessage: document.getElementById('fixedPeriodMessage'),
  toolDetailFooter: document.getElementById('toolDetailFooter'),
  toolDetailFooterTokens: document.getElementById('toolDetailFooterTokens'),
  toolDetailFooterModels: document.getElementById('toolDetailFooterModels'),
  projectBreakdownFooter: document.getElementById('projectBreakdownFooter'),
  projectBreakdownFooterTools: document.getElementById('projectBreakdownFooterTools'),
  projectBreakdownFooterModels: document.getElementById('projectBreakdownFooterModels'),
  monthPeriodMenu: document.getElementById('monthPeriodMenu'),
  monthPeriodTab: document.getElementById('monthPeriodTab'),
  pricingCatalogWarning: document.getElementById('pricingCatalogWarning')
});
Object.assign(els, {
  appTitleMark: document.querySelector('.app-title-mark'),
  viewBackRow: document.getElementById('viewBackRow'),
  backHomeButton: document.getElementById('backHomeButton'),
  systemGlassInputs: Array.from(document.querySelectorAll('input[name="systemGlassOption"]')),
  notchShapeInputs: Array.from(document.querySelectorAll('input[name="notchShape"]')),
  notchHoverActionInputs: Array.from(document.querySelectorAll('input[name="notchHoverAction"]')),
  notchSizeInputs: Array.from(document.querySelectorAll('input[name="notchSize"]')),
  edgeDockSideInputs: Array.from(document.querySelectorAll('input[name="edgeDockSide"]')),
  edgeDockModeInputs: Array.from(document.querySelectorAll('input[name="edgeDockMode"]')),
  edgeDockTriggerRangeInputs: Array.from(document.querySelectorAll('input[name="edgeDockTriggerRange"]')),
  edgeDockBubbleSizeInputs: Array.from(document.querySelectorAll('input[name="edgeDockBubbleSize"]')),
  edgeDockSizeInputs: Array.from(document.querySelectorAll('input[name="edgeDockSize"]')),
  icloudModeOption: document.querySelector('#hubModeOptions option[value="icloud"]'),
  reduceMotionInputs: Array.from(document.querySelectorAll('input[name="reduceMotionOption"]')),
  startupGroup: document.getElementById('startupGroup'),
  startAtLoginInput: document.getElementById('startAtLoginInput'),
  startupNote: document.getElementById('startupNote'),
  appUpdatePill: document.getElementById('appUpdatePill'),
  appUpdatePillAction: document.getElementById('appUpdatePillAction'),
  appUpdatePillProgress: document.getElementById('appUpdatePillProgress'),
  appUpdatePopover: document.getElementById('appUpdatePopover'),
  appUpdatePopoverTitle: document.getElementById('appUpdatePopoverTitle'),
  appUpdatePopoverSubtitle: document.getElementById('appUpdatePopoverSubtitle'),
  appUpdatePopoverBody: document.getElementById('appUpdatePopoverBody'),
  appUpdatePopoverDismiss: document.getElementById('appUpdatePopoverDismiss'),
  appUpdateInstalled: document.getElementById('appUpdateInstalled'),
  appUpdateCheckedAt: document.getElementById('appUpdateCheckedAt'),
  automaticAppUpdatesRow: document.getElementById('automaticAppUpdatesRow'),
  automaticAppUpdatesInput: document.getElementById('automaticAppUpdatesInput'),
  automaticAppUpdatesNote: document.getElementById('automaticAppUpdatesNote'),
  appUpdateLatest: document.getElementById('appUpdateLatest'),
  appUpdateCheckButton: document.getElementById('appUpdateCheckButton'),
  appUpdateViewReleaseButton: document.getElementById('appUpdateViewReleaseButton'),
  appUpdateNotes: document.getElementById('appUpdateNotes'),
  appUpdateNotesToggle: document.getElementById('appUpdateNotesToggle'),
  appUpdateNotesDetails: document.getElementById('appUpdateNotesDetails'),
  appUpdateNotesTitle: document.getElementById('appUpdateNotesTitle'),
  appUpdateNotesBody: document.getElementById('appUpdateNotesBody'),
  appUpdateMessage: document.getElementById('appUpdateMessage'),
  showLiveTokenRateInput: document.getElementById('showLiveTokenRateInput'),
  compactTokenUnitsRow: document.getElementById('compactTokenUnitsRow'),
  compactTokenUnitsInput: document.getElementById('compactTokenUnitsInput'),
  subscriptionsSettingsSummary: document.getElementById('subscriptionsSettingsSummary'),
  sessionDetail: document.getElementById('session-detail'),
  sessionDetailHead: document.getElementById('session-detail-head')
});

function toggleAccordionRow(row) {
  const isExpanded = row.classList.contains('expanded');
  document.querySelectorAll('.row.expanded').forEach((other) => {
    other.classList.remove('expanded');
    other.querySelector('.row-accordion-inner').inert = true;
    other.querySelector('.row-head')?.setAttribute('aria-expanded', 'false');
  });
  if (!isExpanded) {
    row.querySelector('.row-accordion-inner').inert = false;
    row.classList.add('expanded');
    row.querySelector('.row-head')?.setAttribute('aria-expanded', 'true');
    renderActiveToolDetail();
  }
  renderToolDetailFooter();
  renderProjectBreakdownFooter();
}

document.addEventListener('click', (event) => {
  if (event.target.closest('button, a, input, select, textarea, .antigravity-tool-accounts, [data-detail-token-toggle="true"]')) return;
  const row = event.target.closest('.row.has-accordion');
  if (row) toggleAccordionRow(row);
});

document.addEventListener('keydown', (event) => {
  if (event.target.closest('[data-detail-token-toggle="true"]')) return;
  const row = event.target.closest('.row-head')?.closest('.row.has-accordion');
  if (!row || (event.key !== 'Enter' && event.key !== ' ')) return;
  event.preventDefault();
  toggleAccordionRow(row);
});

els.toolDetailFooterTokens.addEventListener('click', () => setActiveToolDetailMode('tokens'));
els.toolDetailFooterModels.addEventListener('click', () => setActiveToolDetailMode('models'));
els.projectBreakdownFooterTools.addEventListener('click', () => { void saveSettings({ projectBreakdownMode: 'tool' }).catch(() => {}); });
els.projectBreakdownFooterModels.addEventListener('click', () => { void saveSettings({ projectBreakdownMode: 'model' }).catch(() => {}); });

document.addEventListener('pointerdown', (event) => {
  if (state.viewSwitcherOpen && !event.target.closest('#viewSwitcher')) {
    setViewSwitcherOpen(false);
  }
});

document.addEventListener('pointerup', (event) => {
  releaseTokenRateBoost(event);
  clearViewSwitcherLongPress();
  if (viewSwitcherLongPressTriggered) {
    setTimeout(() => { viewSwitcherLongPressTriggered = false; }, 0);
  }
});

document.addEventListener('pointercancel', (event) => {
  cancelTokenRateBoost(event);
  clearViewSwitcherLongPress();
  viewSwitcherLongPressTriggered = false;
});

function preferredLanguages() {
  return navigator.languages?.length ? navigator.languages : [navigator.language || 'en'];
}

function currentLanguage() {
  return i18n.normalizeLanguage(state.settings?.language || 'auto');
}

function currentLocale() {
  return i18n.resolveLocale(state.settings?.locale || currentLanguage(), preferredLanguages());
}

function currentCalendarLocale() {
  return state.settings?.calendarLocale || i18n.resolveRegionalLocale([...preferredLanguages(), state.settings?.locale]);
}

function effectiveCompactTokenUnits() {
  return compactTokenApi.effectiveCompactTokenUnits(state.settings?.compactTokenUnits, currentLocale());
}

function compactTokenDisplayOptions() {
  return { ...(state.settings || {}), locale: currentLocale() };
}

function t(key, params) {
  return i18n.translate(currentLocale(), key, params, state.appInfo?.platform);
}

const codexAccountControl = codexAccountControlApi.createCodexAccountControl({
  document,
  requestAnimationFrame,
  translate: t,
  switchAccount: (accountId) => window.tokenMonitor.codex.switchSystemAccount(accountId),
  requestRender: () => {
    renderLimits();

  },
  onSwitchSuccess: (result) => {
    state.settings.codexManagedAccounts = result.accounts || state.settings.codexManagedAccounts || [];
    applyCodexOptimisticActiveAccount(result.activeAccount);
  },
  onPostSwitchError: (error) => {
    console.log(`[codex] post-switch update failed: ${error?.message || error}`);
  }
});

window.TokenMonitorContentBlur.create({ document, window, root: els.shell });

function applySettingsTranslations() {
  if (els.languageInput) els.languageInput.value = currentLanguage();
  i18n.applyTranslations(document, currentLocale(), state.appInfo?.platform);

}
let settingsScrollInteractionRevision = 0;
let preservingSettingsPanelScroll = false;

function formatNumber(value) { return Math.round(Number(value || 0)).toLocaleString('en-US'); }
function formatCompact(value, unitSystem, locale) {
  return compactTokenApi.formatCompactTokens(
    value,
    unitSystem === undefined ? effectiveCompactTokenUnits() : unitSystem,
    locale === undefined ? currentLocale() : locale
  );
}
function updateTotalCompact(value) {
  if (!els.totalTokensCompact) return;
  const num = Math.round(Number(value || 0));
  const unitSystem = effectiveCompactTokenUnits();
  const threshold = compactTokenApi.compactTokenUnitThreshold(unitSystem, currentLocale());
  if (state.settings?.showCompactTotalTokens !== true || Math.abs(num) < threshold) {
    hideTotalCompact();
  } else {
    els.totalTokensCompact.textContent = `≈ ${formatCompact(num, unitSystem, currentLocale())}`;
    els.totalTokensCompact.classList.remove('hidden');
  }
  fitTotalNumber();
}
function hideTotalCompact() {
  if (!els.totalTokensCompact) return;
  els.totalTokensCompact.textContent = '';
  els.totalTokensCompact.classList.add('hidden');
}
function isDetailCompactEnabled() {
  return state.settings?.detailTokensUseCompactUnits === true;
}
function formatDetailTokens(value) {
  return detailTokenDisplayApi.formatDetailTokens(value);
}
function detailTokenDisplaySignature() {
  return detailTokenDisplayApi.stateSignature();
}
function captureDetailTokenFocus() {
  const active = document.activeElement;
  if (!active || active.dataset?.detailTokenToggle !== 'true') return null;
  const host = state.openSession ? els.sessionDetail : els.breakdown;
  if (!host || !host.contains?.(active)) return null;
  const row = active.closest?.('.row[data-key]');
  if (row) {
    const tokens = Array.from(row.querySelectorAll('[data-detail-token-toggle="true"]'));
    const index = tokens.indexOf(active);
    if (index >= 0) return { host, rowKey: row.dataset.key, index };
  }
  const tokens = Array.from(host.querySelectorAll('[data-detail-token-toggle="true"]'));
  const index = tokens.indexOf(active);
  return index >= 0 ? { host, rowKey: '', index } : null;
}
function restoreDetailTokenFocus(anchor) {
  if (!anchor) return;
  const scope = anchor.rowKey
    ? Array.from(anchor.host.querySelectorAll('.row[data-key]')).find((row) => row.dataset.key === anchor.rowKey)
    : anchor.host;
  const target = scope?.querySelectorAll('[data-detail-token-toggle="true"]')?.[anchor.index];
  if (target && document.activeElement !== target) {
    target.focus?.({ preventScroll: true });
  }
}
function refreshDetailTokenViews() {
  const focusAnchor = captureDetailTokenFocus();
  settleRowNumberAnimations();
  if (state.openSession?.kind === 'session-group') {
    renderSessionGroupDetail(state.openSession);
    restoreDetailTokenFocus(focusAnchor);
    return;
  }
  if (state.openSession?.detail) {
    renderSessionDetail({ detail: state.openSession.detail, preserveScroll: true });
    restoreDetailTokenFocus(focusAnchor);
    return;
  }
  if (state.stats && ['tool', 'model', 'project', 'device', 'session'].includes(state.breakdown)) {
    render();
    restoreDetailTokenFocus(focusAnchor);
  }
}
function decorateDetailTokenElement(el, value, options = {}) {
  const exactText = options.exactText !== undefined ? String(options.exactText) : formatNumber(value);
  detailTokenDisplayApi.decorateTokenElement(el, exactText, {
    ...(options.enabled !== undefined ? { enabled: options.enabled } : {}),
    exactHint: t('detail.tokens.clickForExact'),
    compactHint: t('detail.tokens.clickForCompact')
  });
}
detailTokenDisplayApi.configure({
  isEnabled: isDetailCompactEnabled,
  getUnitSystem: effectiveCompactTokenUnits,
  getLocale: currentLocale,
  formatExact: formatNumber,
  formatCompact: (value, unitSystem, locale) => formatCompact(value, unitSystem, locale),
  onToggle: refreshDetailTokenViews
});
function currentTokenRateValue() {
  const period = state.stats?.periods?.[state.period];
  const burn = state.settings?.tokenRateMode === 'burn';
  return {
    burn,
    mode: burn ? 'burn' : 'speed',
    rate: burn ? tokenBurnPerMinute(period) : tokenRatePerSecond(period)
  };
}
const tokenRateBoost = tokenRateApi.createTokenRateBoostController({
  readValue: currentTokenRateValue,
  canStart: () => els.shell?.classList.contains('title-icon-only') || els.shell?.classList.contains('title-collapsed'),
  prefersReducedMotion,
  onChange: renderTitleTokenRate
});
let widgetLiveRate = { sample: null, history: [] };
let liveTokenRateRenderPending = false;
const displayLiveTokenRateTrackers = new Map();
const displayLiveTokenRateContexts = new Map();
let displayLiveTokenRateExpiryTimer = null;
let liveTokenRateAnimationTimer = null;
let liveTokenRateRenderedRevision = 0;

function effectiveLiveTokenRateScope() {
  const hubMode = state.settings?.hubMode;
  const syncMode = tokenRateApi.isSharedSyncMode(hubMode);
  return syncMode && state.settings?.liveTokenRateScope !== 'device' ? 'all' : 'device';
}

function displayLiveTokenRateItems() {
  return trayLayoutApi.liveTokenRateItemsForSurfaces([
    {
      enabled: state.settings?.showTrayIcon !== false,
      content: state.settings?.trayContent,
      layout: state.settings?.trayCustomLayout
    },
    {
      enabled: state.settings?.floatingBubbleEnabled === true,
      content: state.settings?.floatingBubbleContent,
      layout: state.settings?.floatingBubbleCustomLayout
    },
    {
      enabled: state.appInfo?.platform === 'darwin' && state.settings?.notchEnabled === true && state.settings?.notchSummaryMode === 'custom',
      content: 'custom',
      layout: state.settings?.notchCustomLayout
    }
  ]);
}

function effectiveDisplayLiveTokenRateScope(scope) {
  const hubMode = state.settings?.hubMode;
  const syncMode = tokenRateApi.isSharedSyncMode(hubMode);
  return syncMode && scope === 'all' ? 'all' : 'device';
}

function clearDisplayLiveTokenRateExpiryTimer() {
  if (displayLiveTokenRateExpiryTimer) clearTimeout(displayLiveTokenRateExpiryTimer);
  displayLiveTokenRateExpiryTimer = null;
}

function scheduleDisplayLiveTokenRateExpiry() {
  clearDisplayLiveTokenRateExpiryTimer();
  const expiries = [...displayLiveTokenRateTrackers.values()]
    .map((tracker) => tracker.nextExpiryAt())
    .filter((value) => Number.isFinite(value));
  if (!expiries.length) return;
  displayLiveTokenRateExpiryTimer = setTimeout(() => {
    displayLiveTokenRateExpiryTimer = null;
    void maybeUpdateBarsIcon({ refreshComposers: false });
    renderFloatingBubbleContent();
    scheduleDisplayLiveTokenRateExpiry();
  }, Math.max(0, Math.min(...expiries) - Date.now()) + 10);
}

function resetDisplayLiveTokenRateTracking() {
  displayLiveTokenRateTrackers.clear();
  displayLiveTokenRateContexts.clear();
  clearDisplayLiveTokenRateExpiryTimer();
}

function observeDisplayLiveTokenRates(stats) {
  const items = displayLiveTokenRateItems();
  if (!items.length) {
    resetDisplayLiveTokenRateTracking();
    return false;
  }

  const scopes = new Set(items.map((item) => effectiveDisplayLiveTokenRateScope(item.rateScope)));
  let changed = false;
  for (const scope of scopes) {
    const selection = tokenRateApi.selectLiveTokenRatePeriods(
      stats,
      state.settings?.deviceId,
      state.settings?.hubMode,
      scope
    );
    const context = [
      state.mode,
      state.settings?.hubMode || '',
      state.settings?.hubUrl || '',
      state.settings?.deviceId || '',
      state.settings?.clients || '',
      scope,
      selection.source
    ].join('|');
    let tracker = displayLiveTokenRateTrackers.get(scope);
    if (!tracker) {
      tracker = tokenRateApi.createLiveTokenRateGroupTracker({
        now: () => Date.now(),
        activeMs: LIVE_TOKEN_RATE_ACTIVE_MS,
        clearMs: LIVE_TOKEN_RATE_CLEAR_MS
      });
      displayLiveTokenRateTrackers.set(scope, tracker);
    }
    if (displayLiveTokenRateContexts.get(scope) !== context) {
      displayLiveTokenRateContexts.set(scope, context);
      tracker.reset(selection.entries);
      changed = true;
    } else {
      changed = tracker.observe(selection.entries).changed || changed;
    }
  }
  for (const scope of [...displayLiveTokenRateTrackers.keys()]) {
    if (scopes.has(scope)) continue;
    displayLiveTokenRateTrackers.delete(scope);
    displayLiveTokenRateContexts.delete(scope);
    changed = true;
  }
  scheduleDisplayLiveTokenRateExpiry();
  return changed;
}

function displayLiveTokenRateSamples() {
  const device = displayLiveTokenRateTrackers.get('device')?.getSample() || null;
  const all = effectiveDisplayLiveTokenRateScope('all') === 'all'
    ? displayLiveTokenRateTrackers.get('all')?.getSample() || null
    : device;
  return { all, device };
}

function formatLiveTokenRate(value) {
  const rate = Math.max(0, Number(value) || 0);
  if (rate > 0 && rate < 0.1) return '<0.1';
  if (rate > 0 && rate < 1) {
    return rate.toLocaleString(currentLocale(), { maximumFractionDigits: 1 });
  }
  return formatCompact(rate, effectiveCompactTokenUnits(), currentLocale());
}

function bindLiveTokenRateCard(button, card, body, prepareCard) {
  let pointerInteraction = false;
  const matches = selector => button.matches(selector) || card.matches(selector);
  const open = () => {
    if (card.matches(':popover-open')) return;
    prepareCard();
    card.showPopover();
  };
  const dismiss = () => {
    if (card.contains(button.ownerDocument.activeElement)) button.focus({ preventScroll: true });
    card.hidePopover();
  };
  const closeOutside = ({ relatedTarget, type }) => {
    if (relatedTarget instanceof Node && (button.contains(relatedTarget) || card.contains(relatedTarget))) return;
    const keepOpen = type === 'pointerleave'
      ? !pointerInteraction && matches(':focus-visible, :has(:focus-visible)')
      : matches(':hover');
    if (keepOpen) return;
    if (type === 'pointerleave') dismiss();
    else card.hidePopover();
  };
  const onKeyDown = event => {
    pointerInteraction = false;
    if (!card.matches(':popover-open')) return;
    if (body.scrollHeight <= body.clientHeight) return;
    const offsets = { ArrowUp: -24, ArrowDown: 24, PageUp: -body.clientHeight, PageDown: body.clientHeight };
    const offset = offsets[event.key];
    if (typeof offset !== 'number') return;
    event.preventDefault();
    body.scrollTop += offset;
  };
  button.addEventListener('pointerenter', open);
  button.addEventListener('focusin', () => {
    pointerInteraction = false;
    open();
  });
  const onPointerDown = () => { pointerInteraction = true; };
  // Hover can open the card while a different control owns keyboard focus.
  button.ownerDocument.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing || !card.matches(':popover-open')) return;
    dismiss();
  }, true);
  for (const target of [button, card]) {
    target.addEventListener('pointerdown', onPointerDown);
    target.addEventListener('pointerleave', closeOutside);
    target.addEventListener('focusout', closeOutside);
    target.addEventListener('keydown', onKeyDown);
  }
}

function renderLiveTokenRate(openingCard = false) {
  liveTokenRateRenderPending = isRendererWindowHidden();
  if (liveTokenRateRenderPending) return;
  if (!els.liveTokenRate || !els.liveTokenRateValue) return;
  const enabled = state.settings?.showLiveTokenRate === true;
  els.liveTokenRate.classList.toggle('hidden', !enabled);
  syncLiveTokenRateFooterState();
  if (!enabled) return;

  const burn = state.settings?.tokenRateMode === 'burn';
  const { sample, history } = widgetLiveRate;
  const mode = burn ? 'burn' : 'speed';
  const cardApi = window.TokenMonitorLiveRateCard;
  const details = cardApi.describe({ t, locale: currentLocale(), compactUnits: effectiveCompactTokenUnits(), sample, mode });
  if (openingCard || els.liveTokenRateCard.matches(':popover-open')) {
    const body = els.liveTokenRateCardBody;
    const scrollTop = openingCard ? 0 : body.scrollTop;
    const next = body.ownerDocument.createElement('div');
    const { figure, title } = cardApi.render(next, { t, details, history });
    title.id = 'liveTokenRateCardTitle';
    window.TokenMonitorPressActivation.activateOnPress(figure, toggleTokenRateMode);
    rendererDom.reconcileChildren(body, [...next.childNodes]);
    body.scrollTop = scrollTop;
  }
  const { reading, secondary, entries } = details;
  const idle = !sample || sample.idle === true;
  els.liveTokenRateValue.textContent = burn ? details.value + '/m' : reading;
  els.liveTokenRate.dataset.mode = mode;
  els.liveTokenRate.classList.toggle('is-idle', idle);
  if (idle) els.liveTokenRate.classList.remove('is-fresh');
  const scope = t(effectiveLiveTokenRateScope() === 'all'
    ? 'settings.appearance.liveTokenRateScopeAll'
    : 'settings.appearance.liveTokenRateScopeDevice');
  const labelKey = idle && sample
    ? (burn ? 'home.liveTokenRate.burnIdleTitle' : 'home.liveTokenRate.speedIdleTitle')
    : (burn ? 'home.liveTokenRate.burnTitle' : 'home.liveTokenRate.speedTitle');
  const label = t(labelKey, { value: reading, scope });
  els.liveTokenRate.setAttribute('aria-label', [label, secondary, ...entries.map((entry) =>
    Array.isArray(entry) ? entry.join(': ') : entry.full)].filter(Boolean).join(', '));

  if (!sample) liveTokenRateRenderedRevision = 0;
  if (!idle && sample.revision !== liveTokenRateRenderedRevision) {
    liveTokenRateRenderedRevision = sample.revision;
    els.liveTokenRate.classList.remove('is-fresh');
    void els.liveTokenRate.offsetWidth;
    els.liveTokenRate.classList.add('is-fresh');
    if (liveTokenRateAnimationTimer) clearTimeout(liveTokenRateAnimationTimer);
    liveTokenRateAnimationTimer = setTimeout(() => {
      liveTokenRateAnimationTimer = null;
      els.liveTokenRate?.classList.remove('is-fresh');
    }, 650);
  }
}

function syncLiveTokenRateFooterState() {
  if (!els.liveTokenRate) return;
  const visible = state.settings?.showLiveTokenRate === true && state.breakdown === 'home' && !isSettingsPanelOpen();
  els.liveTokenRate.tabIndex = visible ? 0 : -1;
  els.liveTokenRate.setAttribute('aria-hidden', String(!visible));
  if (!visible) els.liveTokenRateCard?.hidePopover();
}

function tokenRateText(rate, burn) {
  // formatCompact rounds, so a sub-0.5 rate would render as a bare "0". Treat that as no
  // data and stay hidden rather than claim a zero pace.
  return Math.round(rate) > 0
    ? t(burn ? 'home.tokenRateBurn' : 'home.tokenRate', {
      value: formatCompact(rate, effectiveCompactTokenUnits(), currentLocale())
    })
    : '';
}
function renderTitleTokenRate() {
  if (!els.tokenRateReveal) return;
  tokenRateBoost.refresh();
  const { burn, rate } = currentTokenRateValue();
  const boost = tokenRateBoost.getSnapshot();
  const displayRate = boost ? boost.displayRate : rate;
  const text = tokenRateText(displayRate, boost ? boost.mode === 'burn' : burn);
  els.tokenRateReveal.textContent = text;
  els.tokenRateReveal.classList.toggle('has-value', Boolean(text));
  els.tokenRateReveal.classList.toggle('boosting', boost?.phase === 'boosting');
  els.tokenRateReveal.classList.toggle('settling', boost?.phase === 'settling');
}
function renderTokenRate() {
  renderTitleTokenRate();
  renderLiveTokenRate();
}
function releaseTokenRateBoost(event) {
  tokenRateBoost.release(event);
}
function cancelTokenRateBoost(event, options) {
  tokenRateBoost.cancel(event, options);
}
// The title mark is the only pixel of the reveal that can take a click: a drag region does
// not deliver mouse events, so this control and its hover target are the same no-drag island.
//
// The title affordance is deliberately pointer-only, and the mark stays a non-focusable
// aria-hidden span. The persistent footer reading is the separate keyboard-accessible path.
// A focusable
// control here is worse than no keyboard path: the window assigns focus to a control when it
// is shown, and Chromium then derives :focus-visible from that activation rather than from
// any click, so the reveal reopens with a focus ring on a window the user just summoned with
// the pointer nowhere near the title. Visibility cancellation keeps transient state from
// surviving a hide/show, but it does not make this hover-only reading a useful keyboard control.
// Short clicks still switch the reading; a sustained pointer hold is the transient boost affordance.
function toggleTokenRateMode() {
  // A mode switch during settling would relabel the old reading with the new unit. End the
  // transient state first; the next render then starts from the selected framing's real rate.
  tokenRateBoost.cancel(undefined, { suppressClick: false });
  const next = state.settings?.tokenRateMode === 'burn' ? 'speed' : 'burn';
  // Repaint before the settings round trip. saveSettings re-syncs the entire settings form,
  // which is orders of magnitude heavier than this label and would make the switch lag.
  if (state.settings) state.settings.tokenRateMode = next;
  renderTokenRate();
  // Repaint again if the write failed: saveSettings re-reads settings from the main process on
  // rejection, so state has already reverted to the persisted framing while the label is still
  // showing the one the click asked for. Without this the label stays wrong until some later
  // tick silently flips it back.
  saveSettings({ tokenRateMode: next }).catch(() => renderTokenRate());
}
// Scale the exact total to fit the width it is actually given instead of clipping
// it to an ellipsis. The compact chip (when shown) is flex:0 0 auto and claims its
// width first, so the number's clientWidth is its allotted box while scrollWidth is
// its natural width; the ratio is how far the font must shrink to stay whole.
function totalNumberFontScale(availableWidth, naturalWidth, minScale = 0.5) {
  if (!(naturalWidth > 0) || !(availableWidth > 0)) return 1;
  return Math.min(1, Math.max(minScale, availableWidth / naturalWidth));
}
function fitTotalNumber() {
  const el = els.totalTokens;
  if (!el) return;
  el.style.fontSize = '';
  const base = parseFloat(getComputedStyle(el).fontSize);
  if (!(base > 0)) return;
  const scale = totalNumberFontScale(el.clientWidth, el.scrollWidth);
  if (scale < 1) el.style.fontSize = `${Math.floor(base * scale)}px`;
}
function trendShortLabel(label, labelKey) {
  const value = String(label || '');
  if (labelKey === 'month') return value.slice(0, 7);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return m ? `${Number(m[2])}/${Number(m[3])}` : value;
}
function compactMonthLabel(label) {
  const match = /^(\d{4})-(\d{2})/.exec(String(label || ''));
  if (!match) return String(label || '');
  return new Intl.DateTimeFormat(currentLocale(), { month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)));
}
function currentCurrency() { return currencyApi.normalizeCurrency(state.settings?.currency); }
function formatCost(value, unpricedTokens) {
  return usageAttributionRowsApi.usageCostLabel(value, unpricedTokens, (cost) => {
    const raw = currencyApi.formatCurrencyFromUsd(cost, currentCurrency());
    const normalized = raw.replace(/(\d+)\.(\d{3,})/, (match) => {
      const amount = Number(match);
      return Number.isFinite(amount) && amount >= 0.01 ? amount.toFixed(2) : match;
    });
    return normalized.replace(/\d+(?=\.)/, digits => Number(digits).toLocaleString('en-US'));
  }, formatNumber, t('usage.unpricedTokens'));
}
function setTotalCost(cost, unpricedTokens, available = true, host = els.cost) {
  let label = host.querySelector('.usage-cost-value');
  if (!label) {
    label = document.createElement('span');
    label.className = 'usage-cost-value';
    host.replaceChildren(label);
  }
  const hasUnpriced = available && unpricedTokens > 0;
  host.classList.toggle('has-unpriced', hasUnpriced);
  label.textContent = available
    ? (cost === null || (hasUnpriced && !(cost > 0)) ? '—' : formatCost(cost)) : '';
  let info = host.querySelector('.usage-cost-info');
  if (!info && hasUnpriced) {
    info = document.createElement('span');
    info.className = 'usage-cost-info';
    host.append(info);
  }
  if (!info) return;
  info.hidden = !hasUnpriced;
  limitWindowsView.setDetailTooltip(info, hasUnpriced
    ? [{ full: t('usage.excludedFromCost', { tokens: formatNumber(unpricedTokens) }) }]
    : null, { centered: true });
}
function applyEffectiveCurrencyRates() {
  if (state.settings?.currencyRatesEffective) currencyApi.configureRates(state.settings.currencyRatesEffective);
}
function renderPricingCatalogWarning() {
  const el = els.pricingCatalogWarning;
  if (!el) return;
  const incomplete = state.stats?.pricingCatalogStatus?.litellmPresent === false;
  el.textContent = incomplete ? t('usage.pricingCatalogIncomplete') : '';
  el.classList.toggle('hidden', !incomplete);
}
function formatTime(value) { const date = value ? new Date(value) : new Date(); return Number.isNaN(date.getTime()) ? '--:--:--' : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
function formatPercent(value) { return Number.isFinite(Number(value)) ? `${Math.round(Number(value))}%` : '--'; }
// The quota-boundary wording lives beside the reset arithmetic it reads, so the
// edge dock renders the same line from the same function rather than its own.
const formatLimitBoundary = limitProviderPresentationApi.limitBoundaryText;
const formatDuration = limitProviderPresentationApi.limitDurationText;
function formatActiveDuration(ms) {
  const totalMinutes = Math.max(0, Math.round(Number(ms || 0) / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return '0m';
}
// The release-note card under the footer update button. It opens on hover the
// way a tooltip does, because the button's own press is the update action.
const APP_UPDATE_CARD_OPEN_DELAY_MS = 250;
const APP_UPDATE_CARD_CLOSE_DELAY_MS = 150;
let appUpdateCardOpenTimer = 0;
let appUpdateCardCloseTimer = 0;
let suppressAppUpdateCardFocusOpen = false;

function setAppUpdatePillDisclosure(available) {
  const action = els.appUpdatePillAction;
  if (available) {
    action.setAttribute('aria-haspopup', 'dialog');
    action.setAttribute('aria-controls', 'appUpdatePopover');
    action.setAttribute('aria-expanded', String(els.appUpdatePopover.matches(':popover-open')));
    return;
  }
  action.removeAttribute('aria-haspopup');
  action.removeAttribute('aria-controls');
  action.removeAttribute('aria-expanded');
}
function appUpdatePillStatus(s, mode) {
  if (s.installStarting) return 'installing';
  // A download starts with a fresh provider check, reported as `checking`.
  if (s.installPhase === 'downloading' || (s.installPhase === 'checking' && s.installBusy)) return 'downloading';
  if (mode === 'install') return 'downloaded';
  if (mode === 'release') return 'release';
  return 'available';
}
function appUpdateDownloadPercent(s) {
  return s?.installPhase === 'downloading' && Number.isFinite(s.installProgress)
    ? Math.max(0, Math.min(100, Math.round(s.installProgress)))
    : 0;
}
function appUpdatePillLabel(status, percent) {
  if (status === 'downloading') return t('settings.appUpdate.downloading', { percent });
  if (status === 'downloaded') return t('settings.appUpdate.restart');
  if (status === 'installing') return t('settings.appUpdate.installStarting');
  if (status === 'release') return t('settings.appUpdate.viewRelease');
  return t('settings.appUpdate.download');
}
function renderAppUpdatePill() {
  const s = state.appUpdate;
  const pill = els.appUpdatePill;
  if (!pill) return;
  const action = els.appUpdatePillAction;
  const mode = appUpdatePresentationApi.appUpdateActionMode(s);
  const version = s?.latest?.version || s?.installVersion || '';
  if (!s || !mode || !version || !s.showUpdateNotice) {
    pill.classList.add('hidden');
    hideAppUpdatePopover();
    action.removeAttribute('aria-label');
    action.removeAttribute('aria-disabled');
    setAppUpdatePillDisclosure(false);
    syncLiveTokenRateFooterState();
    return;
  }
  const status = appUpdatePillStatus(s, mode);
  const percent = appUpdateDownloadPercent(s);
  pill.classList.remove('hidden');
  action.dataset.status = status;
  els.appUpdatePillProgress.style.strokeDashoffset = String(100 - percent);
  action.setAttribute('aria-label', appUpdatePillLabel(status, percent));
  // aria-disabled rather than disabled: a disabled button stops receiving the
  // pointer events that open the card, which is where the progress is shown.
  if (s.installBusy) action.setAttribute('aria-disabled', 'true');
  else action.removeAttribute('aria-disabled');
  setAppUpdatePillDisclosure(true);
  syncLiveTokenRateFooterState();
}
function releaseNoteHistoryForCurrentLocale(latest) {
  return appUpdatePresentationApi.releaseNoteHistoryForLocale(latest, currentLocale());
}
function buildAppUpdateNoteItemNode(item) {
  const row = document.createElement('li');
  const { lead, body } = appUpdatePresentationApi.splitReleaseNoteLead(item);
  if (!lead) {
    row.textContent = body;
    return row;
  }
  const strong = document.createElement('strong');
  strong.textContent = lead;
  row.append(strong, document.createTextNode(/[:]$/.test(lead) ? ` ${body}` : body));
  return row;
}
function buildAppUpdateNoteGroupNodes(groups) {
  return groups.map((group) => {
    const section = document.createElement('section');
    section.className = 'app-update-note-group';
    const title = document.createElement('div');
    title.className = 'app-update-note-title';
    title.textContent = String(group?.title || '');
    const list = document.createElement('ul');
    for (const item of Array.isArray(group?.items) ? group.items : []) {
      list.append(buildAppUpdateNoteItemNode(String(item || '')));
    }
    section.append(title, list);
    return section;
  });
}
function buildAppUpdateReleaseLink(className, label, url) {
  const link = document.createElement('button');
  link.type = 'button';
  link.className = `${className} app-update-release-link`;
  link.dataset.releaseUrl = url;
  link.textContent = label;
  return link;
}
// One section per release, newest first. A single release is already named by the
// heading above it, so it goes without its own version line.
function buildAppUpdateReleaseNodes(entries) {
  const showVersions = entries.length > 1;
  return entries.map((entry) => {
    const section = document.createElement('section');
    section.className = 'app-update-release';
    if (showVersions) {
      const label = `v${entry.version}`;
      const head = entry.htmlUrl
        ? buildAppUpdateReleaseLink('app-update-release-version', label, entry.htmlUrl)
        : Object.assign(document.createElement('div'), { className: 'app-update-release-version', textContent: label });
      if (entry.htmlUrl) head.setAttribute('aria-description', t('settings.appUpdate.viewFullRelease'));
      // A wrapper, because a stuck scroll-state container styles its descendants,
      // not itself.
      const wrapper = document.createElement('div');
      wrapper.className = 'app-update-release-head';
      wrapper.append(head);
      section.append(wrapper);
    }
    // Every item: these are written summaries, so cutting them short hides whole
    // groups (a release's fixes come last) rather than trimming noise.
    section.append(...buildAppUpdateNoteGroupNodes(entry.groups));
    return section;
  });
}
function buildAppUpdateReleaseHistoryNodes(s) {
  const history = releaseNoteHistoryForCurrentLocale(s?.latest);
  const entries = history
    .filter((entry, _index, all) => all.length > 1 || entry.groups.length > 0);
  const nodes = buildAppUpdateReleaseNodes(entries);
  // A single release has no version heading to open its page, so it gets an
  // explicit link after its notes — even when the locale carries no groups and
  // the link is the body's only node.
  if (history.length === 1 && history[0]?.htmlUrl) {
    nodes.push(buildAppUpdateReleaseLink('app-update-release-full', t('settings.appUpdate.viewFullRelease'), history[0].htmlUrl));
  }
  if (nodes.length > 0 && s?.latest?.releaseHistoryTruncated && s.releasesUrl) {
    nodes.push(buildAppUpdateReleaseLink('app-update-release-older', t('settings.appUpdate.olderReleases'), s.releasesUrl));
  }
  return { entries, nodes };
}
// Download progress pushes many times a second. Rebuilding the notes on each one
// would reset the reader's scroll position, so they are rebuilt only when what
// they say changes.
function appUpdateNotesContentKey(s) {
  return JSON.stringify([currentLocale(), s?.currentVersion || '', s?.latest?.version || '', s?.latest?.releaseNoteHistory || null, s?.latest?.releaseNotes || null, Boolean(s?.latest?.releaseHistoryTruncated)]);
}
// The card explains; the button under it acts. A second action button in the
// card only repeated the one the pointer had just passed over.
function renderAppUpdatePopover(s) {
  const mode = appUpdatePresentationApi.appUpdateActionMode(s);
  const version = s?.latest?.version || s?.installVersion || '';
  if (!s || !mode || !version) {
    hideAppUpdatePopover();
    return false;
  }
  const status = appUpdatePillStatus(s, mode);
  const percent = appUpdateDownloadPercent(s);
  const heading = {
    available: [t('settings.appUpdate.availableTitle', { version }), t('settings.appUpdate.currentVersion', { version: s.currentVersion })],
    release: [t('settings.appUpdate.availableTitle', { version }), t('settings.appUpdate.currentVersion', { version: s.currentVersion })],
    downloading: [t('settings.appUpdate.downloading', { percent }), `v${version}`],
    downloaded: [t('settings.appUpdate.readyTitle', { version }), t('settings.appUpdate.ready')],
    installing: [t('settings.appUpdate.installStarting'), `v${version}`]
  }[status];
  els.appUpdatePopoverTitle.textContent = heading[0];
  els.appUpdatePopoverSubtitle.textContent = heading[1];
  const contentKey = appUpdateNotesContentKey(s);
  if (els.appUpdatePopoverBody.dataset.contentKey !== contentKey) {
    const { nodes } = buildAppUpdateReleaseHistoryNodes(s);
    els.appUpdatePopoverBody.replaceChildren(...nodes);
    els.appUpdatePopoverBody.dataset.contentKey = contentKey;
    els.appUpdatePopoverBody.classList.toggle('hidden', nodes.length === 0);
  }
  els.appUpdatePopoverDismiss.classList.toggle('hidden', mode === 'install' || Boolean(s.installBusy));
  return true;
}
function positionAppUpdatePopover() {
  const rect = els.appUpdatePill.getBoundingClientRect();
  const width = Math.min(320, window.innerWidth - 24);
  const left = Math.max(12, Math.min(window.innerWidth - width - 12, rect.right - width));
  const bottom = Math.max(12, window.innerHeight - rect.top + 8);
  els.appUpdatePopover.style.width = `${width}px`;
  els.appUpdatePopover.style.left = `${left}px`;
  els.appUpdatePopover.style.bottom = `${bottom}px`;
  els.appUpdatePopover.style.maxHeight = `${appUpdatePresentationApi.appUpdatePopoverMaxHeight({ viewportHeight: window.innerHeight, bottom })}px`;
}
function clearAppUpdateCardTimers() {
  clearTimeout(appUpdateCardOpenTimer);
  clearTimeout(appUpdateCardCloseTimer);
  appUpdateCardOpenTimer = 0;
  appUpdateCardCloseTimer = 0;
}
function showAppUpdatePopover() {
  clearAppUpdateCardTimers();
  if (els.appUpdatePill.classList.contains('hidden') || typeof els.appUpdatePopover.showPopover !== 'function') return false;
  if (!renderAppUpdatePopover(state.appUpdate)) return false;
  positionAppUpdatePopover();
  if (!els.appUpdatePopover.matches(':popover-open')) els.appUpdatePopover.showPopover();
  return true;
}
function hideAppUpdatePopover() {
  clearAppUpdateCardTimers();
  if (!els.appUpdatePopover?.matches(':popover-open')) return;
  // Only focus that was inside the card goes back to the button. A card that
  // closes because the pointer left it must not pull focus to the button.
  const focusWasInside = els.appUpdatePopover.contains(document.activeElement);
  els.appUpdatePopover.hidePopover();
  if (focusWasInside && !els.appUpdatePill.classList.contains('hidden')) {
    suppressAppUpdateCardFocusOpen = true;
    els.appUpdatePillAction.focus();
  }
}
function scheduleAppUpdatePopoverOpen() {
  clearAppUpdateCardTimers();
  if (els.appUpdatePopover.matches(':popover-open')) return;
  appUpdateCardOpenTimer = setTimeout(showAppUpdatePopover, APP_UPDATE_CARD_OPEN_DELAY_MS);
}
function scheduleAppUpdatePopoverClose() {
  clearAppUpdateCardTimers();
  appUpdateCardCloseTimer = setTimeout(() => {
    appUpdateCardCloseTimer = 0;
    // Keyboard focus inside the card holds it open until focus leaves.
    if (els.appUpdatePopover.contains(document.activeElement)) return;
    hideAppUpdatePopover();
  }, APP_UPDATE_CARD_CLOSE_DELAY_MS);
}
function colorWithAlpha(hex, alpha) {
  const raw = String(hex || '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(raw)) return `rgba(183, 234, 212, ${alpha})`;
  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
function easeOutQuart(t) { return 1 - Math.pow(1 - t, 4); }

// A single in-flight tween on the headline number. Without cancelling it, an
// orphaned loop from the previous period keeps writing its old value every
// frame and overwrites a later static update (e.g. switching to a zero period
// mid-animation).
let numberAnimHandle = 0;
let numberAnimTarget = null;
let numberAnimValue = 0;
let settleNumberRoll = null;
function cancelNumberAnimation() {
  settleNumberRoll?.();
  settleNumberRoll = null;
  if (numberAnimHandle) cancelAnimationFrame(numberAnimHandle);
  numberAnimHandle = 0;
  numberAnimTarget = null;
}

function headlineNumberIsAnimatingTo(value) {
  return Boolean(numberAnimHandle) && numberAnimTarget === value;
}

function animateNumber(el, from, to, duration = 1000, onDone = null, { synchronized = false } = {}) {
  const rolling = tokenNumberAnimationApi.normalize(state.settings?.tokenNumberAnimation) === 'roll';
  const rollSnapshot = rolling ? tokenNumberAnimationApi.capture(el) : null;
  cancelNumberAnimation();
  if (prefersReducedMotion()) {
    el.textContent = formatNumber(to);
    numberAnimValue = to;
    if (typeof onDone === 'function') onDone();
    return;
  }
  if (rolling) {
    duration = tokenNumberAnimationApi.duration;
    settleNumberRoll = tokenNumberAnimationApi.beginRoll(el, formatNumber(from), formatNumber(to), to > from, () => {
      el.textContent = formatNumber(to);
      updateTotalCompact(to);
    }, rollSnapshot, { period: synchronized });
  }
  const start = performance.now();
  const delta = to - from;
  numberAnimTarget = to;
  numberAnimValue = rolling ? to : from;
  function frame(now) {
    const progress = Math.min(1, (now - start) / duration);
    if (!rolling) {
      numberAnimValue = from + delta * easeOutQuart(progress);
      el.textContent = formatNumber(numberAnimValue);
    }
    if (progress < 1) {
      numberAnimHandle = requestAnimationFrame(frame);
    } else {
      settleNumberRoll?.();
      settleNumberRoll = null;
      numberAnimHandle = 0;
      numberAnimTarget = null;
      numberAnimValue = to;
      if (typeof onDone === 'function') onDone();
    }
  }
  numberAnimHandle = requestAnimationFrame(frame);
}

function animateTotalNumber(el, from, to, duration, options) {
  animateNumber(el, from, to, duration, () => updateTotalCompact(to), options);
}

const rowNumberAnimations = new Map();
const rowBarAnimations = new Map();
let breakdownNumberMotionVisibleOnly = false;
const rowRenderFingerprints = new WeakMap();
const toolDetailData = new WeakMap();

function prefersReducedMotion() {
  return motionPreferenceApi.shouldReduceMotion(state.settings?.reduceMotion, reducedMotionMedia?.matches);
}

function settleMotionAnimations() {
  cancelTokenRateBoost(undefined, { suppressClick: false });
  // A visible headline at rest already reads its final value, which can be "—"
  // for a total not known yet; only one mid-animation needs settling onto its
  // number. A built-in view repaints its headline before it is shown again.
  const headlineMoving = Boolean(numberAnimHandle || settleNumberRoll);
  cancelNumberAnimation();
  if (headlineMoving) {
    numberAnimValue = state.currentTotal;
    els.totalTokens.textContent = formatNumber(state.currentTotal);
    updateTotalCompact(state.currentTotal);
  }
  settleRowNumberAnimations();
  limitResetAnimator.settle(els.limitsPanel);
  homeLimitMotion.settle();
  for (const animation of document.getAnimations?.() || []) {
    try { animation.finish(); } catch (_) { animation.cancel(); }
  }
  rowBarAnimations.clear();
}

function settleRowNumberAnimations() {
  for (const [el, motion] of rowNumberAnimations) {
    cancelAnimationFrame(motion.handle);
    motion.settleRoll?.();
    const target = Number(motion.target ?? el.dataset.motionTarget ?? el.dataset.motionValue ?? 0);
    el.textContent = formatDetailTokens(target);
    el.dataset.motionValue = String(target);
    delete el.dataset.motionTarget;
  }
  rowNumberAnimations.clear();
}

function applyReduceMotionPreference(value) {
  const preference = motionPreferenceApi.normalize(value);
  document.documentElement.dataset.reduceMotion = preference;
  pluginViewHost?.refreshMotion();
  if (motionPreferenceApi.shouldReduceMotion(preference, reducedMotionMedia?.matches)) settleMotionAnimations();
  return preference;
}

function captureBreakdownMotion() {
  const rows = Array.from(els.breakdown?.querySelectorAll('.row[data-key]') || []);
  if (prefersReducedMotion()) return null;
  const animateLayout = shouldAnimateBreakdownRows(rows.length, { reducedMotion: prefersReducedMotion() });
  if (!animateLayout && state.breakdown !== 'session') return null;
  const visibleNumbersOnly = !animateLayout || tokenNumberAnimationApi.normalize(state.settings?.tokenNumberAnimation) === 'roll';
  const motionRows = new Set(!visibleNumbersOnly ? rows : visibleBreakdownNumberRows(rows,
    els.breakdown.getBoundingClientRect(), row => row.querySelector('.row-value')?.getBoundingClientRect()));
  const snapshot = new Map();
  for (const row of rows) {
    // Keep cheap old values for every key: a reordered row may become visible
    // after the update. Only visible readings need a glyph/layout snapshot.
    const valueEl = row.querySelector('.row-value');
    const rect = animateLayout ? row.getBoundingClientRect() : null;
    const fill = animateLayout ? row.querySelector('.bar-fill') : null;
    const trackWidth = fill?.parentElement?.getBoundingClientRect().width || 0;
    const fillWidth = fill?.getBoundingClientRect().width || 0;
    snapshot.set(row.dataset.key, {
      layoutCaptured: animateLayout,
      top: rect?.top,
      value: Number(valueEl?.dataset.motionValue || row.dataset.motionValue || 0),
      rollSnapshot: motionRows.has(row) ? tokenNumberAnimationApi.capture(valueEl) : null,
      barScale: trackWidth > 0 ? Math.max(0, Math.min(1, fillWidth / trackWidth)) : 0
    });
  }
  return snapshot;
}

function animateRowNumber(el, from, to, duration = 420, capturedRoll = null, { synchronized = false } = {}) {
  const previous = rowNumberAnimations.get(el);
  if (previous?.target === to && !prefersReducedMotion()) return;
  const rolling = tokenNumberAnimationApi.normalize(state.settings?.tokenNumberAnimation) === 'roll';
  const rollSnapshot = rolling ? capturedRoll || tokenNumberAnimationApi.capture(el) : null;
  if (previous) {
    cancelAnimationFrame(previous.handle);
    previous.settleRoll?.();
  }
  const startValue = Number.isFinite(previous?.value) ? previous.value : from;
  if (!Number.isFinite(startValue) || !Number.isFinite(to) || startValue === to || prefersReducedMotion()) {
    el.textContent = formatDetailTokens(to);
    el.dataset.motionValue = String(Number(to) || 0);
    delete el.dataset.motionTarget;
    rowNumberAnimations.delete(el);
    return;
  }
  const startedAt = performance.now();
  const delta = to - startValue;
  const motion = { handle: 0, target: to, value: startValue };
  if (rolling) {
    duration = tokenNumberAnimationApi.duration;
    motion.value = to;
    motion.settleRoll = tokenNumberAnimationApi.beginRoll(el, formatDetailTokens(startValue), formatDetailTokens(to), to > startValue, null, rollSnapshot,
      { period: synchronized, whole: synchronized });
  } else {
    el.textContent = formatDetailTokens(startValue);
  }
  el.dataset.motionValue = String(motion.value);
  el.dataset.motionTarget = String(to);
  function frame(now) {
    if (prefersReducedMotion()) {
      motion.settleRoll?.();
      el.textContent = formatDetailTokens(to);
      el.dataset.motionValue = String(Number(to) || 0);
      delete el.dataset.motionTarget;
      if (rowNumberAnimations.get(el) === motion) rowNumberAnimations.delete(el);
      return;
    }
    const progress = Math.min(1, (now - startedAt) / duration);
    if (!rolling) {
      motion.value = startValue + delta * easeOutQuart(progress);
      el.textContent = formatDetailTokens(motion.value);
      el.dataset.motionValue = String(motion.value);
    }
    if (progress < 1) {
      motion.handle = requestAnimationFrame(frame);
    } else {
      motion.settleRoll?.();
      delete el.dataset.motionTarget;
      if (rowNumberAnimations.get(el) === motion) rowNumberAnimations.delete(el);
    }
  }
  motion.handle = requestAnimationFrame(frame);
  rowNumberAnimations.set(el, motion);
}

function cancelRowNumberAnimation(el) {
  if (!el) return;
  const motion = rowNumberAnimations.get(el);
  if (motion) cancelAnimationFrame(motion.handle);
  motion?.settleRoll?.();
  rowNumberAnimations.delete(el);
  delete el.dataset.motionTarget;
}

function settleOffscreenBreakdownNumbers() {
  if (!breakdownNumberMotionVisibleOnly || rowNumberAnimations.size === 0) return;
  const visible = new Set(visibleBreakdownNumberRows([...rowNumberAnimations.keys()],
    els.breakdown.getBoundingClientRect(), el => el.getBoundingClientRect()));
  for (const [el, motion] of rowNumberAnimations) {
    if (visible.has(el)) continue;
    cancelRowNumberAnimation(el);
    el.textContent = formatDetailTokens(motion.target);
    el.dataset.motionValue = String(motion.target);
  }
}

// A period switch (synchronized) starts every row on the headline's frame,
// each sweeping its own reading left to right; live updates keep the gentle
// entering stagger.
function animateBreakdownFrom(snapshot, { duration = 420, synchronized = false } = {}) {
  if (!snapshot || prefersReducedMotion()) return;
  const rows = Array.from(els.breakdown?.querySelectorAll('.row[data-key]') || []);
  const animateLayout = shouldAnimateBreakdownRows(rows.length, { reducedMotion: prefersReducedMotion() });
  if (!animateLayout && state.breakdown !== 'session') return;
  breakdownNumberMotionVisibleOnly = !animateLayout || tokenNumberAnimationApi.normalize(state.settings?.tokenNumberAnimation) === 'roll';
  const motionRows = !breakdownNumberMotionVisibleOnly ? rows : visibleBreakdownNumberRows(rows,
    els.breakdown.getBoundingClientRect(), row => row.querySelector('.row-value')?.getBoundingClientRect());
  const animatedValues = new Set(motionRows.map(row => row.querySelector('.row-value')));
  for (const [el, motion] of rowNumberAnimations) {
    if (animatedValues.has(el)) continue;
    cancelRowNumberAnimation(el);
    el.textContent = formatDetailTokens(motion.target);
    el.dataset.motionValue = String(motion.target);
  }
  let enteringIndex = 0;
  for (const row of motionRows) {
    // Show the zero placeholder immediately. Tweening from a previous reading
    // would briefly show token values we don't have for this session.
    if (row.dataset.tokenDataUnavailable === 'true') {
      cancelRowNumberAnimation(row.querySelector('.row-value'));
      continue;
    }
    const previous = snapshot.get(row.dataset.key);
    const value = Number(row.dataset.motionValue || 0);
    const valueEl = row.querySelector('.row-value');
    const animateReading = () => {
      if (!breakdownNumberMotionVisibleOnly || !previous || previous.value !== value || rowNumberAnimations.has(valueEl)) {
        animateRowNumber(valueEl, previous?.value ?? 0, value,
          duration, previous?.rollSnapshot, { synchronized });
      }
    };
    // Crossing back under the row budget cannot recover the old geometry.
    // Keep number motion, but do not treat the uncaptured bar scale as zero.
    if (!animateLayout || previous?.layoutCaptured === false) {
      animateReading();
      continue;
    }
    const fill = row.querySelector('.bar-fill');
    const targetScale = Math.max(0, Math.min(1, Number(fill?.style.getPropertyValue('--bar-scale')) || 0));
    if (previous) {
      const deltaY = previous.top - row.getBoundingClientRect().top;
      if (Math.abs(deltaY) > 0.5) {
        row.animate([
          { transform: `translate3d(0, ${deltaY}px, 0)` },
          { transform: 'translate3d(0, 0, 0)' }
        ], { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      }
      animateBarBetween(fill, previous.barScale, targetScale, 0, duration);
      animateReading();
      continue;
    }
    const delay = synchronized ? 0 : Math.min(enteringIndex, 6) * 18;
    row.animate([
      { opacity: 0, transform: 'translate3d(0, 7px, 0)' },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' }
    ], {
      duration: 240,
      delay,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'backwards'
    });
    animateBarBetween(fill, 0, targetScale, delay, Math.max(1, duration - delay));
    animateReading();
    enteringIndex += 1;
  }
}

function periodBreakdownMotionDuration() {
  return tokenNumberAnimationApi.normalize(state.settings?.tokenNumberAnimation) === 'roll'
    ? tokenNumberAnimationApi.layoutDuration : 800;
}

function animateBarBetween(
  fill,
  fromScale,
  toScale,
  delay = 0,
  duration = 420,
  easing = 'cubic-bezier(0.22, 1, 0.36, 1)',
  startedAt = null
) {
  if (!fill?.animate) return;
  const previous = rowBarAnimations.get(fill);
  const previousIsActive = previous?.animation.pending || previous?.animation.playState === 'running';
  if (previousIsActive && Math.abs(previous.target - toScale) < 0.001) return;
  for (const animation of fill.getAnimations()) animation.cancel();
  rowBarAnimations.delete(fill);
  if (Math.abs(toScale - fromScale) < 0.001) return;
  const animation = fill.animate([
    { transform: `scaleX(${fromScale})` },
    { transform: `scaleX(${toScale})` }
  ], {
    duration,
    delay,
    easing,
    fill: 'backwards'
  });
  if (startedAt !== null) animation.startTime = startedAt;
  const motion = { animation, target: toScale };
  const forget = () => {
    if (rowBarAnimations.get(fill) === motion) rowBarAnimations.delete(fill);
  };
  animation.onfinish = forget;
  animation.oncancel = forget;
  rowBarAnimations.set(fill, motion);
}

function captureTrendBarMotion() {
  const snapshot = new Map();
  for (const bar of els.trendsPanel?.querySelectorAll('.spark-bar[data-motion-key]') || []) {
    snapshot.set(bar.dataset.motionKey, { height: bar.getBoundingClientRect().height });
  }
  return snapshot;
}

function animateTrendBarsFrom(snapshot, { fromZero = false } = {}) {
  if (prefersReducedMotion()) return;
  const bars = Array.from(els.trendsPanel?.querySelectorAll('.spark-bar[data-motion-key]') || []);
  bars.forEach((bar, index) => {
    const previous = snapshot.get(bar.dataset.motionKey);
    const targetHeight = bar.getBoundingClientRect().height;
    const fromScale = fromZero || !previous
      ? 0
      : targetHeight > 0 ? previous.height / targetHeight : 1;
    if (Math.abs(fromScale - 1) < 0.001) return;
    bar.animate([
      { transform: `scaleY(${fromScale})` },
      { transform: 'scaleY(1)' }
    ], {
      duration: 420,
      delay: previous && !fromZero ? 0 : Math.min(index, 14) * 14,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'backwards'
    });
  });
}

const HOME_HISTORY_MOTION_MS = 920;
const HOME_HEATMAP_MOTION_MS = 640;
const HOME_HEAT_CELL_MOTION_MS = 240;

function animateHomeHistoryVisuals(activityScroll, activityCanvas, trendChart) {
  if (!state.animateChartsOnRender) return;
  state.animateChartsOnRender = false;
  if (prefersReducedMotion()) return;

  const heatCells = Array.from(activityCanvas?.querySelectorAll('.heat-base-layer .heat') || []);
  const viewport = activityScroll?.getBoundingClientRect();
  const visibleCells = heatCells.map((cell, index) => ({ cell, column: Math.floor(index / 7), rect: cell.getBoundingClientRect() }))
    .filter(({ rect }) => viewport && rect.right > viewport.left && rect.left < viewport.right);
  const firstVisibleColumn = visibleCells.length ? visibleCells[0].column : 0;
  const lastVisibleColumn = visibleCells.length ? visibleCells[visibleCells.length - 1].column : firstVisibleColumn;
  const heatColumnDelay = (HOME_HEATMAP_MOTION_MS - HOME_HEAT_CELL_MOTION_MS) / Math.max(1, lastVisibleColumn - firstVisibleColumn);
  visibleCells.forEach(({ cell, column }) => {
    cell.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: HOME_HEAT_CELL_MOTION_MS,
      delay: (column - firstVisibleColumn) * heatColumnDelay,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'backwards'
    });
  });

  // Wipe the line and its fill in together. A dash-offset draw-in would need the
  // on-screen path length: the stroke is non-scaling, so dashes are laid out in
  // screen space while getTotalLength() reports stretched viewBox units.
  trendChart?.querySelector('.area-line')?.animate([
    { clipPath: 'inset(0 100% 0 0)' },
    { clipPath: 'inset(0 0 0 0)' }
  ], {
    duration: HOME_HISTORY_MOTION_MS,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    fill: 'backwards'
  });
}

function applyBarScale(fill, scale) {
  const safeScale = Math.max(0, Math.min(1, Number(scale) || 0));
  fill.style.setProperty('--bar-scale', String(safeScale));
  if (!state.animateBarsFromZero || prefersReducedMotion() || !fill.animate) return;
  animateBarBetween(fill, 0, safeScale, 0, 420);
}

function animateCachedLimitBarsFromZero() {
  if (!state.animateBarsFromZero || prefersReducedMotion()) return;
  for (const fill of els.limitsPanel?.querySelectorAll('.limit-meter-fill') || []) {
    const targetScale = Math.max(
      0,
      Math.min(1, Number(fill.style.getPropertyValue('--bar-scale')) || 0)
    );
    animateBarBetween(fill, 0, targetScale, 0, 420);
  }
}

function rowTemplate(rowData) {
  const { key, name, platform, client, subtitle, activity, detail, kind } = rowData;
  const row = document.createElement('div');
  row.dataset.key = key;
  if (platform) row.dataset.platform = platform;
  if (client) row.dataset.client = client;
  if (kind) row.dataset.kind = kind;
  // `.row-live` is absolutely positioned over the mark's corner and `.row-context`
  // is the third metrics line; both stay empty and hidden on every row that is
  // not a live session, so the shared template keeps building one shape.
  row.innerHTML = `<div class="row-head"><div class="row-name"><span class="row-mark"></span><span class="row-live" aria-hidden="true">${rowLiveMarkup}</span><div class="row-label"><span class="row-title"></span><span class="row-subtitle"></span><span class="row-activity"></span><span class="row-device hidden"></span><span class="row-detail"></span></div></div><div class="row-metrics"><div class="row-value"></div><div class="row-cost"></div><div class="row-context hidden"><span class="row-context-meter"><span class="row-context-fill"></span></span><span class="row-context-value"></span></div></div></div><div class="row-body"><div class="bar"><div class="bar-fill"></div></div><div class="row-accordion"><div class="row-accordion-inner"></div></div></div>`;
  row.querySelector('.row-title').textContent = name;
  row.querySelector('.row-subtitle').textContent = subtitle || '';
  row.querySelector('.row-activity').textContent = activity || '';
  row.querySelector('.row-detail').textContent = detail || '';
  bindHoverMarquee(row.querySelector('.row-title'));
  bindHoverMarquee(row.querySelector('.row-subtitle'));
  bindHoverMarquee(row.querySelector('.row-activity'));
  bindHoverMarquee(row.querySelector('.row-device'));
  bindHoverMarquee(row.querySelector('.row-detail'));
  return row;
}
const armedDeviceDeleteButtons = new Set();
const deviceDeleteConfirmationTimers = new WeakMap();

function clearDeviceDeleteConfirmationTimer(remove) {
  const timer = deviceDeleteConfirmationTimers.get(remove);
  if (timer === undefined) return;
  clearTimeout(timer);
  deviceDeleteConfirmationTimers.delete(remove);
}

function resetDeviceDeleteConfirmation(remove, defaultText = remove.dataset.idleText || '') {
  clearDeviceDeleteConfirmationTimer(remove);
  armedDeviceDeleteButtons.delete(remove);
  remove.dataset.confirm = '';
  remove.querySelector('.device-delete-label').textContent = defaultText;
}

document.addEventListener('pointerdown', (event) => {
  for (const remove of armedDeviceDeleteButtons) {
    if (remove !== event.target && !remove.contains?.(event.target)) {
      resetDeviceDeleteConfirmation(remove);
    }
  }
});

const overflowText = window.TokenMonitorOverflowText.create({
  document, window, prefersReducedMotion,
  enabled: element => !element.classList.contains('has-subagent-count')
    && Boolean(element.closest('.session-mode, .home-session-row') || element.id === 'syncConnectionEndpoint')
});

function bindHoverMarquee(element) { overflowText.bind(element); }
function setHoverMarqueeText(element, value) { overflowText.setText(element, value); }

function renderDeviceAccordion(accordionInner, deviceDetail) {
  const signature = JSON.stringify([
    toolIconsEnabled(state.settings?.showToolIcons),
    detailTokenDisplaySignature(),
    deviceDetail.emptyText,
    deviceDetail.metaParts,
    deviceDetail.tools.map((tool) => [
      tool.key,
      tool.value,
      Math.round(tool.percent),
      tool.color,
      tool.models.map((model) => [model.key, model.value])
      ])
  ]);
  if (accordionInner.dataset.signature === signature) return;

  const content = document.createElement('div');
  content.className = 'accordion-content device-breakdown';
  if (deviceDetail.tools.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'device-breakdown-empty';
    empty.textContent = deviceDetail.emptyText;
    content.append(empty);
  } else {
    for (const tool of deviceDetail.tools) {
      const toolGroup = document.createElement('div');
      toolGroup.className = 'device-tool';
      const head = document.createElement('div');
      head.className = 'device-tool-head';
      const label = document.createElement('div');
      label.className = 'device-tool-label';
      const mark = document.createElement('span');
      if (toolIconsEnabled(state.settings?.showToolIcons) && clientsWithIcon.has(tool.client)) {
        mark.className = `device-tool-mark row-icon row-icon-${tool.client}`;
      } else {
        mark.className = 'device-tool-mark dot';
        mark.style.background = tool.color;
      }
      const name = document.createElement('span');
      name.className = 'device-tool-name';
      name.textContent = tool.name;
      const percent = document.createElement('span');
      percent.className = 'accordion-pct';
      percent.textContent = `${Math.round(tool.percent)}%`;
      label.append(mark, name, percent);
      const metrics = document.createElement('span');
      metrics.className = 'device-tool-metrics';
      metrics.textContent = formatDetailTokens(tool.value);
      decorateDetailTokenElement(metrics, tool.value);
      head.append(label, metrics);
      toolGroup.append(head);

      if (tool.models.length > 0) {
        const modelList = document.createElement('div');
        modelList.className = 'device-model-list';
        for (const model of tool.models) {
          const modelRow = document.createElement('div');
          modelRow.className = 'device-model-row';
          const modelName = document.createElement('span');
          modelName.className = 'device-model-name';
          modelName.textContent = model.name;
          const modelValue = document.createElement('span');
          modelValue.className = 'device-model-value';
          modelValue.textContent = isDetailCompactEnabled() ? formatDetailTokens(model.value) : formatCompact(model.value);
          decorateDetailTokenElement(modelValue, model.value);
          modelRow.append(modelName, modelValue);
          modelList.append(modelRow);
        }
        toolGroup.append(modelList);
      }
      content.append(toolGroup);
    }
  }
  if (deviceDetail.metaParts.length > 0) {
    const meta = document.createElement('div');
    meta.className = 'device-meta';
    meta.textContent = deviceDetail.metaParts.join(' · ');
    content.append(meta);
  }
  accordionInner.replaceChildren(content);
  accordionInner.dataset.signature = signature;
}

function appendAccordionMetricRow(content, labelText, valueText, percent = null, className = '', tokenValue = null) {
  const item = document.createElement('div');
  item.className = `accordion-row${className ? ` ${className}` : ''}`;
  const label = document.createElement('div');
  label.className = 'accordion-label';
  const name = document.createElement('span');
  name.className = 'accordion-item-name';
  name.textContent = labelText;
  label.append(name);
  if (percent !== null) {
    const share = document.createElement('span');
    share.className = 'accordion-pct';
    share.textContent = toolDetailsApi.detailPercentLabel(percent);
    label.append(share);
  }
  const metric = document.createElement('div');
  metric.className = 'accordion-value';
  metric.textContent = valueText;
  if (tokenValue !== null) decorateDetailTokenElement(metric, tokenValue);
  item.append(label, metric);
  content.append(item);
}

function renderToolDetailAccordion(accordionInner, detail) {
  toolDetailData.set(accordionInner, detail);
  const modelRows = Array.isArray(detail.modelRows) ? detail.modelRows : [];
  const hasTokenDetails = detail.tokenDetailsAvailable === true;
  const hasModels = modelRows.length > 0;
  const labels = {
    tokens: t('dashboard.heatmap.tokens'),
    models: t('views.model'),
    cacheHit: t('dashboard.tooltip.inputCacheHit'),
    cacheMiss: t('dashboard.tooltip.inputCacheMiss'),
    output: t('dashboard.tooltip.output'),
    unclassified: t('dashboard.tooltip.unclassified')
  };
  const tokenParts = hasTokenDetails
    ? fixedPeriodRangesApi.tokenComponentBreakdown({
      totalTokens: detail.value,
      cacheReadTokens: detail.cacheReadTokens,
      outputTokens: detail.outputTokens,
      unclassifiedTokens: detail.unclassifiedTokens
    })
    : null;
  const mode = state.toolDetailMode === 'models' && hasModels ? 'models' : 'tokens';
  const signature = JSON.stringify([
    detail.name,
    detail.value,
    mode,
    detailTokenDisplaySignature(),
    labels,
    tokenParts,
    modelRows.map((model) => [model.key, model.value, model.cost, Math.round(model.percent)])
  ]);
  if (accordionInner.dataset.signature === signature) return;

  const content = document.createElement('div');
  content.className = 'accordion-content tool-detail-content';

  if (mode === 'tokens' && hasTokenDetails) {
    const inputPercentages = toolDetailsApi.tokenInputPercentages(tokenParts);
    appendAccordionMetricRow(content, labels.cacheHit, formatDetailTokens(tokenParts.cacheRead), inputPercentages.hit, '', tokenParts.cacheRead);
    appendAccordionMetricRow(content, labels.cacheMiss, formatDetailTokens(tokenParts.cacheMiss), inputPercentages.miss, '', tokenParts.cacheMiss);
    appendAccordionMetricRow(content, labels.output, formatDetailTokens(tokenParts.output), null, '', tokenParts.output);
    if (tokenParts.unclassified > 0) {
      appendAccordionMetricRow(content, labels.unclassified, formatDetailTokens(tokenParts.unclassified), null, '', tokenParts.unclassified);
    }
  }

  if (mode === 'models' && hasModels) {
    for (const model of modelRows) {
      const metric = model.value > 0 ? formatDetailTokens(model.value) : formatCost(model.cost);
      const label = model.unattributed === true ? labels.unclassified : model.name;
      appendAccordionMetricRow(content, label, metric, model.value > 0 ? model.percent : null, 'tool-model-row', model.value > 0 ? model.value : null);
    }
  }

  accordionInner.replaceChildren(content);
  accordionInner.dataset.signature = signature;
}

function activeToolDetail() {
  if (visibleStatsSurface() !== 'main' || state.breakdown !== 'tool') return null;
  const accordionInner = els.breakdown.querySelector('.row.expanded .row-accordion-inner');
  const detail = accordionInner ? toolDetailData.get(accordionInner) : null;
  if (!accordionInner || !detail) return null;
  const hasTokenDetails = detail.tokenDetailsAvailable === true;
  const hasModels = Array.isArray(detail.modelRows) && detail.modelRows.length > 0;
  return hasTokenDetails && hasModels ? { accordionInner, detail } : null;
}

function renderActiveToolDetail() {
  const active = activeToolDetail();
  if (!active) return;
  renderToolDetailAccordion(active.accordionInner, active.detail);
}

function renderToolDetailFooter() {
  const active = activeToolDetail();
  els.toolDetailFooter.classList.toggle('hidden', !active);
  syncLiveTokenRateFooterState();
  if (!active) return;
  const mode = state.toolDetailMode;
  els.toolDetailFooter.setAttribute('aria-label', active.detail.name);
  els.toolDetailFooterTokens.textContent = t('dashboard.heatmap.tokens');
  els.toolDetailFooterModels.textContent = t('views.model');
  els.toolDetailFooterTokens.setAttribute('aria-pressed', String(mode === 'tokens'));
  els.toolDetailFooterModels.setAttribute('aria-pressed', String(mode === 'models'));
}

function setActiveToolDetailMode(mode) {
  const active = activeToolDetail();
  if (!active || (mode !== 'tokens' && mode !== 'models') || state.toolDetailMode === mode) return;
  state.toolDetailMode = mode;
  renderToolDetailAccordion(active.accordionInner, active.detail);
  renderToolDetailFooter();
}

function renderProjectBreakdownFooter() {
  // Projects list is a flat numeric ranking (name, tokens, cost only).
  els.projectBreakdownFooter.classList.add('hidden');
  syncLiveTokenRateFooterState();
}

// The live-session pair: a dot on the tool mark for "this is being written to
// right now", and a fuel gauge for how much of its context window is left. The
// dot is drawn only while the agent is working and the gauge only while the
// session is recent, so a list of several hundred past sessions is untouched.
function updateRowContext(row, context, promptCache, contextSnapshot) {
  const gauge = row.querySelector('.row-context');
  if (!gauge) return;
  const percentLeft = context ? Number(context.percentLeft) : NaN;
  if (!Number.isFinite(percentLeft)) {
    gauge.classList.toggle('hidden', !promptCache);
    gauge.dataset.tone = '';
    gauge.querySelector('.row-context-meter').classList.add('hidden');
    gauge.querySelector('.row-context-value').textContent = promptCache ? t('session.cacheEstimate', { minutes: promptCache.minutes }) : '';
    sessionRowsApi.setSessionTooltip(gauge, promptCache ? contextSnapshot : null, promptCache, t, limitWindowsView);
    return;
  }
  gauge.classList.remove('hidden');
  gauge.querySelector('.row-context-meter').classList.remove('hidden');
  // Headroom is what decides the colour whichever way the number is written:
  // a gauge reading "93% used" is the same emergency as one reading "7% left".
  gauge.dataset.tone = String(context.tone || '');
  // The session gauge has its own Remaining/Used preference rather than
  // following AI Tool Limits: that setting describes provider quota meters,
  // where the number a plan is sold on is what is left, while a context
  // window is a budget being spent and the clients themselves show used.
  // Default is used, matching Codex and Claude Code's own readouts.
  const showUsed = state.settings?.sessionContextMetric !== 'remaining';
  const percent = showUsed ? Number(context.percentUsed) : percentLeft;
  sessionRowsApi.setSessionTooltip(gauge, context, promptCache, t, limitWindowsView);
  gauge.querySelector('.row-context-value').textContent = `${percent}%`;
  gauge.querySelector('.row-context-fill').style.setProperty('--bar-scale', String(percent / 100));
}

// Flare the row's live dot once when that session's transcript actually moved,
// reusing the titlebar dot's one-shot pattern (remove, reflow, re-add) rather
// than running a perpetual pulse: a session that is open but idle should look
// different from one that is generating right now, and an `infinite` animation
// in an always-open widget never lets the compositor idle. The reduced-motion
// rules already neutralise every animation, so this needs no guard of its own.
// A session row already leads with the client's own icon, so its state mark is a
// small dot at the icon's corner rather than the dock card's glyph stack: a
// spinner or a check drawn over a vendor logo reads as part of the logo and
// muddies it, and the card has no such icon to compete with.
//
// The old idiom is kept - a green dot means "active right now" - with the dot
// simply not drawn once the transcript says the turn is over. No spinner, no
// check, no idle placeholder: a quiet row shows nothing, exactly as before.
const rowLiveMarkup = '<span class="row-live-dot"></span><span class="row-live-waiting"></span>';

function updateRowLive(row, activityState, activityAt) {
  const dot = row.querySelector('.row-live');
  if (!dot) return;
  // Running keeps the green dot; explicit waiting gets a static attention mark.
  // Finished and historical rows stay quiet.
  const active = activityState === 'running';
  dot.classList.toggle('is-active', active);
  dot.classList.toggle('is-waiting', activityState === 'waiting');
  dot.setAttribute('aria-label', activityState === 'waiting' ? t('session.waiting') : active ? (t('session.running') || 'Running') : '');
  dot.setAttribute('role', 'img');
  dot.setAttribute('aria-hidden', activityState === 'waiting' || active ? 'false' : 'true');
  const previous = Number(row.dataset.activityAt || 0);
  const next = Number(activityAt) || 0;
  if (next > 0) row.dataset.activityAt = String(next);
  // Never on a first render: a list that flashes every dot as it arrives says
  // nothing about which session just moved.
  if (!active || !previous || next <= previous) return;
  dot.classList.remove('pulse');
  void dot.offsetWidth;
  dot.classList.add('pulse');
}

function updateRow(row, { name, subtitle, subtitleIdentity, subagentCountLabel, activity, detail, sessionDetailHeading, value, cost, unpricedTokens, barValue, max, color, barBackground, accordionRows, deviceDetail, stale, platform, local, client, clientLabel, sourceDevice, kind, modelSource, cacheReadTokens, outputTokens, unclassifiedTokens, modelRows, modelLabel, modelTooltipEntries, titleModelLabel, reasoningEffort, tokenDataUnavailable, sessionDetailAvailable, sessionGroup, running, activityState, context, promptCache, contextSnapshot, sortTime }) {
  const width = rowWidth(barValue, max);
  const isExpanded = row.classList.contains('expanded');
  // `running` still drives the row class for layout, but the mark's own state
  // comes from `activityState`, which is what reads the transcript's turn-end
  // boundary rather than only the recency window.
  row.className = `row${kind ? ` ${kind}-row` : ''}${stale ? ' stale' : ''}${local ? ' local' : ''}${running ? ' running' : ''}`;
  row.setAttribute('aria-description', local ? 'This device' : '');

  if (cacheReadTokens !== undefined || outputTokens !== undefined || unclassifiedTokens !== undefined) {
    row.dataset.cacheRead = cacheReadTokens || 0;
    row.dataset.outputTokens = outputTokens || 0;
    row.dataset.unclassifiedTokens = unclassifiedTokens || 0;
    row.dataset.totalTokens = value || 0;
    row.dataset.name = name || '';
  }
  if (platform !== undefined) row.dataset.platform = platform || '';
  if (client !== undefined) row.dataset.client = client || '';
  if (kind !== undefined) row.dataset.kind = kind || '';
  if (sessionGroup) row.dataset.sessionGroup = sessionGroup;
  else delete row.dataset.sessionGroup;
  if (client === 'reasonix' && kind === 'session') row.dataset.reasonixDetail = String(sessionDetailAvailable === true);
  else delete row.dataset.reasonixDetail;
  const interactive = Boolean(sessionGroup) || (kind === 'session'
    && sessionRowsApi.sessionRowDetailAvailable({ client, sessionDetailAvailable }));
  const mark = row.querySelector('.row-mark');
  const iconKind = iconKindFor({ key: row.dataset.key, platform: row.dataset.platform || '', client: row.dataset.client || '', modelSource }, state.breakdown);
  if (iconKind.kind === 'icon') {
    mark.className = `row-mark row-icon ${iconKind.iconClass}`;
    mark.style.background = '';
  } else {
    mark.className = 'row-mark dot';
    mark.style.background = color;
  }
  const titleEl = row.querySelector('.row-title');
  const subtitleEl = row.querySelector('.row-subtitle');
  let subtitleTextEl = subtitleEl;
  const splitSubtitle = Boolean(subagentCountLabel);
  subtitleEl.classList.toggle('has-subagent-count', splitSubtitle);
  if (splitSubtitle) {
    subtitleTextEl = subtitleEl.querySelector('.session-subtitle-identity');
    if (!subtitleTextEl) {
      subtitleTextEl = document.createElement('span');
      subtitleTextEl.className = 'session-subtitle-identity';
      const count = document.createElement('span');
      count.className = 'session-subagent-count';
      const content = subtitleEl.querySelector('.overflow-text-content') || subtitleEl;
      rendererDom.reconcileChildren(content, [subtitleTextEl, count]);
      bindHoverMarquee(subtitleTextEl);
    }
  }
  const subtitleText = sessionRowsApi.sessionSubtitleForDisplay(
    { client, clientLabel }, splitSubtitle ? subtitleIdentity || '' : subtitle,
    { keepClient: iconKind.kind !== 'icon' }
  );
  if (splitSubtitle) {
    subtitleEl.querySelector('.session-subagent-count').textContent = `${subtitleText ? ' · ' : ''}${subagentCountLabel}`;
    overflowText.update(subtitleEl);
  }
  // A multi-model session abbreviates to "N models"; that label opens the same
  // tooltip the context gauge carries, one row per model with its tokens and
  // share of the session. A titled row prints the label inside the
  // client · model line; untitled rows fold it into the title instead. Both
  // use the shared model/effort node so each label keeps its own tooltip.
  // A review heading explicitly identifies its model span before the time.
  const modelEntries = Array.isArray(modelTooltipEntries) && modelTooltipEntries.length > 1
    ? modelTooltipEntries : null;
  const metadataRow = { client, modelLabel: modelLabel || '', modelTooltipEntries: modelTooltipEntries || [], reasoningEffort };
  const metadataLabel = sessionRowsApi.sessionModelMetadataLabel(metadataRow);
  const hasMetadata = Boolean(modelEntries || sessionRowsApi.sessionReasoningEffortForRow(metadataRow));
  const replacePlain = (element, text) => {
    const content = element.querySelector('.overflow-text-content') || element;
    rendererDom.reconcileChildren(content, [document.createTextNode(text || '')]);
    overflowText.update(element);
  };
  const replaceMetadata = (element, text, start) => {
    const content = element.querySelector('.overflow-text-content') || element;
    rendererDom.reconcileChildren(content, [document.createTextNode(text.slice(0, start)),
      sessionRowsApi.sessionModelMetadataNode(document, metadataRow, { translate: t, view: limitWindowsView }),
      document.createTextNode(text.slice(start + metadataLabel.length))]);
    overflowText.update(element);
  };
  const subtitleShowsModel = Boolean(!titleModelLabel && hasMetadata && metadataLabel && String(subtitleText || '').endsWith(metadataLabel));
  if (subtitleShowsModel) {
    replaceMetadata(subtitleTextEl, subtitleText, subtitleText.length - metadataLabel.length);
  } else {
    replacePlain(subtitleTextEl, subtitleText);
  }
  const titleShowsModel = hasMetadata && metadataLabel && (
    titleModelLabel ? String(name || '').startsWith(metadataLabel)
      : !subtitleShowsModel && String(name || '').endsWith(metadataLabel)
  );
  if (titleEl.classList.contains('limit-detail-tooltip-wrap')) limitWindowsView.setDetailTooltip(titleEl, null);
  if (titleShowsModel) replaceMetadata(titleEl, name, titleModelLabel ? 0 : name.length - metadataLabel.length);
  else replacePlain(titleEl, name);
  subtitleEl.classList.toggle('hidden', !subtitleText && !subagentCountLabel);
  // The activity line carries time, calls, cache hit and tok/s; a narrow window
  // fades and scrolls it on hover the way the title does rather than wrapping.
  const activityEl = row.querySelector('.row-activity');
  setHoverMarqueeText(activityEl, activity);
  activityEl.classList.toggle('hidden', !activity);
  // Local sessions keep their usual density; only a confirmed remote source
  // adds a separate line below the session's activity.
  const deviceEl = row.querySelector('.row-device');
  if (kind === 'session') {
    window.TokenMonitorDomReconcile.data(row, { sourceDevice, sessionDetailHeading });
    deviceEl.classList.add('hidden');
  } else {
    const remoteDevice = sessionRowsApi.remoteSessionDevice(sourceDevice, state.settings?.deviceId);
    setHoverMarqueeText(deviceEl, remoteDevice?.name || '');
    deviceEl.classList.toggle('hidden', !remoteDevice);
    if (remoteDevice) {
      const deviceKind = deviceIconsApi.deviceIconKind(state.settings, remoteDevice);
      const content = deviceEl.querySelector('.overflow-text-content') || deviceEl;
      const existingIcon = content.querySelector('.device-kind-icon');
      const icon = existingIcon || deviceIconsApi.deviceIconNode(document, deviceKind);
      icon.className = `device-kind-icon device-kind-${deviceKind}`;
      limitWindowsView.setDetailTooltip(icon, [{ full: `${remoteDevice.name} · ${t(`devices.kind.${deviceKind}`)}` }]);
      if (!existingIcon) content.prepend(icon);
      overflowText.update(deviceEl);
    }
  }
  // Move the ID into Details for named sessions. A project can label several
  // untitled sessions, so keep their IDs visible to distinguish them.
  const shownDetail = kind === 'session' && interactive && activity && !sessionDetailHeading ? '' : detail;
  const detailEl = row.querySelector('.row-detail');
  setHoverMarqueeText(detailEl, shownDetail);
  detailEl.classList.toggle('hidden', !shownDetail);
  const valueEl = row.querySelector('.row-value');
  const exactTokenLabel = formatNumber(value);
  const tokenLabel = formatDetailTokens(value);
  if (tokenDataUnavailable === true) {
    row.dataset.tokenDataUnavailable = 'true';
    cancelRowNumberAnimation(valueEl);
    valueEl.textContent = tokenLabel;
    decorateDetailTokenElement(valueEl, value, { enabled: false });
  } else {
    delete row.dataset.tokenDataUnavailable;
    // Metadata-only updates must not replace the glyphs of a matching roll.
    // Changed readings are restarted from the captured visual value below.
    if (rowNumberAnimations.get(valueEl)?.target !== Number(value)) {
      cancelRowNumberAnimation(valueEl);
      valueEl.textContent = tokenLabel;
    }
    decorateDetailTokenElement(valueEl, value);
  }
  valueEl.dataset.motionValue = String(Number(value) || 0);
  row.dataset.motionValue = String(Number(value) || 0);
  const costEl = row.querySelector('.row-cost');
  costEl.title = t('widget.cost');
  const costLabelText = formatCost(cost || 0, unpricedTokens);
  costEl.textContent = unpricedTokens > 0 ? (cost > 0 ? `${formatCost(cost)} + ?` : '—') : costLabelText;
  costEl.setAttribute('aria-label', costLabelText);
  // The row builder already applied the shared gate (recent enough to have a
  // reading), so this draws whatever arrived rather than re-deciding from
  // `running` - that second gate is exactly what made the dock card and this
  // list disagree about whether a session still had a gauge.
  updateRowContext(row, context, promptCache, contextSnapshot);
  updateRowLive(row, activityState || (running === true ? 'running' : 'idle'), sortTime);
  const fill = row.querySelector('.bar-fill');
  fill.style.background = barBackground || color;
  applyBarScale(fill, width / 100);

  const accordionInner = row.querySelector('.row-accordion-inner');
  if (deviceDetail) {
    renderDeviceAccordion(accordionInner, deviceDetail);
    row.classList.add('has-accordion');
    if (isExpanded) row.classList.add('expanded');
  } else if (Array.isArray(accordionRows) && accordionRows.length > 0) {
    const accordionSignature = JSON.stringify([
      detailTokenDisplaySignature(),
      accordionRows.map((tool) => [tool.name, tool.value, Math.round(tool.percent), tool.color])
    ]);
    if (accordionInner.dataset.signature !== accordionSignature) {
      const content = document.createElement('div');
      content.className = 'accordion-content project-tool-breakdown';
      for (const tool of accordionRows) {
        const item = document.createElement('div');
        item.className = 'accordion-row project-tool-row';
        const label = document.createElement('div');
        label.className = 'accordion-label';
        const mark = document.createElement('span');
        mark.className = 'project-tool-mark';
        mark.style.background = tool.color;
        const text = document.createElement('span');
        text.textContent = tool.name;
        const percent = document.createElement('span');
        percent.className = 'accordion-pct';
        percent.textContent = `${Math.round(tool.percent)}%`;
        label.append(mark, text, percent);
        const tokens = document.createElement('span');
        tokens.className = 'accordion-value';
        tokens.textContent = formatDetailTokens(tool.value);
        decorateDetailTokenElement(tokens, tool.value);
        item.append(label, tokens);
        content.append(item);
      }
      accordionInner.replaceChildren(content);
      accordionInner.dataset.signature = accordionSignature;
    }
    row.classList.add('has-accordion');
    if (isExpanded) row.classList.add('expanded');
  } else if (kind !== 'session' && value > 0 && (
    cacheReadTokens !== undefined
    || outputTokens !== undefined
    || unclassifiedTokens !== undefined
    || (Array.isArray(modelRows) && modelRows.length > 0)
  )) {
    renderToolDetailAccordion(accordionInner, {
      name,
      value,
      cacheReadTokens,
      outputTokens,
      unclassifiedTokens,
      modelRows,
      tokenDetailsAvailable: cacheReadTokens !== undefined || outputTokens !== undefined || unclassifiedTokens !== undefined
    });
    row.classList.add('has-accordion');
    if (isExpanded) row.classList.add('expanded');
  } else {
    accordionInner.replaceChildren();
    delete accordionInner.dataset.signature;
    delete accordionInner.dataset.detailMode;
    row.classList.remove('has-accordion');
    row.classList.remove('expanded');
  }
  const rowHead = row.querySelector('.row-head');
  const hasAccordion = row.classList.contains('has-accordion');
  accordionInner.inert = !row.classList.contains('expanded');
  const costLabel = `, ${t('dashboard.stat.totalCost')}: ${costLabelText}`;
  sessionRowsApi.applyBreakdownRowSemantics(row, rowHead, {
    interactive,
    hasAccordion,
    expanded: row.classList.contains('expanded'),
    ariaLabel: hasAccordion
      ? `${name}, ${t('dashboard.stat.totalTokens')}: ${exactTokenLabel}${costLabel}`
      : name
  });
}

function applyHomeListMark(mark, iconKind, color) {
  if (iconKind.kind === 'icon') {
    mark.className = `home-list-mark row-icon ${iconKind.iconClass}`;
    mark.style.background = '';
    return;
  }
  mark.className = 'home-list-mark';
  mark.style.background = color;
}

function sessionPageButton(direction) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `session-page-button session-page-${direction}`;
  const icon = document.createElement('span');
  icon.className = 'session-page-icon';
  icon.setAttribute('aria-hidden', 'true');
  button.append(icon);
  button.addEventListener('click', () => {
    state.sessionPage += direction === 'previous' ? -1 : 1;
    state.rowSignature = '';
    els.breakdown.scrollTop = 0;
    render();
  });
  return button;
}

function sessionPager() {
  const pager = document.createElement('nav');
  pager.className = 'session-pager';
  const status = document.createElement('span');
  status.className = 'session-page-status';
  pager.append(
    sessionPageButton('previous'),
    status,
    sessionPageButton('next')
  );
  return pager;
}

function renderSessionPager(page) {
  const visible = page?.paginated === true;
  els.sessionPagerHost.classList.toggle('hidden', !visible);
  const signature = visible
    ? JSON.stringify([currentLocale(), page.page, page.pageCount, page.start, page.end, page.total])
    : '';
  if (signature === state.sessionPagerSignature) return;
  state.sessionPagerSignature = signature;
  if (!visible) {
    els.sessionPagerHost.replaceChildren();
    return;
  }
  let pager = els.sessionPagerHost.querySelector('.session-pager');
  if (!pager) {
    pager = sessionPager();
    els.sessionPagerHost.append(pager);
  }
  pager.setAttribute('aria-label', t('sessions.pagination'));
  const previous = pager.querySelector('.session-page-previous');
  const next = pager.querySelector('.session-page-next');
  for (const [button, labelKey] of [
    [previous, 'sessions.pagePrevious'],
    [next, 'sessions.pageNext']
  ]) {
    button.setAttribute('aria-label', t(labelKey));
  }
  previous.disabled = page.page === 0;
  next.disabled = page.page >= page.pageCount - 1;
  pager.querySelector('.session-page-status').textContent = t('sessions.pageRange', page);
}

function updateSessionToolScrollButtons() {
  const strip = els.sessionToolFilterItems;
  const overflow = strip.scrollWidth > strip.clientWidth + 1;
  els.sessionToolFilter.classList.toggle('has-overflow', overflow);
  els.sessionToolPrevious.disabled = !overflow || strip.scrollLeft <= 1;
  els.sessionToolNext.disabled = !overflow || strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1;
}

function sessionToolClients(row) {
  if (row.kind !== 'session' && row.kind !== 'summary') return [];
  return [row.client, ...(row.groupRows || []).map(member => member.client)].filter(Boolean);
}

function sessionSearchQuery() {
  return String(state.sessionSearchQuery || '').trim();
}

function setSessionSearchStatus(query, count) {
  if (!els.sessionSearchStatus) return;
  const text = query
    ? t('sessions.searchResults', { count })
    : '';
  if (els.sessionSearchStatus.textContent !== text) els.sessionSearchStatus.textContent = text;
}

function syncSessionSearchChrome() {
  const sessionsVisible = state.breakdown === 'session' && !state.openSession;
  const modelsVisible = state.breakdown === 'model';
  const visible = sessionsVisible || modelsVisible;
  const open = visible && state.sessionSearchOpen;
  els.sessionSortToggle.classList.toggle('hidden', !sessionsVisible);
  const sortLabel = t(state.sessionSort === 'tokens' ? 'sortMostTokens' : 'sortNewest').replace(/^↕ /, '');
  if (els.sessionSortToggle.textContent !== sortLabel) els.sessionSortToggle.textContent = sortLabel;
  els.sessionSearchToggle?.classList.toggle('hidden', !visible);
  els.sessionSearchToggle?.classList.toggle('is-active', open);
  els.sessionSearchToggle?.setAttribute('aria-expanded', String(open));
  if (visible) {
    const label = t(modelsVisible ? 'models.filter' : 'sessions.search');
    els.sessionSearchToggle?.setAttribute('aria-label', label);
    els.sessionSearchInput?.setAttribute('aria-label', label);
    if (els.sessionSearchInput) els.sessionSearchInput.placeholder = label;
  }
  els.sessionSearchHost?.classList.toggle('hidden', !visible);
  els.sessionSearchHost?.classList.toggle('is-open', open);
  if (els.sessionSearchHost) {
    els.sessionSearchHost.inert = !open;
    els.sessionSearchHost.setAttribute('aria-hidden', String(!open));
  }
  if (!sessionSearchComposing && els.sessionSearchInput && els.sessionSearchInput.value !== state.sessionSearchQuery) {
    els.sessionSearchInput.value = state.sessionSearchQuery;
  }
  els.sessionSearchClear?.classList.toggle('hidden', !state.sessionSearchQuery);
  if (!open) setSessionSearchStatus('', 0);
}

function updateSessionSearchQuery(value) {
  const next = String(value || '');
  if (next === state.sessionSearchQuery) return;
  state.sessionSearchQuery = next;
  state.sessionPage = 0;
  els.breakdown.scrollTop = 0;
  const cache = state.sessionRowsCache;
  if (state.breakdown === 'session' && cache?.stats === state.stats && cache?.period === state.period) {
    syncSessionSearchChrome();
    const incompleteHint = sessionBreakdownIncomplete()
      ? 'sessions.incomplete' : '';
    overflowText.batch(() => renderRows(cache.rows, { incompleteHint, fromSearch: true, reuseToolFilter: true }));
    return;
  }
  render({ fromSearch: true });
}

function sessionSearchEmptyNode(query) {
  const empty = document.createElement('div');
  empty.className = 'session-search-empty';
  const text = document.createElement('p');
  text.className = 'session-search-empty-text';
  text.textContent = state.breakdown === 'model'
    ? t('models.noMatches')
    : t('sessions.searchNoResults', { query });
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'session-search-empty-clear';
  clear.textContent = t('sessions.searchClear');
  clear.addEventListener('click', () => {
    updateSessionSearchQuery('');
    els.sessionSearchInput?.focus({ preventScroll: true });
  });
  empty.append(text, clear);
  return empty;
}

// Filter only the session list; shared projections also feed Home and details.
function renderSessionToolFilter(rows) {
  const host = els.sessionToolFilter;
  const strip = els.sessionToolFilterItems;
  const clients = [...new Set(rows.flatMap(sessionToolClients))];
  clients.sort((a, b) => KNOWN_CLIENTS.findIndex(client => client.id === a) - KNOWN_CLIENTS.findIndex(client => client.id === b) || a.localeCompare(b));
  if (state.sessionToolFilter && (clients.length < 2 || !clients.includes(state.sessionToolFilter))) {
    state.sessionToolFilter = '';
    state.sessionPage = 0;
  }
  host.classList.toggle('hidden', clients.length < 2);
  host.setAttribute('aria-label', t('sessions.filterTools'));
  els.sessionToolPrevious.setAttribute('aria-label', t('sessions.toolsPrevious'));
  els.sessionToolNext.setAttribute('aria-label', t('sessions.toolsNext'));
  const signature = JSON.stringify([currentLocale(), clients, state.sessionToolFilter]);
  if (host.dataset.signature !== signature) {
    host.dataset.signature = signature;
    const focused = strip.contains(document.activeElement) ? document.activeElement.dataset.client : null;
    const buttons = ['', ...clients].map(client => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'session-tool-filter-button';
      button.dataset.client = client;
      const label = client ? clientLabels[client] || client : t('sessions.allTools');
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-pressed', String(state.sessionToolFilter === client));
      if (client && clientsWithIcon.has(client)) {
        const icon = document.createElement('span');
        icon.className = `row-icon row-icon-${client}`;
        icon.setAttribute('aria-hidden', 'true');
        button.append(icon);
      } else {
        button.textContent = label;
      }
      button.addEventListener('click', () => {
        state.sessionToolFilter = state.sessionToolFilter === client ? '' : client;
        state.sessionPage = 0;
        state.rowSignature = '';
        els.breakdown.scrollTop = 0;
        render();
      });
      return button;
    });
    strip.replaceChildren(...buttons);
    if (focused !== null) buttons.find(button => button.dataset.client === focused)?.focus({ preventScroll: true });
  }
  updateSessionToolScrollButtons();
  return state.sessionToolFilter ? rows.filter(row => sessionToolClients(row).includes(state.sessionToolFilter)) : rows;
}

const BREAKDOWN_EMPTY_KEYS = {
  tool: 'home.noTools',
  device: 'home.noDevices',
  model: 'home.noModels',
  project: 'projects.empty',
  session: 'home.noSessions'
};
const BREAKDOWN_GHOST_ROWS = 4;

// Session rows carry a subtitle and an activity line, project rows a subtitle.
function breakdownGhostRow(lines) {
  const row = document.createElement('div');
  row.className = 'row is-ghost';
  const head = document.createElement('div');
  head.className = 'row-head';
  const name = document.createElement('div');
  name.className = 'row-name';
  const label = document.createElement('div');
  label.className = 'row-label';
  label.append(ghostCell('row-title', ghostBar('name')));
  if (lines > 1) label.append(ghostCell('row-subtitle', ghostBar('sub')));
  if (lines > 2) label.append(ghostCell('row-activity', ghostBar('sub')));
  name.append(ghostCell('row-mark ghost-fill'), label);
  const metrics = document.createElement('div');
  metrics.className = 'row-metrics';
  metrics.append(ghostCell('row-value', ghostBar('num')), ghostCell('row-cost', ghostBar('num-sm')));
  head.append(name, metrics);
  const body = document.createElement('div');
  body.className = 'row-body';
  const bar = document.createElement('div');
  bar.className = 'bar';
  body.append(bar);
  row.append(head, body);
  return row;
}

// An empty list keeps the page's shape with ghosts of its rows under a line
// that says why. As on Home, a first scan still landing pulses and reads as
// collecting; a settled empty period stays still.
function breakdownGhostNodes(pending, reasonText = '') {
  const reason = document.createElement('p');
  reason.className = 'breakdown-empty-reason';
  reason.setAttribute('role', 'status');
  reason.textContent = reasonText || t(pending ? 'home.usageCollecting' : BREAKDOWN_EMPTY_KEYS[state.breakdown] || 'home.noTools');
  const list = document.createElement('div');
  list.className = `ghost-list breakdown-ghost-list${pending ? ' is-pending' : ''}`;
  list.setAttribute('aria-hidden', 'true');
  const lines = state.breakdown === 'session' ? 2 : 1;
  for (let index = 0; index < BREAKDOWN_GHOST_ROWS; index++) list.append(breakdownGhostRow(lines));
  return [reason, list];
}

function renderSessionToolSubtotal(rows, incomplete) {
  const client = state.sessionToolFilter;
  els.sessionToolSubtotal.classList.toggle('hidden', !client);
  if (!client) return;
  const period = state.stats.periods[state.period];
  // Synced TOTAL can include Month-only detail, even for a same-device headless agent.
  const partialAllTimeRows = state.period === 'allTime' && (
    state.mode === 'sync' || (state.stats.snapshot && !allTimeSessions.current())
  );
  const { tokens, cost, unpriced } = sessionRowsApi.sessionToolSubtotal(period, rows, client, incomplete || partialAllTimeRows);
  els.sessionToolSubtotalLabel.textContent = t('sessions.toolSubtotal', { tool: clientLabels[client] || client });
  els.sessionToolSubtotalTokens.textContent = tokens === null ? '—' : formatNumber(tokens);
  const total = Number(period.totalTokens);
  const share = tokens === null || !(total > 0) ? null : tokens / total;
  els.sessionToolSubtotalShare.textContent = share === null ? ''
    : t('sessions.toolSubtotalShare', { percent: share > 0 && share < 0.005 ? '<1%' : `${Math.round(share * 100)}%` });
  setTotalCost(cost, unpriced, true, els.sessionToolSubtotalCost);
}

// A fixed range still loading shows its list as pulsing ghosts under the
// loading reason. The cleared row signature lets the first real rows replace them.
function renderPeriodLoadingRows(reason) {
  const signature = JSON.stringify(['period-loading', state.breakdown, reason]);
  if (els.breakdown.dataset.ghost !== signature || !els.breakdown.querySelector(':scope > .breakdown-ghost-list')) {
    els.breakdown.replaceChildren(...breakdownGhostNodes(true, reason));
    els.breakdown.dataset.ghost = signature;
  }
  state.rowSignature = '';
  state.sessionRowsCache = null;
  renderSessionPager(null);
  // The query stays; its result count belonged to the previous range.
  setSessionSearchStatus('', 0);
}

function renderRows(rows, { incompleteHint = '', fromSearch = false, reuseToolFilter = false } = {}) {
  const searchQuery = state.breakdown === 'session' || state.breakdown === 'model' ? sessionSearchQuery() : '';
  if (state.breakdown === 'model' && searchQuery) {
    const query = searchQuery.toLowerCase();
    rows = rows.filter(row => row.name.toLowerCase().includes(query));
  }
  if (state.breakdown === 'session') {
    rows = reuseToolFilter
      ? state.sessionToolFilter ? rows.filter(row => sessionToolClients(row).includes(state.sessionToolFilter)) : rows
      : renderSessionToolFilter(rows);
    if (!reuseToolFilter) renderSessionToolSubtotal(rows, Boolean(incompleteHint));
    rows = sessionRowsApi.filterSessionRows(rows, searchQuery);
  }
  const searchEmpty = Boolean(searchQuery && rows.length === 0);
  const reasonixReadFailed = state.breakdown === 'session' && reasonixSessionList?.failed
    && !fixedPeriodRangesApi.isDerived(state.period);
  const hintText = [
    incompleteHint ? t(incompleteHint) : '',
    reasonixReadFailed ? t('sessions.reasonixReadFailed') : ''
  ].filter(Boolean).join(' ');
  if (rows.length === 0) {
    // A search with no match says so in words; ghosts would read as loading.
    // An incomplete-data hint is the reason above the ghosts when there is one.
    const pending = state.stats?.nativeRangesPending === true;
    const ghostSignature = searchEmpty ? '' : JSON.stringify([state.breakdown, pending, hintText, currentLocale()]);
    // Collector ticks re-render an empty list too; rebuilding the same ghosts
    // would restart their pulse on every tick.
    const ghostsCurrent = ghostSignature && els.breakdown.dataset.ghost === ghostSignature
      && els.breakdown.querySelector(':scope > .breakdown-ghost-list');
    if (!ghostsCurrent) {
      els.breakdown.replaceChildren();
      if (hintText) {
        const hint = document.createElement('p');
        hint.className = 'breakdown-incomplete-hint';
        hint.setAttribute('role', 'status');
        // Over pulsing ghosts the hint also says the first scan is still running.
        hint.textContent = !searchEmpty && pending ? `${t('home.usageCollecting')} ${hintText}` : hintText;
        els.breakdown.append(hint);
      }
      if (searchEmpty) els.breakdown.append(sessionSearchEmptyNode(searchQuery));
      else {
        const [reason, ghosts] = breakdownGhostNodes(pending);
        els.breakdown.append(...(hintText ? [ghosts] : [reason, ghosts]));
      }
    }
    if (ghostSignature) els.breakdown.dataset.ghost = ghostSignature;
    else delete els.breakdown.dataset.ghost;
    renderSessionPager(null);
    state.rowSignature = '';
    renderProjectBreakdownFooter();
    setSessionSearchStatus(searchQuery, 0);
    return;
  }
  // The row signature was cleared with the ghosts, so the rows below replace them.
  delete els.breakdown.dataset.ghost;
  const page = breakdownPage(rows, { breakdown: state.breakdown, page: state.sessionPage });
  state.sessionPage = page.page;
  renderSessionPager(page);
  setSessionSearchStatus(searchQuery, page.total);
  const visibleRows = page.rows;
  const max = barScaleMax(rows);
  const signature = JSON.stringify([
    state.breakdown,
    hintText,
    page.page,
    page.total,
    visibleRows.map((row) => row.key)
  ]);
  const children = Array.from(els.breakdown.children);
  const existingHint = children.find((child) => child.classList.contains('breakdown-incomplete-hint'));
  const existing = new Map(children
    .filter((child) => child !== existingHint)
    .map((child) => [child.dataset.key, child]));
  const structureChanged = signature !== state.rowSignature;
  const renderContext = {
    breakdown: state.breakdown,
    currency: currentCurrency(),
    currencyRatesEffective: state.settings?.currencyRatesEffective || null,
    locale: currentLocale(),
    detailTokenDisplay: detailTokenDisplaySignature(),
    showToolIcons: toolIconsEnabled(state.settings?.showToolIcons),
    deviceIconOverrides: state.settings?.deviceIconOverrides,
    deviceIconScope: state.settings?.deviceIconScope,
    // The context gauge carries its own Remaining/Used preference, so flipping
    // either it or the limits meters has to invalidate these rows.
    showLimitUsed: state.settings?.showLimitUsed === true,
    sessionContextMetric: state.settings?.sessionContextMetric === 'remaining' ? 'remaining' : 'used'
  };
  const nextFingerprints = new Map(visibleRows.map((row) => [
    row.key,
    rowRenderFingerprint(row, max, renderContext)
  ]));
  const rowsChanged = structureChanged || visibleRows.some((row) => (
    rowRenderFingerprints.get(existing.get(row.key)) !== nextFingerprints.get(row.key)
  ));
  const liveMotionSnapshot = rowsChanged && !fromSearch && !state.periodMotionActive && !state.animateBarsFromZero
    ? captureBreakdownMotion()
    : null;
  if (structureChanged) {
    const retainedKeys = new Set(visibleRows.map((row) => row.key));
    for (const [key, row] of existing) {
      if (!retainedKeys.has(key)) cancelRowNumberAnimation(row.querySelector('.row-value'));
    }
    const nodes = visibleRows.map((row) => existing.get(row.key) || rowTemplate(row));
    if (hintText) {
      const hint = existingHint || document.createElement('p');
      hint.className = 'breakdown-incomplete-hint';
      hint.setAttribute('role', 'status');
      hint.textContent = hintText;
      nodes.unshift(hint);
    }
    rendererDom.placeChildren(els.breakdown, nodes);
    state.rowSignature = signature;
  }
  const current = new Map(Array.from(els.breakdown.children)
    .filter((child) => !child.classList.contains('breakdown-incomplete-hint'))
    .map((child) => [child.dataset.key, child]));
  overflowText.batch(() => {
    for (const rowData of visibleRows) {
      const row = current.get(rowData.key);
      if (!row) continue;
      const fingerprint = nextFingerprints.get(rowData.key);
      if (state.breakdown === 'tool' || state.breakdown === 'model') {
        const brand = state.breakdown === 'model' ? modelVendorFor(rowData.key) || rowData.key : rowData.key;
        rowData.color = widgetColor(brand, rowData.color);
        row.style.setProperty('--brand', rowData.color);
        const total = state.stats.periods[state.period]?.totalTokens;
        row.querySelector('.row-metrics').dataset.share = total ? formatPercent(rowData.value * 100 / total) : '';
      }
      if (rowRenderFingerprints.get(row) === fingerprint) continue;
      updateRow(row, { ...rowData, barValue: rowData.barValue ?? rowData.value, max });
      if (rowData.key === 'antigravity') renderAntigravityToolUsage(row, rowData.antigravityAccounts, rowData.color);
      rowRenderFingerprints.set(row, fingerprint);
    }
  });
  renderToolDetailFooter();
  renderProjectBreakdownFooter();
  if (liveMotionSnapshot) animateBreakdownFrom(liveMotionSnapshot, { duration: 600 });
}

function deviceColor(stale) {
  return stale ? deviceStaleColor : deviceAccent;
}

function deviceRuntimeLabel(value) {
  if (value === 'electron-widget') return t('devices.runtime.widget');
  if (value === 'headless-agent') return t('devices.runtime.agent');
  return String(value || '');
}

function relativeAgeLabel(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return '';
  const diffMs = Math.max(0, Date.now() - date.getTime());
  if (diffMs < 45_000) return t('settings.age.justNow');
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 60) return t('settings.age.minutesAgo', { minutes });
  const hours = Math.round(minutes / 60);
  return hours < 24
    ? t('settings.age.hoursAgo', { hours })
    : t('settings.age.daysAgo', { days: Math.round(hours / 24) });
}

function deviceSyncedLabel(value) {
  const age = relativeAgeLabel(value);
  return age ? t('devices.synced', { age }) : '';
}

function stableColor(value, colors) {
  let hash = 0;
  for (const char of String(value || '')) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
  return colors[Math.abs(hash) % colors.length];
}

function fixedPeriodDevices() {
  const devices = state.stats?.devices || [];
  if (!fixedPeriodRangesApi.isDerived(state.period)) return devices;
  const localDevice = state.fixedPeriodSnapshot?.native
    ? devices.find(device => device.deviceId === state.settings?.deviceId)
    : undefined;
  return fixedPeriodRangesApi.devicesForReadySnapshot(state.fixedPeriodSnapshot, state.period, localDevice);
}

function fixedPeriodSources() {
  return fixedPeriodRangesApi.joinDeviceHistorySources(
    state.fixedPeriodHistory?.deviceHistories || [],
    state.stats?.devices || []
  );
}

function buildFixedPeriodSourcesSnapshot() {
  const meta = state.fixedPeriodHistory?.fixedPeriods || {};
  const snapshot = fixedPeriodRangesApi.fixedPeriodSnapshotFromDevices(state.period, fixedPeriodSources(), {
    historyEnabled: state.settings?.historyEnabled !== false,
    historyAvailable: meta.historyTransportAvailable === true,
    todayKey: fixedPeriodTodayKey(),
    locale: currentCalendarLocale(),
    weekStartsOn: state.mode === 'sync' ? state.settings?.syncWeekStartsOn : undefined
  });
  if (snapshot.status !== 'ready') return snapshot;
  // History supplies client totals without the session evidence for attribution.
  const tokens = Number(snapshot.period.clients?.antigravity || 0);
  const costUsd = Number(snapshot.period.clientCosts?.antigravity || 0);
  const rows = tokens > 0 || costUsd > 0
    ? [{ key: '__unattributed__', label: t('antigravity.accountUsage.unattributed'), unattributed: true, tokens, costUsd, share: 1 }]
    : [];
  return { ...snapshot, antigravityAccounts: {
    ...state.stats?.antigravityAccounts, byPeriod: { [state.period]: rows }
  } };
}

function deviceRowsForPeriod() {
  const localId = state.settings?.deviceId || '';
  return fixedPeriodDevices().map((device) => {
    const breakdown = deviceBreakdownApi.deviceBreakdownForPeriod(device, state.period, {
      clientLabels,
      clientColors,
      fallbackColor: clientColors.default,
      latestModelLabel: t('session.latestModel'),
      unattributedLabel: t('dashboard.tooltip.unclassified')
    });
    const period = device.periods?.[state.period] || {};
    const runtime = deviceRuntimeLabel(device.agentRuntime);
    const version = device.agentVersion ? `${runtime ? `${runtime} ` : ''}v${device.agentVersion}` : runtime;
    const metaParts = [deviceBreakdownApi.devicePlatformLabel(device.platform, device.osName, device.osVersion), version, deviceSyncedLabel(device.updatedAt)].filter(Boolean);
    return {
      key: device.deviceId,
      name: deviceBreakdownApi.deviceLabel(device),
      value: breakdown.totalTokens,
      cost: Number(period.costUsd || 0),
      unpricedTokens: Number(period.unpricedTokens || 0),
      color: deviceColor(Boolean(device.stale)),
      stale: Boolean(device.stale),
      platform: device.platform || '',
      local: Boolean(localId) && device.deviceId === localId,
      deviceDetail: {
        ...breakdown,
        emptyText: breakdown.totalTokens > 0 ? t('devices.detailsUnavailable') : t('home.noTools'),
        metaParts,
        deviceId: device.deviceId
      }
    };
  }).sort((a, b) => b.value - a.value);
}

function attributionComponent(period, field, key) {
  const aggregateField = {
    clientCacheReads: 'cacheReadTokens',
    modelCacheReads: 'cacheReadTokens',
    clientCacheWrites: 'cacheWriteTokens',
    modelCacheWrites: 'cacheWriteTokens',
    clientOutputs: 'outputTokens',
    modelOutputs: 'outputTokens',
    clientUnclassifiedTokens: 'unclassifiedTokens',
    modelUnclassifiedTokens: 'unclassifiedTokens'
  }[field];
  return usageAttributionRowsApi.attributionValue(
    period?.[field],
    period?.[aggregateField],
    key
  );
}

function periodAttributionRows(period, values, costs, unpricedTokens) {
  const rows = usageAttributionRowsApi.attributionRows(values, costs, {
    totalValue: period?.totalTokens,
    totalCost: period?.costUsd,
    totalUnpricedTokens: period?.unpricedTokens,
    unpricedTokens
  });
  return usageAttributionRowsApi.visibleAttributionRows(rows, formatCost);
}

function selectedAntigravityAccounts() {
  const accounts = state.stats?.antigravityAccounts;
  const period = state.period;
  const snapshot = state.fixedPeriodSnapshot;
  const fixed = fixedPeriodRangesApi.isDerived(period);
  const data = fixed && snapshot?.antigravityAccounts ? snapshot.antigravityAccounts : accounts;
  const unmappedCount = data?.unmappedEmails?.length ?? accounts?.unmappedEmails?.length ?? 0;
  const activeAlias = data?.activeAlias || accounts?.activeAlias || '';
  if (fixed && (snapshot?.status !== 'ready' || snapshot.selection !== period)) return { rows: [], unmappedCount, activeAlias };
  return { rows: data?.byPeriod?.[period] || [], unmappedCount, activeAlias };
}

function antigravityUsageText(account) {
  return `${formatNumber(account.tokens)} · ${formatCost(account.costUsd)}`;
}

function antigravityAccountUsageNodes({ rows, unmappedCount }, showBars = false) {
  const zeroCost = String(formatCost(0));
  const nodes = rows.filter(account => (
    account.tokens > 0
    || (account.unattributed ? String(formatCost(account.costUsd)) !== zeroCost : account.costUsd > 0)
  )).map(account => {
    const row = document.createElement('div');
    row.className = 'antigravity-usage-row';
    if (account.unattributed) row.classList.add('antigravity-usage-unattributed');
    const label = document.createElement('span');
    label.className = 'antigravity-usage-label';
    label.textContent = account.unattributed ? t('antigravity.accountUsage.unattributed') : account.label;
    row.append(label);
    if (showBars) {
      const track = document.createElement('span');
      track.className = 'antigravity-usage-track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('span');
      fill.style.width = `${Math.max(0, Math.min(1, account.share)) * 100}%`;
      track.append(fill);
      row.append(track);
    }
    const value = document.createElement('span');
    value.className = 'antigravity-usage-value';
    value.textContent = antigravityUsageText(account);
    row.append(value);
    return row;
  });
  if (unmappedCount > 0) {
    const hint = document.createElement('button');
    hint.type = 'button';
    hint.className = 'antigravity-usage-hint';
    hint.textContent = t('antigravity.accountUsage.unmappedEmails', { count: unmappedCount });
    hint.addEventListener('click', () => { void window.tokenMonitor.openConfig(); });
    nodes.push(hint);
  }
  return nodes;
}

function renderAntigravityToolUsage(row, accounts, color) {
  let list = row.querySelector('.antigravity-tool-accounts');
  const nodes = accounts ? widgetAccountRows(accounts, false) : [];
  if (nodes.length === 0) {
    if (list) rendererDom.clear(list);
    list?.remove();
    return;
  }
  if (!list) {
    list = document.createElement('div');
    list.className = 'antigravity-usage-list antigravity-tool-accounts';
    row.querySelector('.row-accordion').before(list);
  }
  list.style.setProperty('--antigravity-usage-color', color);
  rendererDom.reconcileChildren(list, nodes);
}

function toolRowsForPeriod(period) {
  const clientRows = periodAttributionRows(period, period?.clients, period?.clientCosts, period?.clientUnpricedTokens)
    .map(({ key: client, value, cost, unpricedTokens }) => ({ key: client, unpricedTokens, name: client === usageAttributionRowsApi.UNATTRIBUTED_KEY ? t('dashboard.tooltip.unclassified') : clientLabels[client] || client, value, cost, color: clientColors[client] || clientColors.default, stale: false, cacheReadTokens: attributionComponent(period, 'clientCacheReads', client), cacheWriteTokens: attributionComponent(period, 'clientCacheWrites', client), outputTokens: attributionComponent(period, 'clientOutputs', client), unclassifiedTokens: attributionComponent(period, 'clientUnclassifiedTokens', client), modelRows: toolDetailsApi.visibleModelRowsForTool(period, client, formatCost) }));
  if (clientRows.length > 0) {
    if (state.breakdown === 'tool') {
      const antigravity = clientRows.find(row => row.key === 'antigravity');
      if (antigravity) antigravity.antigravityAccounts = selectedAntigravityAccounts();
    }
    const separate = state.settings?.separateQoderClients === true;
    const visible = clientDisplayPreferencesApi.applyClientDisplayPreferences(clientRows, '', state.settings?.hiddenClients, KNOWN_CLIENTS, '');
    const usageSortedRows = qoderDisplayApi.groupRows(visible, separate).sort((a, b) => b.value - a.value);
    return clientDisplayPreferencesApi.applyClientDisplayPreferences(usageSortedRows, qoderDisplayApi.displayPreference(state.settings?.clientDisplayOrder, separate), '', KNOWN_CLIENTS, qoderDisplayApi.displayPreference(state.settings?.pinnedClients, separate));
  }
  if (Number(period?.totalTokens || 0) === 0) return [];
  return deviceRowsForPeriod();
}

function modelRowsForPeriod(period, rankingMetric = state.settings?.modelRankingMetric) {
  const unknownSource = usageAttributionRowsApi.unknownModelSource(period);
  const modelRows = periodAttributionRows(period, period?.models, period?.modelCosts, period?.modelUnpricedTokens).map(({ key: model, value, cost, unpricedTokens, unattributed }) => ({
    key: model,
    unpricedTokens,
    name: model === usageAttributionRowsApi.UNATTRIBUTED_KEY ? t('dashboard.tooltip.unclassified') : model,
    value,
    cost,
    unattributed,
    modelSource: model === 'unknown' ? unknownSource : null,
    color: model === 'unknown' ? (unknownSource ? clientColors[unknownSource] : 'var(--muted)') : modelColor(model),
    stale: false,
    cacheReadTokens: attributionComponent(period, 'modelCacheReads', model),
    cacheWriteTokens: attributionComponent(period, 'modelCacheWrites', model),
    outputTokens: attributionComponent(period, 'modelOutputs', model),
    unclassifiedTokens: attributionComponent(period, 'modelUnclassifiedTokens', model)
  }));
  if (modelRows.length > 0) {
    return usageAttributionRowsApi.rankRowsWithValues(modelRows, rankingMetric);
  }
  if (Number(period?.totalTokens || 0) === 0) return [];
  return toolRowsForPeriod(period);
}

function sessionPresentationOptions() {
  const formatReviewTokens = state.settings?.detailTokensUseCompactUnits === true ? formatDetailTokens : formatCompact;
  const localDevice = state.stats?.devices?.find(device => device.deviceId === state.settings?.deviceId);
  return {
    localDeviceId: state.settings?.deviceId,
    clientLabels,
    clientColors,
    modelColor,
    stableColor,
    fallbackColors: fallbackModelColors,
    archivedLabel: t('session.archived'),
    subagentLabel: t('sessions.subagent'),
    latestModelLabel: t('session.latestModel'),
    unattributedLabel: t('dashboard.tooltip.unclassified'),
    formatTokens: formatDetailTokens,
    formatTokensKey: detailTokenDisplaySignature(),
    sourcePeriods: state.stats?.periods,
    grokBotSessionIds: state.stats?.grokBotSessionIds,
    nativeSessions: state.stats?.nativeSessions?.[state.period] || {},
    localSourceDevice: localDevice ? { deviceId: localDevice.deviceId,
      name: deviceBreakdownApi.deviceLabel(localDevice), platform: localDevice.platform || '', deviceKind: localDevice.deviceKind || 'computer' } : undefined,
    subagents: {
      countLabel: (count) => t('sessions.subagentCount', { count }),
      latestModelLabel: t('session.latestModel'),
      unattributedLabel: t('dashboard.tooltip.unclassified'),
      formatTokens: formatDetailTokens
    },
    backgroundReviews: {
      label: t('sessions.backgroundReviews'),
      countLabel: (count) => t('sessions.backgroundReviewCount', { count }),
      summaryLabel: ({ latestTime, latestValue }) => [
        latestTime ? t('sessions.backgroundReviewLatest', { time: latestTime }) : '',
        latestValue > 0 ? formatReviewTokens(latestValue) : ''
      ].filter(Boolean).join(' · ')
    },
    grokBot: {
      label: t('sessions.grokBot'),
      countLabel: (count) => t('sessions.grokBotCount', { count }),
      summaryLabel: ({ latestTime }) => latestTime
        ? t('sessions.backgroundReviewLatest', { time: latestTime }) : ''
    }
  };
}

function displayedSessions(periodKey, period = state.stats?.periods?.[periodKey]) {
  const paged = periodKey === state.period ? syncedSessionPeriod() : null;
  return paged?.period.sessions ?? period?.sessions;
}

function rawSessionRowsForPeriod(period, options = sessionPresentationOptions()) {
  return sessionRowsApi.sessionRowsForPeriod({ ...period, sessions: displayedSessions(state.period, period) }, options);
}

const sessionRowLabelCache = {};

let reasonixSessionList = null;

function loadReasonixSessionList() {
  reasonixSessionList = null;
}

function sessionRowsForPeriod(period) {
  const options = sessionPresentationOptions();
  if (state.breakdown === 'session') {
    options.rowLabelCache = sessionRowLabelCache;
  }
  const rows = rawSessionRowsForPeriod(period, options);
  if (rows.length > 0) return sessionRowsApi.sessionListRows(rows, {
    ...options, sortBy: state.sessionSort, sessionTitlesEnabled: false
  });
  if (Number(period?.totalTokens || 0) === 0) return [];
  return modelRowsForPeriod(period);
}

const readAllTimeProjects = projectRowsApi.createPagedProjectReader(
  (snapshot, deviceId) => window.tokenMonitor.getSyncedFixedPeriod?.(snapshot.id, snapshot.source, 'allTimeProjects', deviceId),
  () => statsRenderScheduler.request()
);

function projectRowsForPeriod(period, stats = state.stats) {
  return projectRowsApi.projectRowsForPeriod(period, {
    clientLabels,
    clientColors,
    stableColor,
    shareBy: 'tool',
    modelColor,
    fallbackColors: fallbackModelColors,
    unknownClientLabel: t('projects.unknownTool'),
    unknownModelLabel: t('projects.unknownModel'),
    allowSessionModelAttribution: !projectRowsApi.projectBreakdownIncomplete(stats, state.period),
    nativeProjects: state.stats?.nativeProjects?.[state.period] || {}
  }).map((row) => ({
    ...row,
    subtitle: '',
    detail: '',
    barBackground: row.color,
    accordionRows: []
  }));
}

function rowsForPeriod(period) {
  if (state.breakdown === 'device') return deviceRowsForPeriod();
  if (state.breakdown === 'model') return modelRowsForPeriod(period);
  if (state.breakdown === 'session') return sessionRowsForPeriod(period);
  if (state.breakdown === 'project') return projectRowsForPeriod(period);
  return toolRowsForPeriod(period);
}

function limitViewAvailable() {
  return enabledLimitProviderSet().size > 0;
}

function effectiveViewDisplayOrderValue() {
  const raw = state.settings?.viewDisplayOrder;
  const rawIds = String(raw || '').split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);
  if (rawIds.length > 0 && !rawIds.includes('home')) {
    const normalized = viewDisplayPreferencesApi.normalizeViewDisplayOrder(raw, VIEW_DISPLAY_OPTIONS);
    return ['home', ...normalized.filter((id) => id !== 'home')].join(',');
  }
  return raw;
}

function availableBreakdownIds() {
  const order = ['home', baseBreakdownOrder[0], 'status', 'trends', 'subscriptions', ...baseBreakdownOrder.slice(1)];
  let available = state.settings?.historyEnabled === false ? order.filter((id) => id !== 'trends') : order;
  if (state.settings?.projectsEnabled === false) available = available.filter((id) => id !== 'project');
  return [...(limitViewAvailable() ? [...available, 'limits'] : available), ...pluginPageOptions().map(page => page.id)];
}

function visibleBreakdownOrder() {
  return [...viewDisplayPreferencesApi.visibleViewOrder({
    views: VIEW_DISPLAY_OPTIONS,
    orderValue: effectiveViewDisplayOrderValue(),
    hiddenValue: state.settings?.hiddenViews,
    availableIds: availableBreakdownIds(),
    includeIds: directBreakdownOverride ? [directBreakdownOverride] : []
  }), ...pluginPageOptions().map(page => page.id)];
}

function ensureBreakdownVisible() {
  if (pluginPageOptions().some(page => page.id === state.breakdown)) return;
  if (!state.pluginCatalog && pluginPlacementsApi.isHomeToken(state.breakdown)) return;
  const availableIds = availableBreakdownIds();
  if (directBreakdownOverride === state.breakdown && availableIds.includes(state.breakdown)) return;
  directBreakdownOverride = null;
  const next = viewDisplayPreferencesApi.preferredViewId({
    views: VIEW_DISPLAY_OPTIONS,
    orderValue: effectiveViewDisplayOrderValue(),
    hiddenValue: state.settings?.hiddenViews,
    availableIds,
    currentId: state.breakdown
  });
  if (next !== state.breakdown) setBreakdown(next);
}

function syncProvenanceActive() {
  return state.mode === 'sync' || Boolean(String(state.settings?.hubUrl || '').trim());
}

// ---------------------------------------------------------------------------
// Subscriptions
//
// What each account actually costs, entered by hand. Nothing here talks to a
// provider — the numbers are the user's own. The value comes from pairing them
// with usage this app already measures.
// ---------------------------------------------------------------------------

function subscriptionList() {
  return subscriptionApi.normalizeSubscriptions(state.settings?.subscriptions, { currencyApi });
}

// Keyed off the same list the label comes from, because a `.row-icon-<id>` with
// no mask rule behind it paints a solid square rather than nothing — so a record
// still bound to a provider that has since left the list gets no icon at all.
function subscriptionProviderIconClass(providerId) {
  const known = LIMIT_PROVIDERS.some((provider) => provider.id === providerId);
  return known ? `row-icon row-icon-${providerId}` : '';
}

// Every account the limits page renders, which is the cross-device aggregate —
// a shared list names accounts that may be signed in on another machine.
// Preferring this device's own list hid those rows, and worse, left a single
// local account as the only candidate: matchProviderAccount()'s sole-account
// fallback would then bind a remote subscription to whatever is signed in here.
// Local entries come first so this device wins a tie on identical accounts.
// The two copies are compared with the matcher's own identity rule
// (accountIdentity.sameAccount), not with a value built out of the record: the
// aggregate's copy of this device's account is a different object, and it is not
// the same record down to the fields a value would have read.
function limitProvidersForSubscriptions() {
  // This device's own records first, so they win a tie with the aggregate's copy
  // of one account. Which records are distinct accounts is decided over the whole
  // list, not pair by pair: a keyless copy carries an address instead of a key,
  // and an address is not enough to answer that question about one pair at a time.
  return accountIdentityApi.dedupeAccounts([
    ...(localDeviceLimitsProviders() || []),
    ...(state.stats?.limits?.providers || [])
  ]);
}

// Every account a record can be bound to; the rules live with the editor
// (subscriptionEditor.accountChoices) so the Dashboard's drawer offers the
// same accounts.
function subscriptionAccountChoices() {
  return subscriptionEditorApi.accountChoices({
    observed: limitProvidersForSubscriptions(),
    configured: accountIdentityApi.configuredAccounts(state.settings, accountSlotLists),
    saved: state.settings?.subscriptions || [],
    maskEmail: state.settings?.maskLimitAccountEmails === true,
    isPlaceholder: (provider) => limitProviderPresentationApi.isWorkbuddyPlaceholder(provider)
  });
}

// The plan the account already reports ("Pro", "Plus") is nearly always what the
// user would type, so the picker seeds it. limitProviderPlan() doubles as the
// status-label producer, so a provider that is down would otherwise seed the
// field with "Offline" — only a live account may.
function subscriptionSuggestedPlanName(provider) {
  if (!provider) return '';
  if (provider.status && provider.status !== 'ok' && !provider.stale) return '';
  return limitProviderPlan(provider);
}

function subscriptionRowAccountLabel(subscription, account) {
  if (subscription?.bindingMode === 'none' || subscription?.provider === 'custom') return '';
  const identity = account || {
    provider: subscription.provider,
    accountName: subscription.binding?.profileName,
    accountEmail: subscription.binding?.accountEmail
  };
  return accountIdentityApi.accountTitleLabel(identity, [identity], {
    maskEmail: state.settings?.maskLimitAccountEmails === true
  });
}

function subscriptionRowMeta(subscription, account) {
  const today = subscriptionApi.todayString();
  // The plan name only earns a slot here when the title did not already fall back
  // to it. An account with no label of its own would otherwise spend both lines
  // saying "Go" twice, and the second line is the one that runs out of room.
  const plan = subscriptionApi.currentPeriod(subscription, today) || subscription;
  const parts = subscriptionRowAccountLabel(subscription, account) && plan.planName
    ? [plan.planName]
    : [];
  if (subscriptionApi.isTopUp(subscription)) {
    const monthMinor = subscriptionApi.topUpMonthMinor(subscription, today);
    parts.push(t('settings.subscriptions.topUpMonthMeta', {
      total: subscriptionText.topUpMinorText(currencyApi, subscription, monthMinor)
    }));
    const last = subscriptionApi.lastTopUp(subscription);
    if (last) {
      parts.push(t('settings.subscriptions.topUpLastMeta', { date: subscriptionText.shortDateText(currentLocale(), last.date) }));
    }
    return parts.join(' · ');
  }
  // The amount stands at the row's right edge, so the line says how often.
  parts.push(subscriptionText.frequencyText(t, plan));
  // A plan not yet started reads its start; one handing over to the next renews
  // into it; only a real stop ends.
  const status = subscriptionApi.subscriptionStatus(subscription, today);
  const shownDate = status === 'scheduled'
    ? subscriptionApi.scheduledStartDate(subscription, today)
    : subscriptionApi.coverageEndDate(subscription, today);
  if (shownDate) {
    const date = subscriptionText.shortDateText(currentLocale(), shownDate);
    const key = status === 'scheduled' ? 'subscriptions.record.startsOn'
      : status === 'ended' ? 'subscriptions.record.endedOn'
        : status === 'cancelling' ? 'settings.subscriptions.endsOn' : 'settings.subscriptions.renewsOn';
    parts.push(t(key, { date }));
  }
  return parts.join(' · ');
}

function syncSubscriptionAddControl() {
  const toggle = els.subscriptionAddToggle;
  const form = els.subscriptionAddForm;
  const details = els.subscriptionAddDetails;
  if (!toggle || !form) return;

  // While editing, this button is a mode switch, not the disclosure control for
  // the editor that is currently parked beneath another row. Keeping the add
  // action's disclosure state separate prevents a plus from turning into an x
  // and avoids two controls claiming the same expanded region.
  if (state.subscriptionEditingId) {
    toggle.removeAttribute('aria-expanded');
    toggle.removeAttribute('aria-controls');
    form.classList.remove('expanded');
    return;
  }

  const open = Boolean(details && !details.classList.contains('hidden'));
  toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  toggle.setAttribute('aria-controls', 'subscriptionAddDetails');
  form.classList.toggle('expanded', open);
}

// Rebuild only the list-owned rows. The editor is a live child of this list
// while editing, and removing it from the DOM would drop focus from whichever
// field the user is typing in before positionSubscriptionEditor() can put it
// back.
function clearSubscriptionListChildren(listEl, preservedNode) {
  for (const child of [...listEl.children]) {
    if (child !== preservedNode) child.remove();
  }
}

// The editor is a sheet over the window rather than a row that pushes the list
// apart: it lives in #subscriptionSheet, a child of <body>. Inside the settings
// panel its transform would trap a fixed-position child, and inside .shell the
// clip-path would leave the shared glass blur nothing to sample.
function positionSubscriptionEditor() {
  const listEl = els.subscriptionList;
  const details = els.subscriptionAddDetails;
  if (!listEl || !details) return;

  const editingId = String(state.subscriptionEditingId || '');
  const host = els.subscriptionSheet;
  if (host && details.parentElement !== host) host.append(details);

  for (const row of listEl.querySelectorAll('[data-subscription-id]')) {
    row.classList.toggle('is-editing', row.dataset.subscriptionId === editingId);
  }
  syncSubscriptionAddControl();
  syncSubscriptionEditControls();
}

// The whole row is the edit control, so its state lives in ARIA rather than in
// a glyph that flips between a pencil and a cross.
function syncSubscriptionEditControls() {
  const listEl = els.subscriptionList;
  const details = els.subscriptionAddDetails;
  if (!listEl) return;
  const editingId = String(state.subscriptionEditingId || '');
  const editorOpen = Boolean(details && !details.classList.contains('hidden'));
  for (const row of listEl.querySelectorAll('[data-subscription-id]')) {
    const edit = row.querySelector('.subscription-row-edit');
    if (!edit) continue;
    const editOpen = editorOpen && row.dataset.subscriptionId === editingId;
    edit.setAttribute('aria-expanded', editOpen ? 'true' : 'false');
  }
}

// A service's tile wherever subscriptions are drawn: its glyph when tool icons
// are on, else its initial, on a quiet tint of its brand colour.
function subscriptionTile(subscription, size = 'md') {
  const custom = subscriptionApi.isCustomProvider(subscription.provider);
  const iconClass = !custom && toolIconsEnabled(state.settings?.showToolIcons)
    ? subscriptionProviderIconClass(subscription.provider)
    : '';
  return subscriptionUi.brandTile({
    iconClass,
    color: subscriptionText.serviceColor(subscription, clientColors),
    label: subscriptionText.serviceLabel(subscription, t),
    size
  });
}

// The settings list is the managing view of the same records the widget reads:
// one card, a header per service (with its own add), then a row per record.
// Rows stay direct children of the list so the editor can open beneath one.
function subscriptionSettingsGroupLabel(group, records = group.records) {
  const lead = group.records[0].subscription;
  const label = document.createElement('div');
  label.className = 'settings-list-group-label subscription-group-label';
  const iconClass = toolIconsEnabled(state.settings?.showToolIcons) && !subscriptionApi.isCustomProvider(lead.provider)
    ? subscriptionProviderIconClass(lead.provider)
    : '';
  const tile = subscriptionUi.brandTile({
    iconClass,
    color: subscriptionText.serviceColor(lead, clientColors),
    label: subscriptionText.serviceLabel(lead, t),
    size: 'sm'
  });
  tile.classList.add('subscription-group-icon');
  const name = document.createElement('span');
  name.className = 'subscription-group-name';
  name.textContent = subscriptionText.serviceLabel(lead, t);
  const total = document.createElement('span');
  total.className = 'subscription-group-total';
  // Counts the rows shown under it: hidden ended records are left out.
  const facts = [String(records.length)];
  // Settings shows cents, as its rows do; the subscription pages round.
  if (group.monthlyUsd > 0) facts.push(`${subscriptionText.usdText(currencyApi, currentCurrency(), group.monthlyUsd)} / ${t('settings.subscriptions.unitMonth')}`);
  total.textContent = facts.join(' · ');
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'subscription-group-add';
  add.textContent = '+';
  add.setAttribute('aria-label', t('subscriptions.settings.addFor', { service: name.textContent }));
  add.addEventListener('click', () => beginSubscriptionAddFor(lead.provider, lead));
  label.append(tile, name, total, add);
  return label;
}

function subscriptionRowTags(subscription, status) {
  const tags = [];
  if (status === 'topup') tags.push(subscriptionUi.planTag(t('settings.subscriptions.kindTopUp'), 'topup'));
  if (status === 'ended' || status === 'scheduled') tags.push(subscriptionUi.planTag(t(`subscriptions.status.${status}`), 'ended'));
  if (!subscriptionApi.isBoundSubscription(subscription) && !subscriptionApi.isCustomProvider(subscription.provider)) {
    tags.push(subscriptionUi.planTag(t('subscriptions.settings.bind'), 'warn'));
  }
  return tags;
}

function subscriptionSettingsShowsRecord(subscription, status) {
  if (status !== 'ended') return true;
  return state.subscriptionSettingsShowEnded === true || state.subscriptionEditingId === subscription.id;
}

function renderSubscriptionEndedToggle(endedCount) {
  const toggle = els.subscriptionEndedToggle;
  if (!toggle) return;
  toggle.classList.toggle('hidden', endedCount === 0);
  toggle.textContent = t('subscriptions.settings.endedCount', { count: endedCount });
  toggle.setAttribute('aria-pressed', state.subscriptionSettingsShowEnded === true ? 'true' : 'false');
}

function renderSubscriptionRows() {
  const listEl = els.subscriptionList;
  if (!listEl) return;
  const editor = els.subscriptionAddDetails?.parentElement === listEl
    ? els.subscriptionAddDetails
    : null;
  clearSubscriptionListChildren(listEl, editor);
  const list = subscriptionList();
  const today = subscriptionApi.todayString();
  const groups = subscriptionApi.groupSubscriptionsByService(list, currencyApi, today);
  renderSubscriptionEndedToggle(list.filter((entry) => subscriptionApi.subscriptionStatus(entry, today) === 'ended').length);
  if (list.length === 0) {
    positionSubscriptionEditor();
    return;
  }

  const providers = subscriptionAccountChoices().map((choice) => choice.provider);
  for (const group of groups) {
    const records = group.records.filter(({ subscription, status }) => subscriptionSettingsShowsRecord(subscription, status));
    if (records.length === 0) continue;
    listEl.append(subscriptionSettingsGroupLabel(group, records));
    for (const { subscription, status } of records) {
      const account = subscriptionApi.isBoundSubscription(subscription)
        ? subscriptionApi.matchProviderAccount(subscription, providers)
        : null;
      const row = document.createElement('div');
      row.className = `subscription-row is-${status}${state.subscriptionEditingId === subscription.id ? ' is-editing' : ''}`;
      row.dataset.subscriptionId = subscription.id;

      // The group heading already names the service, so the row leads with what
      // tells its siblings apart: the paying account, else the plan.
      const main = document.createElement('div');
      main.className = 'subscription-row-main';
      const text = document.createElement('div');
      text.className = 'subscription-row-text';
      const title = document.createElement('span');
      title.className = 'subscription-row-title';
      const titleText = document.createElement('span');
      titleText.textContent = subscriptionRecordTitle(subscription, account, today);
      if (!subscriptionApi.isBoundSubscription(subscription) && !subscriptionApi.isCustomProvider(subscription.provider)) titleText.className = 'is-unbound';
      title.append(titleText, ...subscriptionRowTags(subscription, status));
      const meta = document.createElement('span');
      meta.className = 'subscription-row-meta';
      const metaParts = [subscriptionRowMeta(subscription, account)];
      const periodCount = subscriptionApi.subscriptionPeriods(subscription).length;
      if (periodCount > 1) metaParts.push(t('subscriptions.settings.periods', { count: periodCount }));
      meta.textContent = metaParts.filter(Boolean).join(' · ');
      text.append(title, meta);
      if (subscription.note) {
        const note = document.createElement('span');
        note.className = 'subscription-row-meta subscription-row-note';
        note.textContent = subscription.note;
        text.append(note);
      }

      // Only a real ambiguity is surfaced. A provider that is simply not signed in
      // right now keeps its subscription quietly; the data is never dropped.
      if (subscriptionApi.isBoundSubscription(subscription) && subscriptionApi.needsRebinding(subscription, providers)) {
        const warn = document.createElement('span');
        warn.className = 'subscription-row-warn';
        warn.textContent = t('settings.subscriptions.needsRebind');
        text.append(warn);
      }
      main.append(text);

      const side = document.createElement('div');
      side.className = 'subscription-row-side';
      const amount = document.createElement('span');
      amount.className = 'subscription-row-amount';
      const plan = subscriptionCurrentPlan(subscription, today);
      amount.textContent = status === 'topup'
        ? subscriptionText.priceMinorText(currencyApi, subscription.currency, subscriptionApi.topUpTotalMinor(subscription))
        : subscriptionText.priceMinorText(currencyApi, plan.currency, plan.amountMinor);
      if (status !== 'topup' && !(plan.interval === 'month' && Number(plan.intervalCount) === 1)) {
        const per = document.createElement('span');
        per.className = 'subs-per';
        per.textContent = ` / ${subscriptionText.cadenceText(t, plan)}`;
        amount.append(per);
      }
      side.append(amount);

      // The row opens the editor sheet; its accessible state follows the sheet
      // (syncSubscriptionEditControls).
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'subscription-row-edit';
      const editing = state.subscriptionEditingId === subscription.id;
      const editOpen = editing && Boolean(els.subscriptionAddDetails && !els.subscriptionAddDetails.classList.contains('hidden'));
      edit.setAttribute('aria-label', t('subscriptions.settings.editRecord', { record: [subscriptionText.serviceLabel(subscription, t), titleText.textContent].join(' · ') }));
      edit.setAttribute('aria-expanded', editOpen ? 'true' : 'false');
      edit.setAttribute('aria-controls', 'subscriptionAddDetails');
      edit.addEventListener('click', () => {
        if (state.subscriptionEditingId === subscription.id && els.subscriptionAddDetails && !els.subscriptionAddDetails.classList.contains('hidden')) {
          closeSubscriptionEditor();
          return;
        }
        beginSubscriptionEdit(subscription.id);
      });
      row.append(edit, main, side);
      listEl.append(row);
    }
  }
  positionSubscriptionEditor();
}

function renderSubscriptionTotal() {
  const totalEl = els.subscriptionTotalRow;
  if (!totalEl) return;
  const list = subscriptionList();
  totalEl.classList.toggle('hidden', list.length === 0);
  if (list.length === 0) return;
  totalEl.textContent = t('settings.subscriptions.total', {
    // The rows show cents, so the total under them does too.
    total: subscriptionText.usdText(currencyApi, currentCurrency(), subscriptionApi.monthlyTotalUsd(list, currencyApi))
  });
}

function renderSubscriptionSettings() {
  if (!isSettingsSurfaceVisible()) return;
  renderSubscriptionNote();
  renderSubscriptionOrphanNotice();
  renderSubscriptionSyncError();
  renderSubscriptionRows();
  renderSubscriptionTotal();

  if (state.breakdown === 'subscriptions') renderSubscriptionsPanel();
  else if (state.breakdown === 'home') renderHome();
}

// After the list is written or refused: Settings when it is open, else the
// page the sheet was opened over, through the main render and its own gates.
function renderSubscriptionWrite() {
  if (isSettingsPanelOpen()) renderSubscriptionSettings();
  else render();
}

// The list may live on a hub shared with other devices, so writing it is a
// network round trip that can be refused. Whatever happens, what is on screen
// afterwards is what is actually stored: on failure the optimistic list is
// thrown away and main.js's copy is re-read and re-rendered.
// The version of the shared list on screen and the hub that issued it, which are
// only worth anything together: a hub nobody has written to reports no version,
// and so does the next one, so a version alone cannot say which list it describes.
function subscriptionSettingsVersion() {
  return {
    hub: state.settings?.subscriptionsHub || '',
    updatedAt: state.settings?.subscriptionsUpdatedAt || ''
  };
}

// Every settings snapshot that arrives because THIS device acted — a save, an
// adopt, a discard, or the re-read after one of them was refused. An open form
// re-anchors on the version in it: the user made the change, or has just been
// shown it, so it is not one they need to be stopped over. Which is also the
// rule stated in one place rather than at each write, because the paths that
// move the shared list on have outnumbered the ones that remember to say so.
// A version arriving from another device does not come through here, and that is
// the only reason the form holds one at all.
function applySubscriptionSettings(settings) {
  state.settings = settings;
  if (state.subscriptionFormBase === null) return;
  const current = subscriptionSettingsVersion();
  // Unless the hub itself changed under it. Then the form is holding an edit made
  // for a hub the user has left, and re-anchoring would let that edit be saved
  // into the one they moved to — there is nothing here it could belong to, so it
  // stops being a form rather than becoming a form for the wrong list.
  if (state.subscriptionFormBase.hub !== current.hub) {
    if (typeof closeSubscriptionEditor === 'function') {
      closeSubscriptionEditor();
    } else {
      setSubscriptionFormOpen(false);
      unmountSubscriptionEditor();
    }
    return;
  }
  state.subscriptionFormBase = current;
}

// base is what the list being saved was built from — the open form's snapshot, or
// what is on screen for a row action. Passed in rather than read here, because
// those two stop being the same the moment a push lands.
async function saveSubscriptions(list, base, { render = true } = {}) {
  try {
    applySubscriptionSettings(await window.tokenMonitor.saveSubscriptions(list, base));
    state.subscriptionSyncError = '';
    if (render) renderSubscriptionWrite();
    return true;
  } catch (error) {
    // Four different problems with four different answers: look at what changed,
    // fix the secret, retry later, or free some disk. One message for all of
    // them would send the user looking in the wrong place.
    state.subscriptionSyncError = subscriptionWriteErrorKey(error);
    // Refused, so the list on screen is now the current one and the form still
    // holds what was typed. Re-anchoring lets the user look at what changed and
    // save again; keeping the version they opened on would refuse the second
    // attempt too, and every one after it.
    try { applySubscriptionSettings(await window.tokenMonitor.getSettings()); } catch (_) {}
    renderSubscriptionWrite();
    return false;
  }
}

function subscriptionWriteErrorKey(error) {
  return subscriptionText.writeErrorKey(error?.message || '');
}

// This device joined a hub that already had a list, so its own records are not
// in it. Neither dropping them nor merging them is safe to decide here: the same
// plan recorded on two machines has two ids and would become two charges.
function renderSubscriptionOrphanNotice() {
  const notice = els.subscriptionOrphanNotice;
  if (!notice) return;
  const orphans = state.settings?.subscriptionsOrphaned || [];
  notice.classList.toggle('hidden', orphans.length === 0);
  if (orphans.length === 0) return;
  if (els.subscriptionOrphanText) {
    els.subscriptionOrphanText.textContent = t('settings.subscriptions.orphanNotice', { count: orphans.length });
  }
}

function renderSubscriptionSyncError() {
  const el = els.subscriptionSyncError;
  if (!el) return;
  const key = state.subscriptionSyncError;
  el.textContent = key ? t(key) : '';
  el.classList.toggle('hidden', !key);
}

// The note promises the data never leaves this device, which stops being true
// the moment a hub is configured. Retargeting data-i18n as well as the text
// keeps a later language switch on whichever key currently applies.
function renderSubscriptionNote() {
  const el = els.subscriptionNote;
  if (!el) return;
  const key = state.settings?.hubMode === 'icloud'
    ? 'settings.subscriptions.noteIcloud'
    : state.settings?.subscriptionsShared
      ? 'settings.subscriptions.noteShared'
      : 'settings.subscriptions.note';
  el.dataset.i18n = key;
  el.textContent = t(key);
}

/** @type {Set<Element & { inert: boolean }>} */
const subscriptionSheetInert = new Set();
// The sheet's modal half: the scrim, and the settings behind it taken out of
// the tab order and the accessibility tree while it is up. Focus moves into the
// sheet unless a caller already put it on a field there.
function setSubscriptionSheetOpen(open) {
  const host = els.subscriptionSheet;
  const details = els.subscriptionAddDetails;
  if (!host || !details) return;
  host.classList.toggle('is-open', open);
  details.inert = !open;
  // Whatever the sheet covers — the whole window under it, title bar and
  // footer included — is out of reach while it is up, so Tab cannot walk out of
  // a dialog that says it is modal. Only what this made inert is given back.
  if (open) {
    for (const node of els.shell?.children || []) {
      if (node.inert) continue;
      node.inert = true;
      subscriptionSheetInert.add(node);
    }
  } else {
    for (const node of subscriptionSheetInert) node.inert = false;
    subscriptionSheetInert.clear();
  }
  details.style.transform = '';
  // A top-layer popover like the app's other menus, so the shared content blur
  // and glass apply. Its exit transition keeps it there while it slides away.
  // While the widget is collapsed into the Floating Bubble, keep the top-layer
  // popover hidden until expansion so it never covers the bubble.
  const shown = details.matches(':popover-open');
  const showNow = open && !state.floatingBubble.collapsed;
  if (showNow && !shown) details.showPopover();
  else if (!showNow && shown) details.hidePopover();
  if (!open) return;
  if (!details.contains(document.activeElement)) details.focus({ preventScroll: true });
  // Keep the row being edited in sight above the sheet, so it is clear which
  // record is open.
  const panel = isSettingsPanelOpen() ? els.settingsPanel : els.subscriptionsPanel;
  const row = subscriptionEditedRow(String(state.subscriptionEditingId || ''));
  if (!panel || !row) return;
  const sheetTop = host.getBoundingClientRect().bottom - details.offsetHeight;
  const overlap = row.getBoundingClientRect().bottom - (sheetTop - 12);
  if (overlap > 0) panel.scrollTo({ top: panel.scrollTop + overlap, behavior: 'smooth' });
}

// The row of the record open in the sheet, on whichever surface opened it.
function subscriptionEditedRow(id) {
  if (!id) return null;
  if (isSettingsPanelOpen()) return els.subscriptionList?.querySelector(`[data-subscription-id="${CSS.escape(id)}"]`) || null;
  return els.subscriptionsPanel?.querySelector(`.subs-acc[data-key="${CSS.escape(id)}"]`) || null;
}

function setSubscriptionFormOpen(open, formBase = null) {
  els.subscriptionAddDetails?.classList.toggle('hidden', !open);
  setSubscriptionSheetOpen(open);
  syncSubscriptionAddControl();
  if (typeof syncSubscriptionEditControls === 'function') syncSubscriptionEditControls();
  // What the form was filled from, held for as long as it stays open. A push
  // landing mid-edit replaces state.settings, and reading the version at save
  // time would claim to have seen a change the form was never shown — the save is
  // then accepted, taking another device's edit to the same record with it. Null
  // while closed, so the paths that save without a form say so.
  state.subscriptionFormBase = open
    ? (formBase || subscriptionSettingsVersion())
    : null;
}

const SUBSCRIPTION_EDITOR_TRANSITION_MS = 250;
let subscriptionEditorCloseCleanup = null;
let subscriptionEditorCloseOnCanceled = null;

function cancelSubscriptionEditorClose() {
  const onCanceled = subscriptionEditorCloseOnCanceled;
  subscriptionEditorCloseOnCanceled = null;
  subscriptionEditorCloseCleanup?.();
  subscriptionEditorCloseCleanup = null;
  // A successful write defers the full render until the collapse has settled so
  // the transition can paint. If a new mode cancels that collapse, settle the
  // deferred render here instead of silently dropping it with the old timer.
  onCanceled?.();
}

// The class change has to happen in a later frame than the initial collapsed
// layout. Otherwise Chromium batches both states into one paint and there is no
// transition for the grid track to animate between.
function openSubscriptionEditor() {
  const details = els.subscriptionAddDetails;
  if (!details) return;
  // Capture the concurrency context before the visual transition yields to the
  // browser. A settings push can arrive before the next frame, but it must not
  // make fields loaded from the previous list look like a newer edit.
  const formBase = subscriptionSettingsVersion();
  cancelSubscriptionEditorClose();
  const transitionId = (state.subscriptionEditorTransitionId || 0) + 1;
  state.subscriptionEditorTransitionId = transitionId;
  details.classList.add('hidden');
  details.getBoundingClientRect();
  const schedule = typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame
    : (callback) => setTimeout(callback, 0);
  schedule(() => {
    if (transitionId !== state.subscriptionEditorTransitionId) return;
    setSubscriptionFormOpen(true, formBase);
  });
}

// Keep the editor in place until its collapse has finished. Moving it back to
// the add form in the same task as hiding it cancels the transition entirely.
function closeSubscriptionEditor({ onClosed, onCanceled } = {}) {
  cancelSubscriptionEditorClose();
  const details = els.subscriptionAddDetails;
  const editingId = String(state.subscriptionEditingId || '');
  const activeElement = typeof document !== 'undefined' ? document.activeElement : null;
  const editingRow = editingId && els.subscriptionList
    ? [...els.subscriptionList.querySelectorAll('[data-subscription-id]')]
      .find((row) => row.dataset?.subscriptionId === editingId)
    : null;
  const editingButton = editingRow?.querySelector('.subscription-row-edit');
  // Opened from the subscriptions page, focus goes back to the page: the
  // record's row, or the add button when the row is gone or folded away (a
  // deleted record, or one now ended inside a closed fold). Both are redrawn
  // after a save, so they are looked up again when focus returns.
  const fromPage = !isSettingsPanelOpen();
  const pageTarget = () => {
    const row = editingId ? subscriptionEditedRow(editingId) : null;
    if (row && row.getClientRects?.().length !== 0) return row;
    return els.subscriptionsPanel?.querySelector('.subs-head-add, .home-empty-action');
  };
  const returnFocusTarget = fromPage ? pageTarget() : editingId ? editingButton : els.subscriptionAddToggle;
  // Keep the focus contract of a disclosure: when the editor closes, keyboard
  // users return to the control that opened it. Do not steal focus from a user
  // who moved elsewhere while the close animation ran.
  const shouldRestoreFocus = Boolean(
    activeElement && (
      activeElement === returnFocusTarget
      || activeElement === details
      || details?.contains?.(activeElement)
    )
  );
  const restoreFocus = () => {
    if (!shouldRestoreFocus) return;
    const current = typeof document !== 'undefined' ? document.activeElement : null;
    const body = typeof document !== 'undefined' ? document.body : null;
    const stillInClosingContext = current === activeElement
      || current === body
      || current === returnFocusTarget
      || current === details
      || details?.contains?.(current);
    if (!stillInClosingContext) return;
    if (fromPage) {
      pageTarget()?.focus({ preventScroll: true });
      return;
    }
    if (editingId) {
      const row = [...(els.subscriptionList?.querySelectorAll?.('[data-subscription-id]') || [])]
        .find((candidate) => candidate.dataset?.subscriptionId === editingId);
      // A deleted record has no row to return to; Add stands in its place.
      (row?.querySelector('.subscription-row-edit') || els.subscriptionAddToggle)?.focus();
      return;
    }
    returnFocusTarget?.focus();
  };
  const transitionId = (state.subscriptionEditorTransitionId || 0) + 1;
  state.subscriptionEditorTransitionId = transitionId;

  if (!details || details.classList.contains('hidden')) {
    setSubscriptionFormOpen(false);
    unmountSubscriptionEditor();
    if (typeof renderSubscriptionRows === 'function') renderSubscriptionRows();
    onClosed?.();
    restoreFocus();
    return;
  }

  setSubscriptionFormOpen(false);
  subscriptionEditorCloseOnCanceled = onCanceled;
  let finished = false;
  let timer = null;
  const onTransitionEnd = (event) => {
    if (event.target === details && (event.propertyName === 'transform' || event.propertyName === 'grid-template-rows')) finish();
  };
  const cleanup = () => {
    details.removeEventListener('transitionend', onTransitionEnd);
    if (timer !== null) clearTimeout(timer);
    if (subscriptionEditorCloseCleanup === cleanup) {
      subscriptionEditorCloseCleanup = null;
      subscriptionEditorCloseOnCanceled = null;
    }
  };
  const finish = () => {
    if (finished) return;
    finished = true;
    cleanup();
    if (transitionId !== state.subscriptionEditorTransitionId) return;
    unmountSubscriptionEditor();
    if (typeof renderSubscriptionRows === 'function') renderSubscriptionRows();
    onClosed?.();
    restoreFocus();
  };
  details.addEventListener('transitionend', onTransitionEnd);
  subscriptionEditorCloseCleanup = cleanup;
  timer = setTimeout(finish, SUBSCRIPTION_EDITOR_TRANSITION_MS + 50);
}

// The editor itself is shared with the Dashboard's drawer
// (subscriptionEditor.js); Settings only frames it in the sheet. `start` is
// what it opens on: `{}` the service picker, `{ provider, kind, account }` a new
// record already on a service, `{ id }` a saved record.
function mountSubscriptionEditor(start = {}) {
  const host = els.subscriptionEditorHost;
  if (!host) return null;
  state.subscriptionEditingId = start.id || '';
  state.subscriptionSaved = false;
  /** @type {any} */
  let mounted = null;
  mounted = state.subscriptionEditor = subscriptionEditorApi.mount(host, {
    t,
    currencyApi,
    locale: currentLocale(),
    start,
    providers: LIMIT_PROVIDERS.map((provider) => provider.id),
    getList: subscriptionList,
    getChoices: subscriptionAccountChoices,
    defaultCurrency: state.settings?.currency,
    tile: subscriptionTile,
    serviceColor: (record) => subscriptionText.serviceColor(record, clientColors),
    suggestedPlan: subscriptionSuggestedPlanName,
    // An edit names the version the form was filled from, not the one on screen
    // now: a push landing mid-edit must not make it look like it saw that
    // change. A delete reads the list now and names the version on screen now.
    save: async (list, { live = false } = {}) => {
      const saved = await saveSubscriptions(list, live ? subscriptionSettingsVersion() : state.subscriptionFormBase, { render: false });
      // Closing the sheet shows what was saved. If it was dismissed or replaced
      // (e.g. by Cancel) while the write was in flight, nothing will close this
      // form anymore, so refresh immediately instead.
      if (saved && state.subscriptionEditor === mounted && mounted?.root?.isConnected !== false) state.subscriptionSaved = true;
      else if (saved) preserveSettingsPanelScroll(renderSubscriptionWrite);
      // The reason goes into the sheet: the Settings banner is behind it, and
      // on the Subscriptions page it is not on screen at all.
      return saved || t(state.subscriptionSyncError || 'settings.subscriptions.errorHubWrite');
    },
    rebase: () => {
      const now = subscriptionSettingsVersion();
      if (now.hub === state.subscriptionFormBase?.hub) state.subscriptionFormBase = now;
    },
    close: () => {
      if (!state.subscriptionSaved) {
        closeSubscriptionEditor();
        return;
      }
      const settle = () => preserveSettingsPanelScroll(renderSubscriptionWrite);
      closeSubscriptionEditor({ onClosed: settle, onCanceled: settle });
    },
    openRecord: (id) => beginSubscriptionEdit(id),
    startAdd: (preset) => beginSubscriptionAddFor(preset.provider, null, preset),
    prefersReducedMotion
  });
  return state.subscriptionEditor;
}

function unmountSubscriptionEditor() {
  state.subscriptionEditingId = '';
  state.subscriptionEditor = null;
  els.subscriptionEditorHost?.replaceChildren();
}

function subscriptionEditorOpen() {
  return Boolean(els.subscriptionAddDetails && !els.subscriptionAddDetails.classList.contains('hidden'));
}

// Opens the sheet on `start`, or, when it is already up, moves the editor in
// it to `start` the way a step inside it moves.
function showSubscriptionEditor(start) {
  if (subscriptionEditorOpen()) {
    cancelSubscriptionEditorClose();
    // A replacement form reads the current list, so capture the current write
    // base on the same hub (if the hub changed underneath, keep the old base so
    // the stale sheet cannot write into the new hub).
    const now = subscriptionSettingsVersion();
    if (!state.subscriptionFormBase || now.hub === state.subscriptionFormBase.hub) state.subscriptionFormBase = now;
    const editor = mountSubscriptionEditor(start);
    positionSubscriptionEditor();
    if (editor && !prefersReducedMotion()) {
      for (const child of editor.root.children) {
        if (child.classList.contains('subs-editor-footer') || !child.getClientRects().length) continue;
        child.animate([{ opacity: 0, transform: 'translateX(14px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      }
    }
    return;
  }
  mountSubscriptionEditor(start);
  positionSubscriptionEditor();
  openSubscriptionEditor();
}

function beginSubscriptionAdd() {
  showSubscriptionEditor({});
}

// A service's own "+" (with a custom service's colour), or a record's "Add
// top-up" / "Add plan" for the account it is bound to (`preset`).
function beginSubscriptionAddFor(providerId, lead = null, preset = null) {
  showSubscriptionEditor({
    provider: providerId,
    customColor: subscriptionApi.isCustomProvider(providerId) ? lead?.customColor || '' : '',
    // Adding to a custom service keeps its name, or the record would start a new group.
    customName: subscriptionApi.isCustomProvider(providerId) ? lead?.customName || '' : '',
    kind: preset?.kind || '',
    account: preset?.account || ''
  });
}

function beginSubscriptionEdit(id) {
  if (!subscriptionList().some((entry) => entry.id === id)) return;
  showSubscriptionEditor({ id });
}

function desktopLimitProviders() {
  return [...LIMIT_PROVIDERS, ...(state.pluginCatalog?.limits?.modules || [])];
}
const accountSlotLists = {};
let accountSlotListPending = false;
function refreshAccountOrder() {
  if (accountSlotListPending) return;
  accountSlotListPending = true;
  const previousSlotLists = JSON.stringify(accountSlotLists);
  return Promise.all((state.settings?.limitAccountForms || []).filter(form => form.accountSlots && !form.accountSlotOwner).map(async ({ id }) => {
    const result = await window.tokenMonitor.limits.accountSlots.list(id);
    if (result.ok) accountSlotLists[id] = result.accounts;
  })).then(() => {
    if (previousSlotLists === JSON.stringify(accountSlotLists)) return;
    render();
  }).catch(() => {}).finally(() => { accountSlotListPending = false; });
}
function desktopLimitRecords() {
  const modules = new Map((state.pluginCatalog?.limits?.modules || []).map(module => [module.id, module]));
  return window.TokenMonitorAccountSlotsPanel.applyAccountOrder([...(state.stats?.limits?.providers || []), ...(state.pluginCatalog?.limits?.providers || []).filter(row => modules.has(row.provider)).map(row => ({ ...row, pluginQuota: modules.get(row.provider) }))], accountSlotLists, state.settings?.deviceId, state.settings?.limitAccountPresentation);
}
function desktopSurfaceStats() {
  return state.stats ? { ...state.stats, limits: { ...state.stats.limits, providers: desktopLimitRecords() }, pluginLimitModules: state.pluginCatalog?.limits?.modules || [] } : state.stats;
}
function configuredLimitProviderOrder() {
  const enabled = enabledLimitProviderSet();
  return limitProviderOrderApi
    .normalizeLimitProviderOrder(state.settings?.limitProviderOrder, desktopLimitProviders())
    .filter((id) => enabled.has(id));
}

function configuredLimitProviderSelection() {
  const raw = state.pendingLimitProviderSelection?.limitProviders ?? state.settings?.limitProviders;
  const source = raw === undefined || raw === null ? DEFAULT_LIMIT_PROVIDER_ORDER : raw;
  return limitProviderOrderApi.normalizeLimitProviderSelection(source, desktopLimitProviders());
}

function enabledLimitProviderSet() {
  const limitsEnabled = state.pendingLimitProviderSelection?.limitsEnabled ?? state.settings?.limitsEnabled;
  if (limitsEnabled === false) return new Set();
  return new Set(configuredLimitProviderSelection());
}

function missingLimitProviderStatus() {
  return state.mode === 'sync' || String(state.settings?.hubUrl || '').trim() ? 'noSyncedData' : 'notConfigured';
}

const {
  creditsAmount,
  creditsCurrency,
  creditsMeterPercent,
  formatCompactMoney,
  formatMoney,
  isCreditsWindow,
  spendWindow
} = window.TokenMonitorLimitBalanceDisplay;

const { limitWindowLabel, mimoAccountGroups, mimoProductLabel } = window.TokenMonitorLimitWindowLabels;
const { limitWindowText } = window.TokenMonitorLimitWindowText;

// The Limits rows are built by the shared view, which the edge dock also calls
// so its card is the same DOM rather than a second rendering of the same data.
// Everything the builder needs from this page is handed over here; it reads no
// globals of its own.
let limitsHistoryOpen = false;
let limitsHistoryActiveKey = '';
let pendingLimitsHistoryOpen = null;
let limitsHistoryRequestId = 0;
async function openLimitsHistory(key, rect, interactive) {
  if (!interactive) return window.tokenMonitor.limits.openHistory(key, rect, false);
  const requestId = ++limitsHistoryRequestId;
  pendingLimitsHistoryOpen = requestId;
  try {
    return await window.tokenMonitor.limits.openHistory(key, rect, true, requestId);
  } finally {
    if (pendingLimitsHistoryOpen === requestId) pendingLimitsHistoryOpen = null;
  }
}
function dismissLimitsHistory() {
  const requestId = limitsHistoryOpen ? null : pendingLimitsHistoryOpen;
  pendingLimitsHistoryOpen = null;
  window.tokenMonitor.limits.closeHistory(requestId);
}
document.addEventListener('pointerdown', event => {
  if ((limitsHistoryOpen || pendingLimitsHistoryOpen) && !event.target.closest('[data-limit-history]')) dismissLimitsHistory();
}, true);
window.tokenMonitor?.limits?.onHistoryState?.((open, key) => {
  limitsHistoryOpen = open === true;
  limitsHistoryActiveKey = limitsHistoryOpen ? key : '';
  for (const row of document.querySelectorAll('[data-limit-history]')) {
    row.classList.toggle('is-history-active', row.dataset.limitHistory === limitsHistoryActiveKey);
  }
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !(limitsHistoryOpen || pendingLimitsHistoryOpen)) return;
  event.preventDefault();
  dismissLimitsHistory();
}, true);

// Probes the limits runtime is running right now, whoever started them.
let limitProbes = [];
let settingsLocalLimits = null;

const limitWindowsView = window.TokenMonitorLimitWindowsView.createLimitWindowsView({
  document,
  history: window.tokenMonitor?.limits?.openHistory ? {
    key: window.TokenMonitorLimitsHistoryIdentity.historyRowKey,
    activeKey: () => limitsHistoryActiveKey,
    open: openLimitsHistory,
    enter: key => window.tokenMonitor.limits.enterHistory(key),
    leave: key => window.tokenMonitor.limits.leaveHistory(key)
  } : null,
  t,
  settings: () => state.settings,
  currentLocale,
  presentation: limitProviderPresentationApi,
  // The row's "· imac-m1" needs this device's id, whether sync is on and the
  // device list to name a reading's source against — the page's own context,
  // which the shared view cannot read for itself.
  provenanceContext: () => ({
    localDeviceId: state.settings?.deviceId || '',
    syncActive: syncProvenanceActive(),
    devices: state.stats?.devices || []
  }),
  motion: limitResetMotionApi,
  tooltip: {
    hasOpened: () => state.limitDetailTooltipHasOpened,
    markOpened() {
      state.limitDetailTooltipHasOpened = true;
    },
    release() {}
  },
  formatCompact,
  compactTokenThreshold: () => compactTokenApi.compactTokenUnitThreshold(
    effectiveCompactTokenUnits(), currentLocale()
  ),
  formatMoney,
  formatCompactMoney: (value, currency) => formatCompactMoney(
    value, currency, state.settings?.compactTokenUnits, currentLocale()
  ),
  formatPercent,
  formatDuration,
  formatLimitBoundary,
  limitFillPercent,
  limitModeSuffix,
  optionalFiniteNumber,
  colorWithAlpha,
  applyBarScale,
  creditsAmount,
  creditsCurrency,
  creditsMeterPercent,
  isCreditsWindow,
  spendWindow,
  limitWindowLabel,
  limitWindowText,
  mimoAccountGroups,
  mimoProductLabel,
  accountIdentity: accountIdentityApi,
  accountControl: codexAccountControl,
  codexAccounts: {
    matchesActive: (provider) => codexActiveAccountMatchesProvider(provider),
    switchTarget: (provider) => codexSwitchAccountForProvider(provider),
    canSwitchSystemAccount: () => Boolean(window.tokenMonitor?.codex?.switchSystemAccount)
  },
  hasMark: (id) => limitMarksWithIcon.has(id),
  pluginMark: id => {
    const module = state.pluginCatalog?.limits?.modules?.find(module => module.id === id);
    return module && (module.presentation?.icon || module.identityIcon) ? window.TokenMonitorPluginViews.navigationIcon(document, module, 12) : null;
  },
  formatAgo: (ms) => formatAgo(ms),
  openExternal: (url) => window.tokenMonitor.openExternal?.(url),
  // The subscription side of the plan cell. The records are the user's own, so
  // they are read at paint time rather than captured; the tooltip's own rows are
  // built by the view from these.
  subscriptionApi,
  subscriptionText,
  currencyApi,
  formatCost,
  subscriptions: () => state.settings?.subscriptions,
  // The quota group uses the complete observed pool, including non-reporting
  // identities. Saved-only bindings stay in the form choices; the stable-key
  // matcher refuses to heal their tooltips onto another observed account.
  subscriptionAccounts: () => limitProvidersForSubscriptions(),
  monthClientCosts: () => state.stats?.periods?.month?.clientCosts,
  resetForecast: () => ({ busy: state.codexResetForecastBusy, forecast: state.codexResetForecast }),
  accountRefresh: {
    available: (provider) => LIMIT_PROVIDER_IDS.includes(provider?.provider)
      && typeof window.tokenMonitor?.limits?.refresh === 'function',
    probes: () => limitProbes,
    refresh: refreshLimitAccount
  }
});

function setLimitProbes(probes, local = settingsLocalLimits) {
  limitProbes = Array.isArray(probes) ? probes : [];
  settingsLocalLimits = local;
  limitWindowsView.syncLimitRefreshButtons();
}
let limitProbesPushed = false;
window.tokenMonitor?.limits?.onProbes?.(({ probes, local }) => {
  limitProbesPushed = true;
  setLimitProbes(probes, local);
});
// The probes already running when this page loaded; a push that arrived first is newer.
void window.tokenMonitor?.limits?.probes?.().then(({ probes, local }) => {
  if (!limitProbesPushed) setLimitProbes(probes, local);
}, () => {});

const {
  codexResetForecastExpired,
  limitAccountTitle,
  limitProviderPlan,
  limitRowShape,
  renderLimitProviderGroup,
  renderLimitProviderPending,
  renderLimitProviderSolo
} = limitWindowsView;

// The Limits page's ghost rows redraw each provider's last layout. A display
// cache on this device only: losing it costs a ghost that guesses one window.
const LIMIT_ROW_SHAPES_KEY = 'tokenMonitor.limitRowShapes';
let limitRowShapes = null;

function storedLimitRowShapes() {
  if (!limitRowShapes) {
    try {
      const parsed = JSON.parse(localStorage.getItem(LIMIT_ROW_SHAPES_KEY) || '{}');
      limitRowShapes = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_) {
      limitRowShapes = {};
    }
  }
  return limitRowShapes;
}

// Only rows that drew windows are kept, so a failed reading does not shrink
// the ghost the provider gets on the next start.
function rememberLimitRowShapes(rows) {
  const shapes = storedLimitRowShapes();
  let changed = false;
  for (const row of rows) {
    if (row.classList.contains('limit-row-pending')) continue;
    const id = row.dataset.key;
    const shape = limitRowShape(row);
    if (!shape.some(Boolean) || JSON.stringify(shapes[id]) === JSON.stringify(shape)) continue;
    shapes[id] = shape;
    changed = true;
  }
  if (!changed) return;
  try {
    localStorage.setItem(LIMIT_ROW_SHAPES_KEY, JSON.stringify(shapes));
  } catch (_) {}
}

function optionalFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function formatHomeLimitWindowValue(window, showUsed) {
  if (window?.planStatus === 'expired') return t('limits.mimo.planExpired');
  if (String(window?.detail || '').toLowerCase() === 'unlimited') return t('settings.thirdparty.unlimited');
  if (isCreditsWindow(window)) {
    if (window.remaining == null) {
      return String(window.detail || '').toLowerCase() === 'unlimited'
        ? t('settings.thirdparty.unlimited')
        : (window.detail || '--');
    }
    return formatCompactMoney(window.remaining, window.currency, state.settings?.compactTokenUnits, currentLocale());
  }
  if (optionalFiniteNumber(window?.remainingPercent) == null && optionalFiniteNumber(window?.usedPercent) == null) return '—';
  const percent = limitFillPercent(window?.remainingPercent, window?.usedPercent, showUsed);
  // The module heading names the mode, so the reading stays a bare number.
  return formatPercent(percent);
}

function providersByLimitProviderId(providers) {
  const byId = new Map();
  for (const provider of providers || []) {
    const id = String(provider?.provider || '').trim().toLowerCase();
    if (!id) continue;
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(provider);
  }
  return byId;
}

function codexSwitchAccountForProvider(provider) {
  if (!provider || provider.provider !== 'codex') return null;
  if (!provider.accountKey && !provider.accountEmail) return null;
  return (state.settings?.codexManagedAccounts || []).find((account) => {
    if (account.enabled === false) return false;
    return accountIdentityApi.codexAccountMatchesProvider(account, provider);
  }) || null;
}

function codexActiveAccountMatchesProvider(provider) {
  return accountIdentityApi.codexAccountMatchesProvider(state.codexActiveAccount, provider);
}

function codexAccountsShareIdentity(left, right) {
  if (!left || !right) return false;
  const leftKey = String(left.accountKey || '').trim();
  const rightKey = String(right.accountKey || '').trim();
  if (leftKey && rightKey) return leftKey === rightKey;
  const leftEmail = String(left.email || left.accountEmail || '').trim().toLowerCase();
  const rightEmail = String(right.email || right.accountEmail || '').trim().toLowerCase();
  return Boolean(leftEmail && rightEmail && leftEmail === rightEmail);
}

// The account THIS device's Codex app/CLI is signed into is a purely local fact:
// the local device's own record for it carries a live (non-managed) sourceDetail.
// Read it from the local device's RAW limits, not the cross-device aggregate:
// aggregateLimits() keeps one record per account by freshness, so after sync the
// selected codex row can belong to a remote device signed into a *different*
// account. Reading the aggregate would move the active marker onto that remote
// login, or drop it entirely when every selected row is 'managed'. Legacy stats
// without per-device rows fall back to the aggregate (localDeviceLimitsProviders
// returns null there), mirroring localProviderStatus().
function localLiveCodexProvider() {
  return accountIdentityApi.localLiveCodexProvider(state.stats, state.settings?.deviceId || '');
}

function codexActiveAccountFromStats() {
  const provider = localLiveCodexProvider();
  if (!provider) return null;
  return {
    id: codexSwitchAccountForProvider(provider)?.id || '',
    email: provider.accountEmail || '',
    accountKey: provider.accountKey || '',
    accountLabel: provider.accountLabel || ''
  };
}

function clearCodexPendingActiveAccount() {
  if (state.codexPendingActiveAccountTimer) {
    clearTimeout(state.codexPendingActiveAccountTimer);
    state.codexPendingActiveAccountTimer = null;
  }
  state.codexPendingActiveAccount = null;
  state.codexPendingActiveAccountUntil = 0;
}

function scheduleCodexPendingActiveAccountExpiry() {
  if (state.codexPendingActiveAccountTimer) clearTimeout(state.codexPendingActiveAccountTimer);
  const delay = Math.max(0, state.codexPendingActiveAccountUntil - Date.now());
  state.codexPendingActiveAccountTimer = setTimeout(() => {
    state.codexPendingActiveAccountTimer = null;
    applyCodexActiveAccountFromStats();
    renderLimits();

    maybeUpdateBarsIcon();
  }, delay);
}

function setCodexPendingActiveAccount(account) {
  if (!account) {
    clearCodexPendingActiveAccount();
    return;
  }
  state.codexPendingActiveAccount = account;
  state.codexPendingActiveAccountUntil = Date.now() + CODEX_PENDING_ACTIVE_GRACE_MS;
  scheduleCodexPendingActiveAccountExpiry();
}

function applyCodexOptimisticActiveAccount(account) {
  if (!account) return;
  setCodexPendingActiveAccount(account);
  state.codexActiveAccount = account;
}

function applyCodexActiveAccountFromStats() {
  const activeAccount = codexActiveAccountFromStats();
  if (state.codexPendingActiveAccount) {
    const pendingAccount = state.codexPendingActiveAccount;
    if (activeAccount && codexAccountsShareIdentity(pendingAccount, activeAccount)) {
      clearCodexPendingActiveAccount();
      state.codexActiveAccount = activeAccount;
      return;
    }
    if (Date.now() < state.codexPendingActiveAccountUntil) {
      state.codexActiveAccount = pendingAccount;
      return;
    }
    clearCodexPendingActiveAccount();
  }
  state.codexActiveAccount = activeAccount;
}

function clearCodexResetForecastRetryTimer() {
  if (state.codexResetForecastRetryTimer) clearTimeout(state.codexResetForecastRetryTimer);
  state.codexResetForecastRetryTimer = null;
}

function renderCodexResetForecastUpdate() {
  if (state.breakdown !== 'limits') return null;
  const surface = visibleStatsSurface();
  if (surface === 'main') renderLimits();
  else if (!surface) statsRenderScheduler.request();
  return surface;
}

async function refreshCodexResetForecast(options = {}) {
  if (state.settings?.codexResetForecastEnabled !== true || !window.tokenMonitor.getCodexResetForecast) return;
  if (state.codexResetForecastBusy) return;
  clearCodexResetForecastRetryTimer();
  state.codexResetForecastBusy = true;
  state.codexResetForecastRequestedAt = Date.now();
  try {
    state.codexResetForecast = await window.tokenMonitor.getCodexResetForecast({ force: options.force === true });
  } catch (error) {
    state.codexResetForecast = {
      status: 'unavailable',
      checkedAt: new Date().toISOString(),
      error: error.message
    };
  } finally {
    state.codexResetForecastBusy = false;
    if (renderCodexResetForecastUpdate() === 'main') maybeFetchCodexResetForecast();
  }
}

function maybeFetchCodexResetForecast() {
  if (state.settings?.codexResetForecastEnabled !== true) {
    clearCodexResetForecastRetryTimer();
    return;
  }
  const nowMs = Date.now();
  const retryAfterMs = Number(state.codexResetForecast?.retryAfterMs);
  const refreshMs = Number.isFinite(retryAfterMs) && retryAfterMs > 0
    ? retryAfterMs
    : (state.codexResetForecast?.error ? 30 * 1000 : 15 * 60 * 1000);
  const checkedAtMs = Date.parse(state.codexResetForecast?.checkedAt || '');
  const fallbackBaseMs = Number(state.codexResetForecastRequestedAt || nowMs);
  const baseMs = Number.isFinite(checkedAtMs) ? checkedAtMs : fallbackBaseMs;
  const remainingMs = Math.max(0, baseMs + refreshMs - nowMs);
  if (state.codexResetForecastBusy) return;
  if (!state.codexResetForecast || remainingMs <= 0) {
    clearCodexResetForecastRetryTimer();
    void refreshCodexResetForecast();
  } else if (!state.codexResetForecastRetryTimer) {
    state.codexResetForecastRetryTimer = setTimeout(() => {
      state.codexResetForecastRetryTimer = null;
      if (state.breakdown === 'limits' && visibleStatsSurface() === 'main') {
        if (codexResetForecastExpired(state.codexResetForecast)) renderCodexResetForecastUpdate();
        maybeFetchCodexResetForecast();
      }
    }, remainingMs);
  }
}

function captureLimitResetMotion() {
  // The refill motion itself lives in limits/resetAnimator.js — the edge
  // dock's card plays it through the same animator, so this page keeps a
  // scope-bound wrapper rather than a second copy.
  return limitResetAnimator.capture(els.limitsPanel);
}

function animateLimitResets(snapshot) {
  limitResetAnimator.animate(els.limitsPanel, snapshot);
}

function antigravityQuotaAlias(provider, activeAlias = '') {
  const email = String(provider?.accountEmail || '').trim().toLowerCase();
  const aliases = state.settings?.antigravityAccountAliases || {};
  if (email) return Object.hasOwn(aliases, email) ? aliases[email] : '';
  const isLocalCli = provider?.source === 'cli'
    && (!provider?.sourceDeviceId || provider.sourceDeviceId === state.settings?.deviceId)
    && (provider?.status === 'ok' || provider?.stale === true);
  return isLocalCli ? activeAlias : '';
}

function renderAntigravityLimitUsage(card, aliases, accounts) {
  if (!card || card.classList.contains('limit-row-pending') || !accounts) return;
  const grouped = card.classList.contains('limit-row-group');
  const accountCards = grouped ? card.querySelectorAll(':scope > .limit-account-list > .limit-account-row') : [card];
  const shown = new Set();
  aliases.forEach((alias, index) => {
    if (!alias) return;
    const title = accountCards[index]?.querySelector(':scope > .limit-head > .limit-title');
    if (!title) return;
    if (grouped) {
      const titleNode = title.querySelector('.limit-name-title');
      if (titleNode) titleNode.textContent = alias;
    } else {
      const nameHost = title.querySelector('.limit-name');
      if (nameHost) {
        const name = document.createElement('span');
        name.className = 'antigravity-limit-alias';
        name.textContent = alias;
        nameHost.append(name);
      }
    }
    const account = accounts.rows.find(row => !row.unattributed && row.key === alias);
    if (!account || shown.has(alias)) return;
    const usage = document.createElement('div');
    usage.className = 'antigravity-limit-active-usage';
    usage.textContent = antigravityUsageText(account);
    title.append(usage);
    shown.add(alias);
  });
  const otherRows = accounts.rows.filter(row => row.unattributed || !shown.has(row.key));
  const nodes = antigravityAccountUsageNodes({ rows: otherRows, unmappedCount: accounts.unmappedCount });
  if (nodes.length === 0) return;
  const list = document.createElement('div');
  list.className = 'antigravity-usage-list antigravity-limit-accounts';
  list.append(...nodes);
  card.append(list);
}

function renderLimits() {
  if (!els.limitsPanel) return;
  if (codexAccountControl.deferRender(els.limitsPanel)) return;
  const limitsEnabled = state.settings?.limitsEnabled !== false;
  const enabled = enabledLimitProviderSet();
  syncPluginLimitsDemand();
  const providers = providersByLimitProviderId(desktopLimitRecords());
  const orderedProviders = limitProviderOrderApi
    .orderedLimitProviders(desktopLimitProviders(), state.settings?.limitProviderOrder)
    .filter(({ id }) => limitsEnabled && enabled.has(id));
  // Pending until the first snapshot in both modes. Local probes each return
  // a record; once a synced snapshot arrives, it can confirm missing quota.
  const missingStatus = state.stats && state.mode === 'sync'
    ? missingLimitProviderStatus() : 'awaitingFirstData';
  const visibleProviderEntries = new Map(orderedProviders.map(({ id }) => {
    const providerEntries = limitsEnabled && enabled.has(id)
      ? (providers.get(id) || [{ provider: id, status: missingStatus, windows: [] }])
      : [{ provider: id, status: 'disabled', windows: [] }];
    return [id, providerEntries];
  }));
  const visibleAntigravity = visibleProviderEntries.get('antigravity');
  const antigravityAccounts = visibleAntigravity ? selectedAntigravityAccounts() : null;
  const antigravityActiveAlias = antigravityAccounts?.activeAlias || '';
  const antigravityAliases = visibleAntigravity?.map(provider => antigravityQuotaAlias(provider, antigravityActiveAlias)) || [];
  const renderSignature = JSON.stringify({
    locale: currentLocale(),
    minute: Math.floor(Date.now() / 60000),
    mode: state.mode,
    period: state.period,
    antigravityAccounts,
    antigravityAliases,
    hubUrl: state.settings?.hubUrl || '',
    deviceId: state.settings?.deviceId || '',
    settings: [
      state.settings?.showLimitSource === true,
      state.settings?.maskLimitAccountEmails === true,
      state.settings?.limitsHistoryOpenMode,
      state.settings?.showLimitUsed === true,
      state.settings?.showToolIcons !== false,
      state.settings?.claudePrepaidBalanceEnabled !== false,
      state.settings?.codexResetForecastEnabled === true,
      state.settings?.workbuddyQuotaTotalEnabled === true,
      state.settings?.showCodexAdditionalLimits !== false,
      state.settings?.limitProviderHiddenItems || {},
      state.settings?.currency || '',
      state.settings?.compactTokenUnits || '',
      state.settings?.currencyRatesEffective || null,
      state.settings?.subscriptions || [],
      state.settings?.codexManagedAccounts || [],
      state.codexActiveAccount || null,
      ...codexAccountControl.stateSignature(),
      state.codexResetForecastBusy,
      state.codexResetForecast || null
    ],
    providerOrder: orderedProviders.map(({ id }) => id),
    presentation: orderedProviders.map(({ id }) => [id, limitProviderColor(id), state.pluginCatalog?.limits?.modules?.find(module => module.id === id)?.presentation]),
    providers: [...visibleProviderEntries.entries()]
  });
  if (
    state.limitPanelRenderSignature === renderSignature
    && els.limitsPanel.children.length === orderedProviders.length
  ) {
    // View changes intentionally reuse the rendered Limits DOM. Replaying the
    // entrance motion here keeps that cache from swallowing the normal bar fill.
    animateCachedLimitBarsFromZero();
    return;
  }
  const resetMotionSnapshot = captureLimitResetMotion();
  state.limitPanelRenderSignature = renderSignature;
  const nodes = [];
  const rows = orderedProviders;
  if (rows.length === 0) {
    rendererDom.reconcileChildren(els.limitsPanel, []);
    return;
  }
  for (const { id, label } of rows) {
    const visibleProviders = visibleProviderEntries.get(id) || [{ provider: id, status: 'disabled', windows: [] }];
    const color = limitProviderColor(id);
    // Several accounts of one provider are a group; one is a row. Both builders
    // take the provider id and nothing else — which mark, colour and plan text
    // each account takes is the view's own per-provider policy, so the dock card
    // renders this loop's output without being told any of it.
    if (Array.isArray(visibleProviders) && visibleProviders.length > 1) {
      nodes.push(renderLimitProviderGroup(id, label, visibleProviders, color));
      continue;
    }
    const provider = Array.isArray(visibleProviders) ? visibleProviders[0] : visibleProviders;
    if (provider.status === 'awaitingFirstData') {
      nodes.push(renderLimitProviderPending(id, label, color, storedLimitRowShapes()[id]));
      continue;
    }
    nodes.push(renderLimitProviderSolo(id, label, provider, color));
  }
  nodes.forEach((node, index) => {
    const id = rows[index].id;
    node.dataset.key = id;
    if (id === 'antigravity') renderAntigravityLimitUsage(node, antigravityAliases, antigravityAccounts);
  });
  rememberLimitRowShapes(nodes);
  rendererDom.reconcileChildren(els.limitsPanel, nodes);
  animateLimitResets(resetMotionSnapshot);
}

function serviceStatusLabel(status) {
  if (status === 'ok') return t('serviceStatus.ok');
  if (status === 'degraded') return t('serviceStatus.degraded');
  if (status === 'outage') return t('serviceStatus.outage');
  return t('serviceStatus.unknown');
}

function serviceStatusMeta(provider) {
  // Show a short affected-component *count* rather than the names: the names are
  // the variable-length part that overflowed the line, while the count keeps the
  // real scope visible — an incident title (line 2) often understates it, e.g.
  // "errors on Haiku" while claude.ai/API/Code are all degraded. Full names stay
  // in the row tooltip (set in renderServiceStatus).
  const parts = [];
  const affectedCount = serviceStatusPresentationApi.affectedComponentNames(provider.componentIssues).all.length;
  if (affectedCount > 0) parts.push(t('serviceStatus.components', { count: affectedCount }));
  if (Number(provider.incidentCount || 0) > 0) parts.push(t('serviceStatus.incidents', { count: provider.incidentCount }));
  if (Number(provider.maintenanceCount || 0) > 0) parts.push(t('serviceStatus.maintenance', { count: provider.maintenanceCount }));
  if (parts.length) return parts.join(' · ');
  // "No ongoing issues" only reads true for a healthy provider — a degraded one
  // with nothing to count shows just its timestamp rather than a contradiction.
  return provider.status === 'ok' ? t('serviceStatus.noIssues') : '';
}

function visibleServiceProviderIds() {
  return serviceStatusProviderPreferencesApi.visibleOrder(
    SERVICE_PROVIDER_OPTIONS,
    state.settings?.serviceProviderDisplayOrder,
    state.settings?.hiddenServiceProviders
  );
}

function serviceStatusRows() {
  const order = visibleServiceProviderIds();
  const rank = new Map(order.map((id, index) => [id, index]));
  const checked = new Map((state.serviceStatus?.providers || []).map((provider) => [provider.id, provider]));
  const base = SERVICE_STATUS_PLACEHOLDERS.map((provider) => checked.get(provider.id) || ({
    ...provider,
    status: 'unknown',
    description: state.serviceStatusBusy ? t('serviceStatus.loading') : t('serviceStatus.notChecked'),
    checkedAt: '',
    updatedAt: '',
    componentIssues: [],
    incidentCount: 0,
    maintenanceCount: 0
  }));
  return base
    .filter((provider) => rank.has(provider.id))
    .sort((a, b) => rank.get(a.id) - rank.get(b.id));
}

// Status ids whose vendor mark lives under a different name; every other id
// has a `.row-icon-<id>` mask installed from the vendor table.
const SERVICE_STATUS_ICON_ALIASES = new Map([['openai', 'codex'], ['github', 'copilot'], ['minimax-intl', 'minimax']]);

function serviceStatusIconId(id) {
  return SERVICE_STATUS_ICON_ALIASES.get(id) || id;
}

function renderServiceStatus() {
  if (!serviceStatusSurfaceVisible()) return;
  if (!els.serviceStatusPanel) return;
  const rows = serviceStatusRows().map((source) => {
    const provider = serviceStatusPresentationApi.localizeProvider(source, currentLocale());
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `service-status-row service-status-${provider.status || 'unknown'}`;
    row.dataset.provider = provider.id;
    row.addEventListener('click', () => window.tokenMonitor.openExternal?.(provider.pageUrl));
    const head = document.createElement('div');
    head.className = 'service-status-head';
    const title = document.createElement('div');
    title.className = 'service-status-title';
    if (state.settings?.showToolIcons) {
      const icon = document.createElement('span');
      icon.className = `service-status-icon row-icon row-icon-${serviceStatusIconId(provider.id)}`;
      title.append(icon);
    }
    const name = document.createElement('strong');
    name.textContent = provider.label;
    title.append(name);
    const pill = document.createElement('span');
    pill.className = 'service-status-pill';
    pill.textContent = serviceStatusLabel(provider.status);
    head.append(title, pill);
    const description = document.createElement('div');
    description.className = 'service-status-description';
    description.textContent = serviceStatusPresentationApi.statusHeadline(provider) || t('serviceStatus.unknown');
    const meta = document.createElement('div');
    meta.className = 'service-status-meta';
    const metaInfo = serviceStatusMeta(provider);
    meta.textContent = metaInfo;
    if (provider.checkedAt) {
      if (metaInfo) meta.append(document.createTextNode(' · '));
      const checkedSpan = document.createElement('span');
      checkedSpan.className = 'service-status-checked';
      checkedSpan.dataset.checkedAt = provider.checkedAt;
      checkedSpan.textContent = formatAgo(Date.now() - Date.parse(provider.checkedAt));
      meta.append(checkedSpan);
    }
    const affected = serviceStatusPresentationApi.affectedComponentNames(provider.componentIssues).all;
    row.setAttribute('aria-description', [
      t('serviceStatus.openPage', { name: provider.label }),
      affected.join(t('serviceStatus.listSeparator'))
    ].filter(Boolean).join(' · '));
    row.append(head, description, meta);
    return row;
  });
  if (!rows.length) {
    const empty = document.createElement('div');
    empty.className = 'service-status-empty';
    empty.textContent = t('serviceStatus.allHidden');
    els.serviceStatusPanel.replaceChildren(empty);
    return;
  }
  els.serviceStatusPanel.replaceChildren(...rows);
}

async function refreshServiceStatus(options = {}) {
  if (!window.tokenMonitor.getServiceStatus || state.serviceStatusBusy) return;
  const providerIds = visibleServiceProviderIds();
  state.serviceStatusBusy = true;
  renderServiceStatus();
  try {
    state.serviceStatus = await window.tokenMonitor.getServiceStatus({ force: options.force === true, providerIds });
  } catch (error) {
    const checkedAt = new Date().toISOString();
    state.serviceStatus = {
      checkedAt,
      providers: SERVICE_STATUS_PLACEHOLDERS.filter((provider) => providerIds.includes(provider.id)).map((provider) => ({
        ...provider,
        status: 'unknown',
        indicator: 'unknown',
        description: t('serviceStatus.checkFailed'),
        checkedAt,
        updatedAt: '',
        componentIssues: [],
        incidentCount: 0,
        maintenanceCount: 0,
        error: error.message
      }))
    };
  } finally {
    state.serviceStatusBusy = false;
    renderServiceStatus();
    if (visibleServiceProviderIds().some((id) => !providerIds.includes(id))) {
      await refreshServiceStatus({ force: true });
    }
  }
}

function formatAgo(ms) {
  const { unit, value } = serviceStatusPresentationApi.agoBucket(ms);
  const key = `serviceStatus.ago${unit.charAt(0).toUpperCase()}${unit.slice(1)}`;
  return t(key, { n: value });
}

function serviceStatusRefreshMs() {
  const value = Number(state.settings?.serviceStatusRefreshMs);
  return value > 0 ? value : Infinity; // 0 = Manual
}

function lastServiceStatusCheckedAt() {
  return Date.parse(state.serviceStatus?.checkedAt || '') || 0;
}

function maybeFetchServiceStatus() {
  if (state.serviceStatusBusy) return;
  if (visibleServiceProviderIds().length === 0) return;
  if (!state.serviceStatus) { refreshServiceStatus().catch(() => {}); return; }
  const intervalMs = serviceStatusRefreshMs();
  if (Number.isFinite(intervalMs) && Date.now() - lastServiceStatusCheckedAt() >= intervalMs) {
    refreshServiceStatus().catch(() => {});
  }
}

function updateServiceStatusAgoLabels() {
  const spans = els.serviceStatusPanel?.querySelectorAll('.service-status-checked') || [];
  for (const span of spans) {
    const checkedAt = Date.parse(span.dataset.checkedAt || '');
    if (Number.isFinite(checkedAt)) span.textContent = formatAgo(Date.now() - checkedAt);
  }
}

function onServiceStatusTick() {
  if (!serviceStatusSurfaceVisible()) { stopServiceStatusTicker(); return; }
  updateServiceStatusAgoLabels();
  maybeFetchServiceStatus();
}

function ensureServiceStatusTicker() {
  if (!serviceStatusSurfaceVisible()) { stopServiceStatusTicker(); return; }
  if (state.serviceStatusTicker) return;
  state.serviceStatusTicker = setInterval(onServiceStatusTick, 1000);
  onServiceStatusTick();
}

function stopServiceStatusTicker() {
  if (!state.serviceStatusTicker) return;
  clearInterval(state.serviceStatusTicker);
  state.serviceStatusTicker = null;
}

// Session Details feature is permanently decommissioned: transcripts, prompts,
// and AI replies are never read or rendered.
async function refreshOpenSessionDetail() {}

function toggleDetailSort() {
  state.detailSort = state.detailSort === 'tokens' ? 'time' : 'tokens';
  if (state.openSession && state.openSession.detail) renderSessionDetail({ detail: state.openSession.detail });
}

function closeSessionDetail() {
  state.openSession = null;
  els.sessionDetail.classList.add('hidden');
  rendererDom.clear(els.sessionDetail);
  els.sessionDetailHead.classList.add('hidden');
  rendererDom.clear(els.sessionDetailHead);
  render();
}

// The back chevron shared by every Session Details heading.
function sessionDetailBackArrow() {
  const arrow = document.createElement('span');
  arrow.className = 'detail-back-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  return arrow;
}

function sessionDetailBack() {
  const returnTo = state.openSession?.returnTo;
  if (returnTo?.kind === 'session-group') {
    state.openSession = returnTo;
    renderSessionGroupDetail(returnTo);
    return;
  }
  closeSessionDetail();
}

const SESSION_DETAIL_GHOST_ROWS = 4;

// A transcript still being read shows ghosts of its exchanges under the
// loading line, so the page already has its populated shape.
function sessionDetailGhostNodes() {
  const reason = document.createElement('p');
  reason.className = 'breakdown-empty-reason';
  reason.setAttribute('role', 'status');
  reason.textContent = t('detailLoading');
  const list = document.createElement('div');
  list.className = 'ghost-list detail-ghost-list is-pending';
  list.setAttribute('aria-hidden', 'true');
  for (let index = 0; index < SESSION_DETAIL_GHOST_ROWS; index++) {
    const exchange = document.createElement('div');
    exchange.className = 'detail-exchange is-ghost';
    const head = document.createElement('div');
    head.className = 'detail-ex-head';
    const label = document.createElement('div');
    label.className = 'detail-ex-label';
    label.append(ghostCell('detail-ex-title', ghostBar('title')), ghostCell('detail-ex-sub', ghostBar('sub')));
    const metrics = document.createElement('div');
    metrics.className = 'detail-ex-metrics';
    metrics.append(ghostCell('detail-ex-value', ghostBar('num')), ghostCell('detail-ex-cost', ghostBar('num-sm')));
    head.append(ghostCell('detail-chev'), label, metrics);
    const bar = document.createElement('div');
    bar.className = 'bar';
    exchange.append(head, bar);
    list.append(exchange);
  }
  return [reason, list];
}

function renderSessionDetail({ detail, loading, error, preserveScroll = false } = {}) {
  els.sessionToolFilter.classList.add('hidden');
  els.sessionToolSubtotal?.classList.add('hidden');
  els.sessionSearchHost?.classList.add('hidden');
  els.sessionSortToggle?.classList.add('hidden');
  els.sessionSearchToggle?.classList.add('hidden');
  els.breakdown.classList.add('hidden');
  els.sessionDetail.classList.remove('hidden');
  els.sessionDetailHead.classList.remove('hidden');
  const head = document.createElement('div');       // static layer — rows scroll independently below it
  const container = document.createElement('div');
  els.sessionDetail.classList.remove('session-group-list');
  // Anchor the row being read: new content can grow above or below it, and
  // token sorting can reorder exchanges without changing the total height.
  const previousScroll = preserveScroll ? captureSessionDetailScroll(els.sessionDetail) : null;
  // Preserve expansion presentation while rendering fresh exchange descriptions.
  const expandedKeys = preserveScroll
    ? new Set([...els.sessionDetail.children]
      .filter((node) => node.classList.contains('expanded'))
      .map((node) => node.dataset.exchangeKey))
    : null;
  try {

  head.append(sessionDetailBackButton());

  const idLabel = sessionRowsApi.sessionDetailIdLabel(state.openSession?.client, state.openSession?.sessionId, detail);
  if (idLabel) container.append(sessionIdLine(idLabel));
  const localDeviceId = state.settings?.deviceId;
  if (state.openSession && localDeviceId) {
    const source = state.openSession.sourceDevice;
    const provenance = document.createElement('div');
    provenance.className = 'detail-session-source';
    const remote = sessionRowsApi.remoteSessionDevice(source, localDeviceId);
    if (remote) provenance.append(deviceIconsApi.sessionDeviceNode(document, remote, {
      settings: state.settings, bindOverflow: bindHoverMarquee
    }));
    else provenance.textContent = source?.deviceId === localDeviceId
      ? t('settings.sync.panel.thisDevice') : t('session.sourceUnknown');
    container.append(provenance);
  }

  if (loading) { container.append(...sessionDetailGhostNodes()); return; }
  if (error || detail?.error) {
    container.append(detailNote(t(detail?.error === 'line-too-large' ? 'detailRecordTooLarge' : 'detailReadFailed')));
    return;
  }
  if (detail && detail.found === false) { container.append(detailNote(t('detailNotFound') || 'Transcript not found on this machine.')); return; }

  const rows = sessionDetailApi.exchangeRows(detail, { now: new Date(), sortBy: state.detailSort });
  if (rows.length === 0) { container.append(detailNote(t('detailEmpty') || 'No activity in this period.')); return; }

  if (detail?.tokenDataUnavailable === true) container.append(detailNote(t('detailTokenDataUnavailable')));

  const sort = document.createElement('button');
  sort.className = 'detail-sort';
  sort.textContent = state.detailSort === 'tokens' ? (t('sortMostTokens') || '↕ Most tokens') : (t('sortNewest') || '↕ Newest');
  sort.addEventListener('click', toggleDetailSort);
  head.append(sort);

  const max = Math.max(1, ...rows.map((row) => row.value));
  for (const row of rows) container.append(exchangeNode(row, max, expandedKeys?.has(row.key) === true));
  } finally {
    rendererDom.reconcileChildren(els.sessionDetailHead, [...head.childNodes]);
    rendererDom.reconcileChildren(els.sessionDetail, [...container.childNodes]);
    if (previousScroll) restoreSessionDetailScroll(els.sessionDetail, previousScroll);
  }
}

function captureSessionDetailScroll(container) {
  const top = container.scrollTop;
  if (top === 0) return { top };
  const viewportTop = container.getBoundingClientRect().top + container.clientTop;
  for (const exchange of container.children) {
    if (!exchange.dataset.exchangeKey || exchange.getBoundingClientRect().bottom <= viewportTop) continue;
    const candidates = [exchange.querySelector('.detail-ex-head')];
    if (exchange.classList.contains('expanded')) candidates.push(...exchange.querySelectorAll('.detail-turn'));
    const node = candidates.find(candidate => candidate && candidate.getBoundingClientRect().bottom > viewportTop);
    if (node) return {
      top, exchangeKey: exchange.dataset.exchangeKey, turnKey: node.dataset.key,
      offset: node.getBoundingClientRect().top - viewportTop
    };
  }
  return { top };
}

function restoreSessionDetailScroll(container, anchor) {
  const exchange = [...container.children].find(node => node.dataset.exchangeKey === anchor.exchangeKey);
  const node = exchange && (anchor.turnKey
    ? [...exchange.querySelectorAll('.detail-turn')].find(turn => turn.dataset.key === anchor.turnKey)
    : exchange.querySelector('.detail-ex-head'));
  if (node && anchor.top > 0) {
    const viewportTop = container.getBoundingClientRect().top + container.clientTop;
    container.scrollTop += node.getBoundingClientRect().top - viewportTop - anchor.offset;
  } else {
    container.scrollTop = anchor.top;
  }
}

function sessionDetailTitle() {
  const request = state.openSession;
  // Group runs use a model/time heading, which is independent of session
  // title visibility. Ordinary Details follow the current session metadata.
  if (request?.returnTo?.kind === 'session-group' && request.titleFollowsSession !== true) return request.title;
  if (state.settings?.sessionTitlesEnabled === false) return '';
  const period = request?.period || state.period;
  const session = displayedSessions(period)?.[`${request?.client}:${request?.sessionId}`];
  const syncedRange = state.mode === 'sync' && fixedPeriodRangesApi.isDerived(period);
  return sessionRowsApi.sessionTitleForDisplay({
    client: request?.client, title: session?.title || (syncedRange ? '' : request?.title)
  });
}

function refreshSessionDetailHeading() {
  if (state.openSession?.kind !== 'session') return;
  // The group a Details page returns to is labelled by its summary, and a
  // subagent group's summary quotes the parent's title. Follow the current
  // stats so the back label, and the group page it returns to, honour title
  // display like every other surface.
  const group = state.openSession.returnTo;
  const period = group?.kind === 'session-group' && group.summary?.key
    ? state.stats?.periods?.[group.period || state.period] : null;
  if (period) {
    const rows = sessionRowsForPeriod(period);
    const memberKey = `session:${state.openSession.client}:${state.openSession.sessionId}`;
    const holds = (row) => row.groupRows?.some((member) => member.key === memberKey);
    // The same group counts only while it still holds this session: a child
    // moved to another parent must not return to its old one.
    const latest = rows.find((row) => row.key === group.summary.key && holds(row));
    if (latest) {
      group.summary = latest;
    } else {
      // The group is gone or no longer holds this session (its parent left the
      // list, or the session now sits under another parent). A cached summary
      // would keep quoting titles the current stats no longer carry, so return
      // to whichever group holds this session now, or to Sessions when none does.
      const holder = rows.find(holds);
      if (holder) {
        state.openSession.returnTo = { kind: 'session-group', period: group.period, summary: holder };
      } else if (state.settings?.sessionTitlesEnabled === false || !pagedSessionsPending()) {
        state.openSession.returnTo = null;
      }
    }
  }
  const head = els.sessionDetailHead;
  if (state.openSession.headingSignature === sessionDetailHeadingSignature()) return;
  // Retain the body, loading/error state and sort control. Unchanged headings
  // also retain their hover-reading motion through periodic stats updates.
  rendererDom.reconcileChildren(head, [sessionDetailBackButton(), ...Array.from(head.children).slice(1)]);
}

function sessionDetailBackLabel() {
  return state.openSession?.returnTo?.kind === 'session-group'
    ? state.openSession.returnTo.summary?.name || t('sessions.backgroundReviews') : (t('sessions') || 'Sessions');
}

function sessionDetailHeadingSignature() {
  return JSON.stringify([sessionDetailTitle(), sessionDetailBackLabel()]);
}

function sessionDetailBackButton() {
  const back = document.createElement('button');
  back.dataset.domKind = 'session-back';
  const title = sessionDetailTitle();
  const backLabel = sessionDetailBackLabel();
  // Every heading is built here, so the open request records what it shows.
  if (state.openSession) state.openSession.headingSignature = JSON.stringify([title, backLabel]);
  back.type = 'button';
  back.className = title ? 'detail-back detail-back-titled' : 'detail-back';
  if (!title) {
    const label = document.createElement('span');
    label.textContent = backLabel;
    back.append(sessionDetailBackArrow(), label);
  }
  back.setAttribute('aria-label', title
    ? t('sessions.backToWithTitle', { title, destination: backLabel })
    : t('sessions.backTo', { destination: backLabel }));
  back.addEventListener('click', sessionDetailBack);

  if (title) {
    const arrow = sessionDetailBackArrow();
    const heading = document.createElement('span');
    heading.className = 'detail-heading';
    heading.textContent = title;
    heading.setAttribute('aria-label', title);
    bindHoverMarquee(heading);
    back.append(arrow, heading);
  }

  return back;
}

// Copy the conversation identity, not a multi-UUID rollout filename.
function sessionIdLine(idLabel) {
  const line = document.createElement('div');
  line.className = 'detail-session-id';
  line.dataset.key = idLabel;
  const text = document.createElement('span');
  text.className = 'detail-session-id-text';
  text.textContent = idLabel;
  text.setAttribute('aria-label', idLabel);
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'detail-session-id-copy';
  copy.textContent = '⧉';
  copy.setAttribute('aria-label', t('session.copyId'));
  copy.addEventListener('click', () => copyToClipboard(idLabel, copy));
  line.append(text, copy);
  return line;
}

function sessionGroupRunNode(row, max, parent) {
  const subagentGroup = parent.summary?.subagentGroup === true;
  const namedGroup = subagentGroup || parent.summary?.sessionGroup === 'cursor-grok-bot';
  const title = namedGroup ? row.name
    : [sessionRowsApi.sessionModelMetadataLabel(row), sessionRowsApi.compactSessionTime(row.sortTime)].filter(Boolean).join(' · ')
      || t('sessions.backgroundReviews');
  // Group members are still session rows. Share the template, metrics, tooltip
  // and activity rendering; exchange rows belong only to the actual transcript.
  const member = { ...row, name: title, titleModelLabel: namedGroup ? undefined : row.modelLabel };
  if (row.modelTokens) {
    member.modelTooltipEntries = sessionRowsApi.sessionModelTooltipEntries(
      { models: row.modelTokens, totalTokens: row.value, latestModel: row.latestModel },
      {
        latestModelLabel: t('session.latestModel'),
        unattributedLabel: t('dashboard.tooltip.unclassified'),
        formatTokens: formatDetailTokens
      }
    );
  }
  if (subagentGroup) {
    member.subtitle = [row.clientLabel, sessionRowsApi.sessionModelMetadataLabel(row)].filter(Boolean).join(' · ');
    member.activity = row.activitySummary;
  }
  const wrap = rowTemplate(member);
  updateRow(wrap, { ...member, barValue: member.barValue ?? member.value, max });
  wrap.classList.add('session-group-run');
  window.TokenMonitorDomReconcile.data(wrap, { row, title, parent, namedGroup });
  wrap.dataset.domKind = 'session-static';
  return wrap;
}

function renderSessionGroupDetail(request) {
  els.sessionToolFilter.classList.add('hidden');
  els.sessionToolSubtotal?.classList.add('hidden');
  els.sessionSearchHost?.classList.add('hidden');
  els.sessionSortToggle?.classList.add('hidden');
  els.sessionSearchToggle?.classList.add('hidden');
  els.breakdown.classList.add('hidden');
  els.sessionDetail.classList.remove('hidden');
  els.sessionDetailHead.classList.remove('hidden');
  const head = document.createElement('div');
  const container = document.createElement('div');
  els.sessionDetail.classList.add('session-group-list');
  try {

  const label = request?.summary?.name || t('sessions.backgroundReviews');
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'detail-back detail-back-titled';
  back.dataset.domKind = 'group-back';
  back.setAttribute('aria-label', t('sessions.backToWithTitle', {
    title: label, destination: t('sessions') || 'Sessions'
  }));
  back.addEventListener('click', closeSessionDetail);
  const arrow = sessionDetailBackArrow();
  const heading = document.createElement('span');
  heading.className = 'detail-heading';
  heading.textContent = label;
  bindHoverMarquee(heading);
  back.append(arrow, heading);
  head.append(back);

  const rows = request?.summary?.groupRows || [];
  if (rows.length === 0) {
    container.append(detailNote(t('detailEmpty') || 'No activity in this period.'));
    return;
  }
  const overview = document.createElement('div');
  overview.className = 'session-group-overview';
  overview.innerHTML = '<span class="session-group-count"></span><span class="session-group-totals"></span>';
  overview.querySelector('.session-group-count').textContent = request.summary.subagentGroup
    ? t('dashboard.stat.totalTokens') : request.summary.groupDetail || request.summary.detail;
  const groupTotals = overview.querySelector('.session-group-totals');
  const groupTokens = document.createElement('span');
  groupTokens.className = 'session-group-tokens';
  groupTokens.textContent = formatDetailTokens(request.summary.value);
  decorateDetailTokenElement(groupTokens, request.summary.value);
  const groupCost = document.createElement('span');
  groupCost.className = 'session-group-cost';
  groupCost.textContent = ` · ${formatCost(request.summary.cost || 0, request.summary.unpricedTokens)}`;
  groupTotals.replaceChildren(groupTokens, groupCost);
  container.append(overview);

  const max = Math.max(1, ...rows.map((row) => Number(row.value) || 0));
  if (request.summary.subagentGroup) {
    // Roles come from the grouping projection, including every main continuation.
    // Older member DTOs without a role retain the original first-row main fallback.
    const isMain = row => row.groupRole === 'main' || (!row.groupRole && row.key === rows[0].key);
    const mainHeading = document.createElement('h3');
    mainHeading.className = 'session-group-section-heading is-first';
    mainHeading.textContent = t('sessions.mainSession');
    container.append(mainHeading);
    for (const row of rows.filter(isMain)) container.append(sessionGroupRunNode(row, max, request));
    const children = rows.filter(row => !isMain(row));
    if (children.length) {
      const heading = document.createElement('h3');
      heading.className = 'session-group-section-heading';
      heading.textContent = `${t('sessions.subagent')} · ${request.summary.subagentCount}`;
      container.append(heading);
      for (const row of children) container.append(sessionGroupRunNode(row, max, request));
    }
  } else {
    for (const row of rows) container.append(sessionGroupRunNode(row, max, request));
  }
  } finally {
    rendererDom.reconcileChildren(els.sessionDetailHead, [...head.childNodes]);
    rendererDom.reconcileChildren(els.sessionDetail, [...container.childNodes]);
  }

}

function detailNote(text) {
  const note = document.createElement('div');
  note.className = 'detail-note';
  note.textContent = text;
  return note;
}

function exchangeNode(row, max, expanded = false) {
  const wrap = document.createElement('div');
  wrap.className = 'detail-exchange';
  wrap.innerHTML = '<div class="detail-ex-head"><span class="detail-chev" aria-hidden="true"></span>'
    + '<div class="detail-ex-label"><span class="detail-ex-title"></span><span class="detail-ex-sub"></span></div>'
    + '<div class="detail-ex-metrics"><span class="detail-ex-value"></span><span class="detail-ex-cost"></span></div></div>'
    + '<div class="bar"><div class="bar-fill"></div></div>'
    + '<div class="detail-turns hidden"></div>';
  const exTitle = wrap.querySelector('.detail-ex-title');
  if (row.isPrompt) {
    const role = document.createElement('span');
    role.className = 'detail-role-user';
    role.textContent = t('roleYou') || 'You';
    const sep = document.createElement('span');
    sep.className = 'detail-role-sep';
    sep.textContent = ' › ';
    exTitle.append(role, sep);
  }
  exTitle.append(document.createTextNode(row.title));
  bindHoverMarquee(exTitle);
  wrap.querySelector('.detail-ex-sub').textContent = row.subtitle;
  const tokensAvailable = row.tokensAvailable !== false;
  const exValueEl = wrap.querySelector('.detail-ex-value');
  exValueEl.textContent = tokensAvailable
    ? formatDetailTokens(row.value)
    : (t('detailTokenUnavailable') || 'Unavailable');
  decorateDetailTokenElement(exValueEl, row.value, { enabled: tokensAvailable && isDetailCompactEnabled() });
  wrap.querySelector('.detail-ex-cost').textContent = tokensAvailable ? formatCost(row.cost, row.unpricedTokens) : '';
  applyBarScale(wrap.querySelector('.bar-fill'), rowWidth(row.value, max) / 100);

  const turnsEl = wrap.querySelector('.detail-turns');
  for (const turn of row.turns) turnsEl.append(turnNode(turn));

  // Row keys are assigned in transcript order before display sorting, so
  // equal or missing timestamps do not reopen or anchor a different exchange.
  wrap.dataset.exchangeKey = row.key;
  const setExpanded = (open) => {
    turnsEl.classList.toggle('hidden', !open);
    wrap.classList.toggle('expanded', open);
  };
  setExpanded(expanded);
  wrap.querySelector('.detail-ex-head').addEventListener('click', () => {
    setExpanded(turnsEl.classList.contains('hidden'));
  });
  return wrap;
}

function turnNode(turn) {
  const el = document.createElement('div');
  el.className = 'detail-turn';
  el.dataset.key = turn.key;
  const tk = turn.tokens || {};
  // "cache" folds cache reads + cache writes (Claude's cache_creation) into one bucket so the
  // in/out/cache breakdown sums to the turn total; reason is an informational subset of out.
  const cache = (tk.cacheRead || 0) + (tk.cacheWrite || 0);
  const split = `in ${formatDetailTokens(tk.input || 0)} · out ${formatDetailTokens(tk.output || 0)} · cache ${formatDetailTokens(cache)}`
    + (tk.reasoning ? ` · reason ${formatDetailTokens(tk.reasoning)}` : '');
  const exactSplit = `in ${formatNumber(tk.input || 0)} · out ${formatNumber(tk.output || 0)} · cache ${formatNumber(cache)}`
    + (tk.reasoning ? ` · reason ${formatNumber(tk.reasoning)}` : '');
  el.innerHTML = '<div class="detail-turn-label"><span class="detail-turn-title"></span><span class="detail-turn-split"></span><span class="detail-turn-tools"></span></div>'
    + '<div class="detail-turn-metrics"><span class="detail-turn-value"></span><span class="detail-turn-cost"></span></div>';
  el.querySelector('.detail-turn-title').textContent = `AI ${turn.label}`;
  if (turn.replyText) {
    const reply = document.createElement('span');
    reply.className = 'detail-reply-text';
    reply.textContent = turn.replyText;
    el.querySelector('.detail-turn-label').append(reply);
  }
  const tokensAvailable = turn.tokensAvailable !== false;
  const splitEl = el.querySelector('.detail-turn-split');
  splitEl.textContent = tokensAvailable
    ? split
    : (t('detailTokenUnavailable') || 'Unavailable');
  const toggleEnabled = tokensAvailable && isDetailCompactEnabled();
  decorateDetailTokenElement(splitEl, 0, { exactText: exactSplit, enabled: toggleEnabled });
  el.querySelector('.detail-turn-tools').textContent = turn.tools ? `⊢ ${turn.tools}` : '';
  const turnValueEl = el.querySelector('.detail-turn-value');
  turnValueEl.textContent = tokensAvailable
    ? formatDetailTokens(turn.value)
    : (t('detailTokenUnavailable') || 'Unavailable');
  decorateDetailTokenElement(turnValueEl, turn.value, { enabled: toggleEnabled });
  el.querySelector('.detail-turn-cost').textContent = tokensAvailable ? formatCost(turn.cost, turn.unpricedTokens) : '';
  return el;
}

let contentReadySignaled = false;
let initialSettingsApplied = false;

function signalContentReady() {
  if (contentReadySignaled || !initialSettingsApplied || !state.settings || !state.stats) return;
  contentReadySignaled = true;
  window.tokenMonitor.signalContentReady?.();
}

function hideTrendTooltip() {
  state.trendTooltipTeardown?.();
  state.trendTooltipTeardown = null;
}

function handleTrendsWindowBlur() {
  hideTrendTooltip();
}

function bindTrendTooltip(spark, model, points, labelKey, metric) {
  if (state.trendTooltipBinding?.spark === spark) {
    state.trendTooltipBinding.update(model, points, labelKey, metric);
    return;
  }
  const tooltip = homeActivityTooltipEl('trends-tooltip');
  tooltip.setAttribute('aria-live', 'polite');
  tooltip.setAttribute('aria-atomic', 'true');
  let hovered = false;
  let focused = false;
  let pointerPoint = null;
  let selected = -1;
  let bars = Array.from(spark.querySelectorAll('.spark-bar'));
  const hide = () => {
    tooltip.dataset.visible = 'false';
    tooltip.setAttribute('aria-hidden', 'true');
    tooltip.style.transform = 'translate(-9999px, -9999px)';
    bars[selected]?.removeAttribute('data-active');
  };
  const position = () => {
    if (pointerPoint) {
      const rect = tooltip.getBoundingClientRect();
      const gap = 14;
      const pad = 6;
      const desiredX = pointerPoint.x - rect.width / 2;
      const aboveY = pointerPoint.y - gap - rect.height;
      const desiredY = aboveY >= pad ? aboveY : pointerPoint.y + gap;
      const x = Math.max(pad, Math.min(window.innerWidth - pad - rect.width, desiredX));
      const y = Math.max(pad, Math.min(window.innerHeight - pad - rect.height, desiredY));
      tooltip.style.transform = `translate(${x}px, ${y}px)`;
      return;
    }
    const rect = spark.querySelector('.sparkline').getBoundingClientRect();
    const bar = model.bars[selected];
    // Anchor to the selected bar's top, rather than the whole chart's top edge.
    const x = rect.left + (bar.x + bar.width / 2) / model.width * rect.width;
    const y = rect.top + bar.y / model.height * rect.height;
    moveHomeActivityTooltip(tooltip, {
      getBoundingClientRect: () => ({ left: x, width: 0, top: y, bottom: y })
    });
  };
  const show = () => {
    state.trendTooltipTeardown = hide;
    bars[selected]?.setAttribute('data-active', 'true');
    tooltip.dataset.visible = 'true';
    tooltip.setAttribute('aria-hidden', 'false');
    position();
  };
  const select = (index) => {
    bars[selected]?.removeAttribute('data-active');
    selected = index;
    const point = points[index];
    const date = String(point[labelKey] || '');
    const value = `${formatNumber(point[metric])} tokens`;
    spark.setAttribute('aria-label', `${t('trends.open')} · ${date} · ${value}`);
    tooltip.querySelector('[data-home-activity-tooltip-count]').textContent = formatCompact(point[metric]);
    tooltip.querySelector('[data-home-activity-tooltip-date]').textContent = date;
  };
  const pointAtPointer = (event) => {
    const rect = spark.querySelector('.sparkline').getBoundingClientRect();
    if (!(rect.width > 0)) return;
    pointerPoint = { x: event.clientX, y: event.clientY };
    // Use each day's full column, including gaps and zero-height bars.
    select(Math.max(0, Math.min(points.length - 1,
      Math.floor((event.clientX - rect.left) / rect.width * points.length))));
    show();
  };
  spark.addEventListener('pointerenter', (event) => { hovered = true; pointAtPointer(event); });
  spark.addEventListener('pointermove', pointAtPointer);
  spark.addEventListener('focusin', () => { focused = true; pointerPoint = null; show(); });
  spark.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { hide(); return; }
    const index = event.key === 'ArrowLeft' ? Math.max(0, selected - 1)
      : event.key === 'ArrowRight' ? Math.min(points.length - 1, selected + 1)
        : event.key === 'Home' ? 0 : event.key === 'End' ? points.length - 1 : null;
    if (index === null) return;
    event.preventDefault();
    pointerPoint = null;
    select(index);
    show();
  });
  spark.addEventListener('pointerleave', () => {
    hovered = false;
    pointerPoint = null;
    if (focused) position(); else hide();
  });
  spark.addEventListener('focusout', () => { focused = false; if (!hovered) hide(); });
  state.trendTooltipBinding = { spark, update(nextModel, nextPoints, nextLabelKey, nextMetric) {
    const date = points[selected]?.[labelKey];
    bars[selected]?.removeAttribute('data-active');
    model = nextModel; points = nextPoints; labelKey = nextLabelKey; metric = nextMetric;
    bars = Array.from(spark.querySelectorAll('.spark-bar'));
    const index = points.findIndex(point => point[labelKey] === date);
    select(index < 0 ? points.length - 1 : index);
    if (tooltip.dataset.visible === 'true') show();
  } };
  select(points.length - 1);
}

// Trends with no history keeps its layout: the reason in the caption, an empty
// plot, and the stat cards with their labels but no readings.
function trendsGhostNodes() {
  const pending = Boolean(state.periodLoadingReason) || state.trendsActivating || state.stats?.nativeRangesPending === true;
  const cap = document.createElement('div');
  cap.className = 'trends-cap is-reason';
  cap.setAttribute('role', 'status');
  const reason = document.createElement('span');
  reason.textContent = state.periodLoadingReason || t(pending ? 'home.historyLoading' : 'trends.empty');
  cap.append(reason);
  const ghost = document.createElement('div');
  ghost.className = `ghost-list trends-ghost${pending ? ' is-pending' : ''}`;
  ghost.setAttribute('aria-hidden', 'true');
  const plot = document.createElement('div');
  plot.className = 'trends-ghost-plot';
  const axis = document.createElement('div');
  axis.className = 'trends-axis';
  axis.append(ghostBar('num-sm'), ghostBar('num-sm'));
  const stats = document.createElement('div');
  stats.className = 'trends-stats';
  for (const key of ['trends.activeDays', 'trends.currentStreak', 'trends.activeTime', 'trends.peakDay']) {
    const stat = document.createElement('div');
    stat.className = 'trends-stat';
    stat.append(ghostCell('trends-stat-v', ghostBar('num')), ghostCell('trends-stat-k', document.createTextNode(t(key))));
    stats.append(stat);
  }
  ghost.append(plot, axis, stats);
  return [cap, ghost];
}

function renderTrends() {
  const charts = window.TokenMonitorUsageCharts;
  const previousBars = captureTrendBarMotion();
  const preview = state.stats?.historyPreview || { daily: [], monthly: [], summary: {} };
  const todayTotal = Number(state.stats?.periods?.today?.totalTokens || 0);
  const fixed = fixedPeriodRangesApi.isDerived(state.period) ? state.fixedPeriodSnapshot : null;
  // Fixed headline ranges do not collapse the Trends context down to a handful
  // of bars. Keep the established long-range monthly view; the range-specific
  // active-time and peak cards below still describe the selected fixed period.
  const selected = charts.selectPreviewSeries(preview, fixed?.status === 'ready' ? 'allTime' : state.period);
  const { points, metric, labelKey } = selected;
  const finalPoints = state.period === 'today' ? charts.patchTodayBar(points, todayTotal) : points;

  // A loading range would describe its active time and peak from no data.
  if (finalPoints.length === 0 || state.periodLoadingReason) {
    hideTrendTooltip();
    state.trendTooltipBinding = null;
    rendererDom.reconcileChildren(els.trendsPanel, trendsGhostNodes());
    return;
  }

  const model = charts.sparklinePreview(finalPoints, { width: 300, height: 120, gap: 0.3, metric });
  const titles = finalPoints.map((p) => `${trendShortLabel(p[labelKey], labelKey)} · ${formatCompact(p[metric])}`);
  const svg = charts.sparklineSvg(model, { titles, showZeroMarkers: state.period === 'today' });

  const summary = homeOverviewApi.activityStatsForPeriod({
    period: state.period,
    fixedSnapshot: fixed,
    daily: preview.daily,
    historySummary: preview.summary,
    todayKey: charts.localDayKey()
  });
  const rangeLabel = fixed?.status === 'ready' || state.period === 'allTime'
    ? t('trends.range.year')
    : state.period === 'month' ? t('trends.range.month') : t('trends.range.week');
  const first = trendShortLabel(finalPoints[0][labelKey], labelKey);
  const last = trendShortLabel(finalPoints[finalPoints.length - 1][labelKey], labelKey);
  const stats = [
    [t('trends.activeDays'), formatNumber(summary.activeDays)],
    [t('trends.currentStreak'), formatNumber(summary.currentStreak)],
    [t('trends.activeTime'), formatActiveDuration(summary.activeTimeMs)],
    [t('trends.peakDay'), formatCompact(summary.peakDayTokens)]
  ];
  const statsHtml = stats
    .map(([k, v]) => `<div class="trends-stat"><span class="trends-stat-v">${v}</span><span class="trends-stat-k">${k}</span></div>`)
    .join('');

  const next = document.createElement('div');
  next.innerHTML =
    `<div class="trends-cap"><span>${rangeLabel}</span><span class="trends-open-hint" aria-label="${t('trends.open')}">↗</span></div>`
    + `<div class="trends-spark" role="button" tabindex="0" aria-label="${t('trends.open')}">${svg}</div>`
    + `<div class="trends-axis"><span>${first}</span><span>${last}</span></div>`
    + `<div class="trends-stats">${statsHtml}</div>`;
  Array.from(next.querySelectorAll('.spark-bar')).forEach((bar, index) => {
    bar.dataset.key = String(finalPoints[index]?.[labelKey] || index);
    bar.dataset.motionKey = String(finalPoints[index]?.[labelKey] || index);
  });
  rendererDom.reconcileChildren(els.trendsPanel, [...next.childNodes]);
  bindTrendTooltip(els.trendsPanel.querySelector('.trends-spark'), model, finalPoints, labelKey, metric);
  const fromZero = state.animateChartsOnRender;
  animateTrendBarsFrom(previousBars, { fromZero });
  if (fromZero) state.animateChartsOnRender = false;
}

function viewLabelById(id) {
  const page = pluginPageOptions().find(page => page.id === id);
  if (page) return page.title;
  const view = VIEW_DISPLAY_OPTIONS.find((option) => option.id === id);
  return view ? viewLabel(view) : id;
}

function isSettingsPanelOpen() {
  return Boolean(els.settingsPanel && !els.settingsPanel.classList.contains('hidden'));
}

function isNativeWindowTransfer() {
  return globalThis[Symbol.for('token-monitor.window-view-state')]?.transferring === true;
}

function isRendererWindowHidden() {
  return document.hidden || !state.windowVisible;
}

function syncPluginLimitsDemand() {
  const surface = visibleStatsSurface();
  const home = state.breakdown === 'home' && !String(state.settings?.hiddenHomeModules || '').split(',').includes('limits');
  const bubble = surface === 'bubble' && (['limitsAllSessions', 'bars', 'barsSession', 'barsWeekly', 'barsAllSessions'].includes(state.settings?.floatingBubbleContent)
    || (state.settings?.floatingBubbleContent === 'custom' && trayLayoutApi.usesLimits(state.settings?.floatingBubbleCustomLayout)));
  void pluginBridge?.limitsDemand?.(((state.breakdown === 'limits' || home) && surface === 'main' && !isSettingsPanelOpen()) || bubble)?.catch(error => console.warn('[plugins] Limits demand failed:', error));
}

function visibleStatsSurface() {
  return statsRenderSchedulerApi.visibleStatsSurface(
    isRendererWindowHidden(),
    state.floatingBubble.collapsed
  );
}

function isSettingsSurfaceVisible() {
  return !isRendererWindowHidden()
    && !state.floatingBubble.collapsed
    && isSettingsPanelOpen();
}

function serviceStatusSurfaceVisible() {
  return visibleStatsSurface() === 'main'
    && state.breakdown === 'status';
}

function openHomeSettings() {
  if (!els.settingsPanel) return;
  hideHomeTrendTooltip();
  els.settingsPanel.classList.remove('hidden');
  els.shell.classList.add('settings-open');
  els.shell.style.transform = 'translateZ(0)';

  syncSettingsForm();
  ensureServiceStatusTicker();

}

function openTrendCollectionSettings() {
  if (!els.settingsPanel) return;
  if (!isSettingsPanelOpen()) openSettingsPanel();

}

function openSettingsPanel() {
  if (!els.settingsPanel) return;
  if (state.viewSwitcherOpen) setViewSwitcherOpen(false);
  hideHomeTrendTooltip();
  els.settingsPanel.classList.remove('hidden');
  els.shell.classList.add('settings-open');
  syncPluginLimitsDemand();

  syncSettingsForm();
  ensureServiceStatusTicker();

  els.shell.style.transform = 'translateZ(0)';
  requestAnimationFrame(() => { els.shell.style.transform = ''; });
}

function openViewFromTray(viewId) {
  if (!availableBreakdownIds().includes(viewId)) return;
  if (state.viewSwitcherOpen) setViewSwitcherOpen(false);

  els.settingsPanel?.classList.add('hidden');
  els.shell.classList.remove('settings-open');
  state.untrackedWithDataProbed = null;
  syncPluginLimitsDemand();
  state.openSession = null;
  // Navigating to the view already on screen changes no breakdown, so it never
  // repaints on its own — but the open session was just cleared above.
  if (!renderBreakdownChange(viewId, { allowHidden: true })) render();
  ensureServiceStatusTicker();
}

const HOME_HISTORY_MAX_RETRIES = 3;
const HOME_HISTORY_RETRY_MS = 4000;
const FIXED_PERIOD_HISTORY_MAX_RETRIES = 3;
const FIXED_PERIOD_HISTORY_RETRY_MS = 4000;

async function loadHomeHistory() {
  if (state.homeHistoryBusy || !window.tokenMonitor.getDashboardHistory) return;
  if (!homeOverviewApi.shouldFetchHomeHistory({
    requested: state.homeHistoryRequested,
    stats: state.stats,
    lastSignature: state.homeHistorySignature
  })) return;
  // The signature is recorded before the await on purpose: it stops a failed or empty
  // fetch from re-firing on the very next render (renderHome runs loadHomeHistory every
  // render), which is the #39 spin loop. A transient failure or a raced empty result is
  // recovered by the bounded timer-driven retry in the finally block instead, not by
  // render — so Home is not stranded on the 30-day preview until the history genuinely
  // changes, which for an account with history but no current activity might be never.
  const requestSignature = homeOverviewApi.homeHistorySignature(state.stats);
  const previewHadDays = homeOverviewApi.historyHasDays(state.stats?.historyPreview);
  if (state.homeHistoryRetrySignature !== requestSignature) {
    clearTimeout(state.homeHistoryRetryTimer);
    state.homeHistoryRetryTimer = null;
    state.homeHistoryRetrySignature = requestSignature;
    state.homeHistoryRetries = 0;
  }
  state.homeHistoryRequested = true;
  state.homeHistorySignature = requestSignature;
  state.homeHistoryBusy = true;
  let resolved = false;
  let fetchedHistory = null;
  try {
    // Only ever one fetch in flight (homeHistoryBusy), so the response is the freshest
    // history at invoke time and can be taken as-is — no older reply can land on top of
    // a newer one.
    fetchedHistory = await window.tokenMonitor.getDashboardHistory({ localOnly: true });
    resolved = true;
  } catch (error) {
    console.log(`[home] history failed: ${error.message}`);
  } finally {
    state.homeHistoryBusy = false;
    const outcome = homeOverviewApi.homeHistoryFetchOutcome({
      resolved,
      history: fetchedHistory,
      previewHasDays: previewHadDays
    });
    if (outcome.accepted) {
      state.homeHistory = fetchedHistory;
      state.homeHistoryLoadedSignature = requestSignature;
      state.homeHistoryRetries = 0;
      state.homeHistoryRetrySignature = '';
      clearTimeout(state.homeHistoryRetryTimer);
      state.homeHistoryRetryTimer = null;
    } else if (homeOverviewApi.shouldRetryHomeHistory({
      loadedDays: outcome.loadedDays,
      previewHasDays: previewHadDays,
      retries: state.homeHistoryRetries,
      maxRetries: HOME_HISTORY_MAX_RETRIES
    })) {
      state.homeHistoryRetries += 1;
      clearTimeout(state.homeHistoryRetryTimer);
      state.homeHistoryRetryTimer = setTimeout(() => {
        state.homeHistoryRetryTimer = null;
        // Stale display data is not proof that this signature loaded. Retry only
        // while the target is still current and no later request accepted it.
        if (state.homeHistoryLoadedSignature === requestSignature) return;
        if (homeOverviewApi.homeHistorySignature(state.stats) !== requestSignature) return;
        state.homeHistorySignature = '';
        void loadHomeHistory();
      }, HOME_HISTORY_RETRY_MS);
    }
    if (state.breakdown === 'home' || state.breakdown === 'subscriptions') render();
  }
}

function fixedPeriodTodayKey() {
  return fixedPeriodRangesApi.localDayKey();
}

function fixedPeriodHistorySignature() {
  const inventory = fixedPeriodRangesApi.deviceInventorySignature(state.stats?.devices || []);
  const revision = state.stats?.deviceHistoryRevision || state.stats?.historyRevision || '';
  return `${String(revision)}:${fixedPeriodTodayKey()}:${inventory}`;
}

function fixedPeriodHistoryInventoriesMatch(history) {
  return fixedPeriodRangesApi.deviceInventorySignature(history?.deviceHistories || [])
    === fixedPeriodRangesApi.deviceInventorySignature(state.stats?.devices || []);
}

function showFixedPeriod(snapshot) {
  if (snapshot?.status !== 'ready' || !state.stats?.periods) return;
  const current = state.stats.periods[state.period];
  if (current !== snapshot.period && state.stats.nativeRangeWindows?.[state.period]) {
    const replaced = replacedNativeRangePeriods.get(state.stats) || {};
    if (!replaced[state.period]) replacedNativeRangePeriods.set(state.stats, { ...replaced, [state.period]: current });
  }
  state.stats.periods[state.period] = snapshot.period;
}

function currentNativeRangeSnapshot(period = state.period) {
  return fixedPeriodRangesApi.nativeRangeSnapshot(period, statsWithNativeRangePeriods(state.stats), {
    todayKey: fixedPeriodTodayKey(),
    locale: currentCalendarLocale()
  });
}

function canRenderNativeDevices() {
  return state.breakdown === 'device' && Boolean(currentNativeRangeSnapshot());
}

function syncedFixedPeriodKey(period = state.period) {
  const stats = state.stats;
  const revisionMap = stats?.fixedRangeRevisions || {};
  const revisions = Object.entries(revisionMap).sort();
  if (state.settings?.hubMode === 'local' || (!revisions.length && !stats?.localFixedRangeRevision) || !stats?.snapshot) return '';
  if (!fixedPeriodRangesApi.isDerived(period)) {
    if (!needsPagedSessions()) return '';
    const canReadPages = stats.devices?.some(device => device.sessionDetailsOmitted?.[state.period] > 0
      && device.periodWindows?.today?.key && Object.hasOwn(revisionMap, device.deviceId) && revisionMap[device.deviceId]);
    if (!canReadPages) return '';
  }
  // A fallback device can update live Today without a range or History revision.
  const deviceObservations = (stats.devices || []).map(device => [
    device.deviceId, device.updatedAt, fixedPeriodRangesApi.deviceDayState(device)?.currentKey || ''
  ]);
  return JSON.stringify([
    syncedFixedPeriodScope(), period, deviceObservations, revisions, stats.localFixedRangeRevision, stats.deviceHistoryRevision
  ]);
}

function syncedFixedPeriodScope() {
  const settings = state.settings;
  return JSON.stringify([
    state.stats?.snapshot?.source, settings?.hubMode, settings?.deviceId, currentCalendarLocale(), fixedPeriodTodayKey(),
    settings?.syncWeekStartsOn, settings?.historyEnabled, settings?.projectsEnabled, settings?.sessionTitlesEnabled,
    settings?.modelAliases, settings?.modelAliasGrouping, settings?.antigravityAccountAliases,
    (state.stats?.devices || []).map(device => [device.deviceId, device.projectsEnabled, device.trackedClients,
      device.periodWindows?.timeZone, fixedPeriodRangesApi.deviceDayState(device)?.currentKey])
  ]);
}

function readSyncedFixedPeriod(period, key) {
  const { id, source } = state.stats.snapshot;
  if (!fixedPeriodRangesApi.isDerived(period)) return window.tokenMonitor.getSyncedFixedPeriod(id, source, period);
  const scope = syncedFixedPeriodScope();
  const cache = state.syncedFixedPeriodCache;
  const previous = cache.get(period);
  if (previous?.scope === scope && previous.key === key && previous.promise) return previous.promise;
  if (previous?.scope === scope && previous.snapshotKey === key) return Promise.resolve(previous.snapshot);
  const revisions = state.stats.fixedRangeRevisions || {};
  let snapshot = previous?.scope === scope ? previous.snapshot : null;
  if (snapshot && (Object.keys(previous.revisions).length !== Object.keys(revisions).length
    || Object.entries(previous.revisions).some(([id, revision]) => revisions[id] !== revision))) {
    snapshot = retainVerifiedFixedRangeTitles(snapshot, previous.revisions, revisions);
  }
  const entry = { scope, key, revisions, snapshot, promise: null };
  cache.set(period, entry);
  entry.promise = window.tokenMonitor.getSyncedFixedPeriod(id, source, period).then(result => {
    if (cache.get(period) !== entry || syncedFixedPeriodKey(period) !== key) return null;
    if (result?.detailsAvailable) {
      entry.snapshot = result;
      entry.snapshotKey = key;
    } else if (result?.status === 'ready') {
      entry.snapshot = null;
    }
    return result;
  }).finally(() => { entry.promise = null; });
  return entry.promise;
}

function retainVerifiedFixedRangeTitles(snapshot, previous, current) {
  const stats = state.stats;
  const localId = state.settings?.deviceId;
  const sessions = snapshot.period.sessions;
  const uncertain = Object.fromEntries(Object.entries(sessions || {}).filter(([key, row]) => {
    const id = row.sourceDevice?.deviceId;
    // A local scan owns its own titles. Remote titles are confirmed by the
    // same accepted range revision or by an inline row from the same device.
    if (id && id === localId && stats.localFixedRangeRevision) return false;
    if (id && Object.hasOwn(previous, id) && previous[id] === current[id]) return false;
    return !id || !['today', 'month'].some(name => {
      const inline = stats.periods?.[name]?.sessions?.[key];
      return inline?.sourceDevice?.deviceId === id && inline.title && inline.title === row.title;
    });
  }));
  const redacted = window.TokenMonitorSessionTitleDisplay.withoutSessionTitles(uncertain);
  if (redacted === uncertain) return snapshot;
  return { ...snapshot, period: { ...snapshot.period, sessions: { ...sessions, ...redacted } } };
}

function warmSyncedFixedPeriod() {
  if (!['session', 'project'].includes(state.breakdown) || !window.tokenMonitor.getSyncedFixedPeriod
    || state.settings?.hubMode === 'local' || !state.stats?.snapshot || isRendererWindowHidden()
    || visibleStatsSurface() !== 'main' || state.syncedFixedPeriodWarmup || state.syncedFixedPeriod?.pending) return;
  const scope = syncedFixedPeriodScope();
  const period = shownPeriodOrder().find(candidate => {
    if (candidate === state.period || !fixedPeriodRangesApi.isDerived(candidate)) return false;
    const cached = state.syncedFixedPeriodCache.get(candidate);
    return cached?.scope !== scope || (!cached.snapshot && cached.key !== syncedFixedPeriodKey(candidate));
  });
  const key = period && syncedFixedPeriodKey(period);
  if (!key) return;
  const request = readSyncedFixedPeriod(period, key);
  state.syncedFixedPeriodWarmup = request;
  const finish = () => {
    state.syncedFixedPeriodWarmup = null;
    warmSyncedFixedPeriod();
  };
  void request.then(finish, finish);
}

function needsPagedSessions() {
  return state.breakdown === 'session' && (state.period === 'today' || state.period === 'month')
    && state.stats?.sessionDetailsOmitted?.[state.period] > 0;
}

function syncedSessionPeriod() {
  if (!needsPagedSessions()) return null;
  const request = state.syncedFixedPeriod;
  return request?.key === syncedFixedPeriodKey() ? request.snapshot : null;
}

function sessionBreakdownIncomplete() {
  return sessionRowsApi.sessionBreakdownIncomplete(state.stats, state.period) && !syncedSessionPeriod()?.detailsAvailable;
}

function pagedSessionsPending() {
  const key = needsPagedSessions() && syncedFixedPeriodKey();
  if (!key || !window.tokenMonitor.getSyncedFixedPeriod) return false;
  const request = state.syncedFixedPeriod;
  return request?.key !== key || request.pending || Number.isFinite(request.retryAt);
}

function requestSyncedFixedPeriod() {
  const key = syncedFixedPeriodKey();
  if (!key || !window.tokenMonitor.getSyncedFixedPeriod) return;
  const previous = state.syncedFixedPeriod;
  if (previous?.key === key && (previous.pending || Date.now() < previous.retryAt)) return;
  clearTimeout(previous?.retryTimer);
  const sameKey = previous?.key === key;
  const request = {
    key, pending: true, snapshot: sameKey ? previous.snapshot : null,
    retries: sameKey ? previous.retries : 0
  };
  state.syncedFixedPeriod = request;
  const finish = (snapshot) => {
    if (state.syncedFixedPeriod !== request) return;
    if (key !== syncedFixedPeriodKey()) {
      state.syncedFixedPeriod = null;
      return;
    }
    request.snapshot = snapshot;
    request.pending = false;
    // Pages can arrive late, and a transient transport failure can also leave
    // the selected revision without details until the next read.
    const canRetry = !snapshot?.detailsAvailable && request.retries < FIXED_PERIOD_HISTORY_MAX_RETRIES;
    request.retryAt = canRetry ? Date.now() + FIXED_PERIOD_HISTORY_RETRY_MS : Infinity;
    if (canRetry) {
      request.retryTimer = setTimeout(() => {
        if (state.syncedFixedPeriod !== request || key !== syncedFixedPeriodKey()) return;
        request.retries += 1;
        request.retryAt = 0;
        requestSyncedFixedPeriod();
      }, FIXED_PERIOD_HISTORY_RETRY_MS);
    }
    state.sessionRowsCache = null;
    statsRenderScheduler.request();
  };
  void readSyncedFixedPeriod(state.period, key)
    .then(finish, () => finish(null));
}

function buildFixedPeriodSnapshot() {
  if (!fixedPeriodRangesApi.isDerived(state.period)) return { status: 'native', period: null };
  const key = syncedFixedPeriodKey();
  const request = state.syncedFixedPeriod?.key === key ? state.syncedFixedPeriod : null;
  const cached = state.syncedFixedPeriodCache?.get(state.period);
  if (key && cached?.publicationTimer != null) {
    clearTimeout(cached.publicationTimer);
    cached.publicationTimer = null;
  }
  const usableCache = cached?.snapshot && cached.scope === syncedFixedPeriodScope();
  let synced = request?.snapshot;
  if (!synced && usableCache) {
    if (!key) {
      // Usage can arrive before its detail pages. Give publication one retry
      // interval while retaining the same range and checking title consent.
      const period = state.period;
      cached.publicationTimer ??= setTimeout(() => {
        if (state.syncedFixedPeriodCache.get(period) !== cached) return;
        cached.publicationTimer = null;
        if (syncedFixedPeriodKey(period)) return;
        const active = state.syncedFixedPeriod;
        if (active && (active.key === cached.key || active.key === cached.snapshotKey)) {
          clearTimeout(active.retryTimer);
          state.syncedFixedPeriod = null;
        }
        cached.snapshot = null;
        cached.snapshotKey = null;
        if (state.period === period) statsRenderScheduler.request();
      }, FIXED_PERIOD_HISTORY_RETRY_MS);
      synced = retainVerifiedFixedRangeTitles(cached.snapshot, cached.revisions, {});
    } else if (cached.snapshotKey === key || request?.pending || Number.isFinite(request?.retryAt)) {
      synced = cached.snapshot;
    }
  }
  if (synced) {
    const history = state.settings?.historyEnabled !== false && !state.fixedPeriodHistoryFailed
      ? buildFixedPeriodSourcesSnapshot() : null;
    return { ...synced, synchronized: true, daily: history?.daily, summary: history?.summary };
  }
  const native = currentNativeRangeSnapshot();
  if (native) {
    // While History refreshes, the last snapshot for this range still holds
    // its Trends summary and device rows.
    const history = state.settings?.historyEnabled === false || !state.fixedPeriodHistoryRequested || state.fixedPeriodHistoryFailed
      ? null
      : state.fixedPeriodHistoryBusy
        ? fixedPeriodRangesApi.readySnapshotForSelection(state.fixedPeriodSnapshot, state.period)
        : buildFixedPeriodSourcesSnapshot();
    return {
      ...fixedPeriodRangesApi.nativeRangeWithHistory(native, history, state.settings?.deviceId),
      antigravityAccounts: state.stats?.antigravityAccounts
    };
  }
  if (state.settings?.historyEnabled === false) {
    return { status: 'unavailable', reason: 'historyDisabled', period: null };
  }
  if (!state.fixedPeriodHistoryRequested) {
    return { status: 'loading', reason: 'loading', period: null };
  }
  if (state.fixedPeriodHistoryBusy) {
    const ready = fixedPeriodRangesApi.readySnapshotForSelection(
      state.fixedPeriodSnapshot,
      state.period
    );
    return ready && !ready.synchronized
      ? ready
      : { status: 'loading', reason: 'loading', period: null };
  }
  if (state.fixedPeriodHistoryFailed) {
    return { status: 'unavailable', reason: 'historyUnavailable', period: null };
  }
  return buildFixedPeriodSourcesSnapshot();
}

async function performFixedPeriodHistoryLoad({ force = false, signature = fixedPeriodHistorySignature() } = {}) {
  if (!window.tokenMonitor.getDashboardHistory) return false;
  if (!force && state.fixedPeriodHistoryRequested && state.fixedPeriodHistorySignature === signature) return false;
  if (state.fixedPeriodHistoryRetrySignature !== signature) {
    clearTimeout(state.fixedPeriodHistoryRetryTimer);
    state.fixedPeriodHistoryRetryTimer = null;
    state.fixedPeriodHistoryRetrySignature = signature;
    state.fixedPeriodHistoryRetries = 0;
  }
  state.fixedPeriodHistoryRequested = true;
  state.fixedPeriodHistoryBusy = true;
  state.fixedPeriodHistoryFailed = false;
  state.fixedPeriodHistorySignature = signature;
  if (state.fixedPeriodSnapshot?.status !== 'ready') {
    state.fixedPeriodSnapshot = { status: 'loading', reason: 'loading', period: null };
  }
  let fetchedHistory = null;
  let failed = false;
  try {
    fetchedHistory = await window.tokenMonitor.getDashboardHistory({ includeDevices: true });
  } catch (error) {
    console.log(`[period] history failed: ${error.message}`);
    failed = true;
  } finally {
    state.fixedPeriodHistoryBusy = false;
    const requestIsCurrent = fixedPeriodHistorySignature() === signature;
    if (requestIsCurrent) {
      state.fixedPeriodHistoryFailed = failed;
      state.fixedPeriodHistory = failed ? null : fetchedHistory;
      const inventoryMatches = !failed && fixedPeriodHistoryInventoriesMatch(fetchedHistory);
      if (inventoryMatches) {
        state.fixedPeriodHistoryRetries = 0;
        state.fixedPeriodHistoryRetrySignature = '';
        clearTimeout(state.fixedPeriodHistoryRetryTimer);
        state.fixedPeriodHistoryRetryTimer = null;
      } else if (fixedPeriodRangesApi.shouldRetryFixedPeriodHistory({
        signature,
        currentSignature: fixedPeriodHistorySignature(),
        retries: state.fixedPeriodHistoryRetries,
        maxRetries: FIXED_PERIOD_HISTORY_MAX_RETRIES,
        failed,
        inventoryMatches
      })) {
        state.fixedPeriodHistoryRetries += 1;
        clearTimeout(state.fixedPeriodHistoryRetryTimer);
        state.fixedPeriodHistoryRetryTimer = setTimeout(() => {
          state.fixedPeriodHistoryRetryTimer = null;
          if (fixedPeriodHistorySignature() !== signature) return;
          if (!state.fixedPeriodHistoryFailed
            && fixedPeriodHistoryInventoriesMatch(state.fixedPeriodHistory)) return;
          void loadFixedPeriodHistory({ force: true });
        }, FIXED_PERIOD_HISTORY_RETRY_MS);
      }
      state.fixedPeriodSnapshot = buildFixedPeriodSnapshot();
      showFixedPeriod(state.fixedPeriodSnapshot);
    }
  }
  return true;
}

function fixedPeriodHistoryCoordinator() {
  if (!state.fixedPeriodHistoryCoordinator) {
    state.fixedPeriodHistoryCoordinator = fixedPeriodRangesApi.createLatestRequestCoordinator({
      signature: fixedPeriodHistorySignature,
      load: performFixedPeriodHistoryLoad,
      onSettled: ({ render: shouldRender }) => {
        if (shouldRender && fixedPeriodRangesApi.isDerived(state.period)) {
          statsRenderScheduler.request();
        }
      }
    });
  }
  return state.fixedPeriodHistoryCoordinator;
}

function loadFixedPeriodHistory(options = {}) {
  const promise = fixedPeriodHistoryCoordinator().request(options);
  state.fixedPeriodHistoryPromise = promise;
  const clearPromise = () => {
    if (state.fixedPeriodHistoryPromise === promise) state.fixedPeriodHistoryPromise = null;
  };
  void promise.then(clearPromise, clearPromise);
  return promise;
}

function resetFixedPeriodHistoryRetryBudget() {
  clearTimeout(state.fixedPeriodHistoryRetryTimer);
  state.fixedPeriodHistoryRetryTimer = null;
  state.fixedPeriodHistoryRetrySignature = '';
  state.fixedPeriodHistoryRetries = 0;
}

function fixedPeriodHistoryNeedsWarmup({ force = false } = {}) {
  return fixedPeriodRangesApi.shouldWarmFixedPeriodHistory({
    hasStats: Boolean(state.stats),
    historyEnabled: state.settings?.historyEnabled !== false,
    apiAvailable: Boolean(window.tokenMonitor.getDashboardHistory),
    active: fixedPeriodHistoryCoordinator().active(),
    force,
    requested: state.fixedPeriodHistoryRequested,
    loadedSignature: state.fixedPeriodHistorySignature,
    currentSignature: fixedPeriodHistorySignature()
  });
}

async function warmFixedPeriodHistory(options = {}) {
  const explicitRecovery = options.force === true
    || (options.retryFailed === true && state.fixedPeriodHistoryRequested && !state.fixedPeriodHistoryBusy
      && (state.fixedPeriodHistoryFailed || !fixedPeriodHistoryInventoriesMatch(state.fixedPeriodHistory)));
  if (!fixedPeriodHistoryNeedsWarmup({ force: explicitRecovery })) return false;
  if (explicitRecovery) resetFixedPeriodHistoryRetryBudget();
  await loadFixedPeriodHistory({
    force: explicitRecovery,
    renderOnComplete: options.renderOnComplete === true
  });
  return true;
}

function fixedPeriodMessageKey(snapshot, breakdown = '') {
  if (state.syncedFixedPeriod?.pending && state.syncedFixedPeriod.key === syncedFixedPeriodKey()
    && (snapshot?.status !== 'ready' || breakdown === 'session' || breakdown === 'project')) {
    return breakdown === 'session' ? 'periodRange.sessionLoading'
      : breakdown === 'project' ? 'periodRange.projectLoading' : 'periodRange.loading';
  }
  if (state.stats?.nativeRangesPending && (breakdown === 'session' || breakdown === 'project')) {
    return breakdown === 'session' ? 'periodRange.sessionLoading' : 'periodRange.projectLoading';
  }
  if (snapshot?.status === 'loading') return 'periodRange.loading';
  if (breakdown === 'session') return 'periodRange.sessionUnavailable';
  if (breakdown === 'project') return 'periodRange.projectUnavailable';
  if (snapshot?.reason === 'historyDisabled') return 'periodRange.historyDisabled';
  return 'periodRange.historyUnavailable';
}

const PERIOD_LOADING_KEYS = new Set(['periodRange.loading', 'periodRange.sessionLoading', 'periodRange.projectLoading']);
// Limits reads nothing from the selected range.
const PERIOD_INDEPENDENT_VIEWS = new Set(['limits']);
function hidePeriodContentForMessage(message) {
  hideHomeTrendTooltip();
  els.fixedPeriodMessage.textContent = message;
  els.fixedPeriodMessage.classList.remove('hidden');
  els.homePanel.classList.add('hidden');
  els.breakdown.classList.add('hidden');
  els.serviceStatusPanel?.classList.add('hidden');
  els.limitsPanel.classList.add('hidden');
  els.trendsPanel?.classList.add('hidden');
  els.subscriptionsPanel?.classList.add('hidden');
  els.sessionDetail.classList.add('hidden');
  els.sessionDetailHead.classList.add('hidden');
  els.sessionSearchHost?.classList.add('hidden');
  renderSessionPager(null);
}

function periodMenuButtons() {
  return Array.from(els.monthPeriodMenu?.querySelectorAll('[data-fixed-period]') || []);
}

function focusPeriodMenuButton(index) {
  const buttons = periodMenuButtons();
  if (!buttons.length) return;
  const target = buttons[Math.max(0, Math.min(buttons.length - 1, Number(index) || 0))];
  for (const button of buttons) button.tabIndex = button === target ? 0 : -1;
  target?.focus();
}

function setPeriodMenuOpen(open, { restoreFocus = false, focus = '' } = {}) {
  state.periodMenuOpen = Boolean(open);
  els.monthPeriodMenu?.closest('.titlebar')?.classList.toggle('period-menu-open', state.periodMenuOpen);
  els.monthPeriodMenu?.classList.toggle('hidden', !state.periodMenuOpen);
  if (state.periodMenuOpen) els.monthPeriodMenu?.showPopover();
  else els.monthPeriodMenu?.hidePopover();
  els.monthPeriodTab?.setAttribute('aria-expanded', String(state.periodMenuOpen));
  for (const button of periodMenuButtons()) {
    button.tabIndex = state.periodMenuOpen && button.classList.contains('is-current') ? 0 : -1;
  }
  if (state.periodMenuOpen && focus) {
    const buttons = periodMenuButtons();
    const current = Math.max(0, buttons.findIndex((button) => button.classList.contains('is-current')));
    focusPeriodMenuButton(focus === 'first' ? 0 : focus === 'last' ? buttons.length - 1 : current);
  }
  if (!state.periodMenuOpen && restoreFocus) els.monthPeriodTab?.focus();
}

function legacyMiddlePeriod() {
  return fixedPeriodRangesApi.slotForSelection(state.period) === 'month'
    ? fixedPeriodRangesApi.normalizeMonthMode(state.period)
    : fixedPeriodRangesApi.normalizeMonthMode(state.settings?.periodMonthMode);
}

function syncPeriodMenu() {
  const mode = legacyMiddlePeriod();
  for (const button of periodMenuButtons()) {
    const active = button.dataset.fixedPeriod === mode;
    button.classList.toggle('is-current', active);
    button.setAttribute('aria-checked', String(active));
    if (active) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
    button.tabIndex = state.periodMenuOpen && active ? 0 : -1;
  }
}

// Built-in Home modules plus the plugin views the user has placed on Home.
// Only placed views count as known: an active plugin's other views must not be
// appended to the order the way a newly shipped built-in module would be.
function homeModuleOptions() {
  const placed = new Set(String(state.settings?.homeModuleOrder || '').split(',').map((id) => id.trim().toLowerCase()));
  const extra = [];
  for (const plugin of state.pluginCatalog?.plugins || []) {
    if (plugin.status !== 'active') continue;
    for (const view of plugin.views || []) {
      const id = pluginPlacementsApi.homeToken(view.ref);
      if (!view.surfaces.includes('home') || !placed.has(id)) continue;
      extra.push({ id, label: view.title, ref: view.ref, pluginName: plugin.name, icon: view.icon });
    }
  }
  return [...HOME_MODULE_OPTIONS, ...extra];
}

function homeModuleIds() {
  const hidden = hiddenHomeModuleSet();
  return homeModulePreferencesApi
    .orderedHomeModules(homeModuleOptions(), state.settings?.homeModuleOrder)
    .map((module) => module.id)
    .filter((id) => !hidden.has(id));
}

function nextBreakdown(value) {
  const order = visibleBreakdownOrder();
  if (order.length === 0) return 'home';
  const index = order.indexOf(value);
  return order[(index + 1) % order.length] || order[0];
}

function viewSwitcherIcon(id) {
  const page = pluginPageOptions().find(page => page.id === id);
  if (page) return window.TokenMonitorPluginViews.navigationIcon(document, page, 14);
  const icon = document.createElement('span');
  icon.className = `view-switcher-icon ${VIEW_ICON_CLASSES[id] || (pluginPlacementsApi.isHomeToken(id) ? 'view-icon-plugin' : 'view-icon-home')}`;
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

function clearViewSwitcherLongPress() {
  if (viewSwitcherLongPressTimer) clearTimeout(viewSwitcherLongPressTimer);
  viewSwitcherLongPressTimer = null;
}

function clearViewSwitcherHoverClose() {
  if (viewSwitcherHoverCloseTimer) clearTimeout(viewSwitcherHoverCloseTimer);
  viewSwitcherHoverCloseTimer = null;
}

function scheduleViewSwitcherHoverClose() {
  clearViewSwitcherHoverClose();
  viewSwitcherHoverCloseTimer = setTimeout(() => {
    viewSwitcherHoverCloseTimer = null;
    if (state.viewSwitcherOpen) setViewSwitcherOpen(false);
  }, VIEW_SWITCHER_HOVER_CLOSE_MS);
}

function updateViewSwitcherOpenState({ focusMenu = false, focusDisclosure = false } = {}) {
  if (!els.viewSwitcher) return false;
  const menu = els.viewSwitcher.querySelector('#viewSwitcherMenu');
  const disclosure = els.viewSwitcher.querySelector('.view-switcher-disclosure');
  if (!menu || !disclosure) return false;
  const wasOpen = menu.matches(':popover-open');

  els.viewSwitcher.classList.toggle('is-open', state.viewSwitcherOpen);
  els.viewSwitcher.classList.toggle('has-opened', state.viewSwitcherHasOpened);
  disclosure.setAttribute('aria-expanded', String(state.viewSwitcherOpen));
  menu.classList.toggle('hidden', !state.viewSwitcherOpen);
  if (state.viewSwitcherOpen !== wasOpen) {
    if (state.viewSwitcherOpen) menu.showPopover();
    else menu.hidePopover();
  }
  menu.setAttribute('aria-hidden', String(!state.viewSwitcherOpen));
  for (const item of menu.querySelectorAll('.view-switcher-menu-item')) {
    item.tabIndex = state.viewSwitcherOpen && item.classList.contains('is-current') ? 0 : -1;
  }
  if (state.viewSwitcherOpen && (!wasOpen || focusMenu)) requestAnimationFrame(() => menu.querySelector('.is-current')?.scrollIntoView({ block: 'nearest' }));
  if (focusMenu) requestAnimationFrame(() => menu.querySelector('.is-current')?.focus());
  if (focusDisclosure) requestAnimationFrame(() => disclosure.focus());
  if (visibleStatsSurface() === 'main' && !isSettingsPanelOpen() && !isRendererWindowHidden() && !state.floatingBubble.collapsed) {
    pluginContent?.render('main.navigation.content', els.viewSwitcher, { surface: 'page', navigate: openViewFromTray });
  }
  return true;
}

function setViewSwitcherOpen(open, { focusMenu = false, focusDisclosure = false } = {}) {
  const nextOpen = Boolean(open);
  if (state.viewSwitcherOpen === nextOpen && !focusMenu && !focusDisclosure) return;
  if (nextOpen) state.viewSwitcherHasOpened = true;
  state.viewSwitcherOpen = nextOpen;
  if (updateViewSwitcherOpenState({ focusMenu, focusDisclosure })) return;
  renderViewSwitcher({ focusMenu, focusDisclosure });
}

function renderViewSwitcher({ focusMenu = false, focusDisclosure = false } = {}) {
  if (!els.viewSwitcher) return;
  const order = visibleBreakdownOrder();
  const currentId = order.includes(state.breakdown) ? state.breakdown : (order[0] || 'home');
  const currentLabel = viewLabelById(currentId);
  const nextId = nextBreakdown(currentId);
  const nextLabel = viewLabelById(nextId);
  const hasDashboardLauncher = typeof window !== 'undefined' && typeof window.tokenMonitor?.openDashboard === 'function';
  const renderKey = JSON.stringify([currentId, order.map(id => [id, viewLabelById(id)]),
    pluginPageOptions().map(page => [page.id, page.icon, page.identityIcon]),
    t('views.switcher.choose'), t('views.switcher.next', { view: nextLabel }),
    hasDashboardLauncher ? t('dashboard.menuLabel') : '']);
  // Usage pushes repaint the page without changing navigation. Keep the same
  // popover/rows so hover, focus, scroll and its entry animation survive them.
  if (renderKey === viewSwitcherRenderKey && updateViewSwitcherOpenState({ focusMenu, focusDisclosure })) return;

  const current = document.createElement('button');
  current.type = 'button';
  current.className = 'view-switcher-current';
  current.setAttribute('aria-label', t('views.switcher.next', { view: nextLabel }));
  current.append(viewSwitcherIcon(currentId));
  const label = document.createElement('span');
  label.className = 'view-switcher-label';
  label.textContent = currentLabel;
  current.append(label);
  current.addEventListener('click', () => {
    if (viewSwitcherLongPressTriggered) {
      viewSwitcherLongPressTriggered = false;
      return;
    }
    state.viewSwitcherOpen = false;
    updateViewSwitcherOpenState();
    renderBreakdownChange(nextBreakdown(state.breakdown));
  });
  current.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    clearViewSwitcherLongPress();
    viewSwitcherLongPressTriggered = false;
    viewSwitcherLongPressTimer = setTimeout(() => {
      viewSwitcherLongPressTimer = null;
      viewSwitcherLongPressTriggered = true;
      setViewSwitcherOpen(true, { focusMenu: true });
    }, VIEW_SWITCHER_LONG_PRESS_MS);
  });
  current.addEventListener('pointerleave', clearViewSwitcherLongPress);
  current.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    clearViewSwitcherLongPress();
    setViewSwitcherOpen(true, { focusMenu: true });
  });

  const disclosure = document.createElement('button');
  disclosure.type = 'button';
  disclosure.className = 'view-switcher-disclosure';
  disclosure.setAttribute('aria-label', t('views.switcher.choose'));
  disclosure.setAttribute('aria-haspopup', 'menu');
  disclosure.setAttribute('aria-controls', 'viewSwitcherMenu');
  disclosure.setAttribute('aria-expanded', String(state.viewSwitcherOpen));
  disclosure.addEventListener('pointerenter', (event) => {
    if (event.pointerType && event.pointerType !== 'mouse') return;
    clearViewSwitcherHoverClose();
    if (!state.viewSwitcherOpen) setViewSwitcherOpen(true);
  });
  disclosure.addEventListener('click', (event) => {
    if (event.detail > 0 && state.viewSwitcherOpen) return;
    const open = !state.viewSwitcherOpen;
    setViewSwitcherOpen(open, { focusMenu: open });
  });

  const menu = document.createElement('div');
  menu.id = 'viewSwitcherMenu';
  menu.setAttribute('popover', 'manual');
  menu.className = `view-switcher-menu${state.viewSwitcherOpen ? '' : ' hidden'}`;
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', t('views.switcher.choose'));
  menu.setAttribute('aria-hidden', String(!state.viewSwitcherOpen));
  for (const id of order) {
    const item = document.createElement('button');
    const active = id === currentId;
    item.type = 'button';
    item.className = `view-switcher-menu-item${active ? ' is-current' : ''}`;
    item.dataset.view = id;
    item.setAttribute('role', 'menuitemradio');
    item.setAttribute('aria-checked', String(active));
    if (active) item.setAttribute('aria-current', 'page');
    item.tabIndex = state.viewSwitcherOpen ? (active ? 0 : -1) : -1;
    item.append(viewSwitcherIcon(id));
    const itemLabel = document.createElement('span');
    itemLabel.className = 'view-switcher-menu-label';
    itemLabel.textContent = viewLabelById(id);
    item.append(itemLabel);
    item.addEventListener('click', () => {
      state.viewSwitcherOpen = false;
      updateViewSwitcherOpenState();
      if (id === state.breakdown) renderViewSwitcher({ focusDisclosure: true });
      else renderBreakdownChange(id);
    });
    menu.append(item);
  }
  if (hasDashboardLauncher) {
    const separator = document.createElement('div');
    separator.className = 'view-switcher-menu-separator';
    separator.setAttribute('role', 'separator');
    menu.append(separator);

    const dashItem = document.createElement('button');
    dashItem.type = 'button';
    dashItem.className = 'view-switcher-menu-item view-switcher-menu-action';
    dashItem.dataset.action = 'open-dashboard';
    dashItem.setAttribute('role', 'menuitem');
    dashItem.tabIndex = -1;
    const dashExt = document.createElement('span');
    dashExt.className = 'view-switcher-icon view-switcher-menu-ext';
    dashExt.setAttribute('aria-hidden', 'true');
    const dashLabel = document.createElement('span');
    dashLabel.className = 'view-switcher-menu-label';
    dashLabel.textContent = t('dashboard.menuLabel');
    dashItem.append(dashExt, dashLabel);
    dashItem.addEventListener('click', () => {
      state.viewSwitcherOpen = false;
      updateViewSwitcherOpenState();
      window.tokenMonitor.openDashboard();
    });
    menu.append(dashItem);
  }
  menu.addEventListener('keydown', (event) => {
    const items = Array.from(menu.querySelectorAll('.view-switcher-menu-item'));
    if (event.key === 'Escape') {
      event.preventDefault();
      setViewSwitcherOpen(false, { focusDisclosure: true });
      return;
    }
    const direction = event.key === 'ArrowDown' || event.key === 'ArrowRight'
      ? 1
      : (event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0);
    if (!direction && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    const currentIndex = Math.max(0, items.indexOf(document.activeElement));
    const nextIndex = event.key === 'Home'
      ? 0
      : (event.key === 'End' ? items.length - 1 : (currentIndex + direction + items.length) % items.length);
    items[nextIndex]?.focus();
  });

  els.viewSwitcher.classList.toggle('is-open', state.viewSwitcherOpen);
  els.viewSwitcher.classList.toggle('has-opened', state.viewSwitcherHasOpened);
  els.viewSwitcher.replaceChildren(current, disclosure, menu);
  viewSwitcherRenderKey = renderKey;
  if (state.viewSwitcherOpen) menu.showPopover();
  if (state.viewSwitcherOpen) requestAnimationFrame(() => menu.querySelector('.is-current')?.scrollIntoView({ block: 'nearest' }));
  if (focusMenu) requestAnimationFrame(() => menu.querySelector('.is-current')?.focus());
  if (focusDisclosure) requestAnimationFrame(() => disclosure.focus());
  if (visibleStatsSurface() === 'main' && !isSettingsPanelOpen() && !isRendererWindowHidden() && !state.floatingBubble.collapsed) {
    pluginContent?.render('main.navigation.content', els.viewSwitcher, { surface: 'page', navigate: openViewFromTray });
  }
}

function homeModuleShell(kind, title, viewId, meta = '') {
  const module = document.createElement('section');
  module.className = `home-module home-module-${kind}`;
  // The meta (the Limits mode) is part of what the module's numbers mean.
  module.setAttribute('aria-label', meta ? `${title}: ${meta}` : title);
  // Plugin modules have no detail view to jump to.
  if (viewId) {
    module.tabIndex = 0;
    module.setAttribute('role', 'button');
    module.addEventListener('click', (event) => {
      if (event.target.closest('.home-activity-scroll')) return;
      renderBreakdownChange(viewId, { fromHome: true });
    });
    module.addEventListener('keydown', (event) => {
      if (event.target !== module) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      renderBreakdownChange(viewId, { fromHome: true });
    });
  }
  const head = document.createElement('div');
  head.className = 'home-module-head';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'home-module-title-wrap';
  const label = document.createElement('span');
  label.className = 'home-module-label';
  label.textContent = title;
  titleWrap.append(label);
  const end = document.createElement('div');
  end.className = 'home-module-head-end';
  if (meta) {
    const metaText = document.createElement('span');
    metaText.className = 'home-module-meta';
    metaText.textContent = meta;
    end.append(metaText);
  }
  if (viewId) {
    const icon = document.createElement('span');
    icon.className = `home-module-jump ${VIEW_ICON_CLASSES[viewId] || ''}`;
    icon.setAttribute('aria-hidden', 'true');
    end.append(icon);
  }
  head.append(titleWrap, end);
  const body = document.createElement('div');
  body.className = 'home-module-body';
  module.append(head, body);
  return { module, body };
}

function homeLimitRows(allWindows = false) {
  const enabled = enabledLimitProviderSet();
  const providerOrder = state.settings?.homeLimitProviderOrder || state.settings?.limitProviderOrder;
  const providerOptions = limitProviderOrderApi.orderedLimitProviders(desktopLimitProviders(), providerOrder);
  const hasConfiguredOrder = Boolean(state.settings?.homeLimitProviderOrder);
  const isWindowHidden = (providerId, window) => limitUsageItemsApi.isLimitWindowHidden(
    state.settings?.limitProviderHiddenItems, providerId, window
  );
  // The row layout lists every window the user still shows; the classic Text /
  // Progress bars layouts keep their compact pick of at most two per account.
  // Hidden rows go first either way, so each pick sees only the shown ones.
  const compact = !allWindows && homeModulePreferencesApi.resolveHomeLimitDisplayMode(state.settings?.homeLimitDisplayMode) !== 'rows';
  return homeOverviewApi.homeLimitAccountsForProviders({
    providers: limitWindowsView.collapseWorkbuddyAccounts(desktopLimitRecords()).map((provider) => {
      // An install still carrying the retired `showCodexAdditionalLimits: false`
      // (its migration could not save) keeps the extra pools off Home too.
      const legacyHidden = (window) => provider.provider === 'codex' && window?.additional === true
        && state.settings?.showCodexAdditionalLimits === false;
      const shown = (provider.windows || []).filter((window) => !isWindowHidden(provider.provider, window) && !legacyHidden(window));
      return {
        ...provider,
        // The reset count follows the card's "Resets" usage item.
        resetCredits: limitUsageItemsApi.hiddenUsageItemSet(state.settings?.limitProviderHiddenItems, provider.provider).has('resets')
          ? null
          : provider.resetCredits,
        windows: allWindows && provider.provider !== 'antigravity' ? shown : compact
          ? limitProviderPresentationApi.limitProviderCompactWindows(provider, shown)
          : limitProviderPresentationApi.limitProviderHomeWindows(provider, shown)
      };
    }),
    providerOptions,
    enabledProviderIds: Array.from(enabled),
    hiddenProviderIds: Array.from(hiddenHomeLimitProviderSet()),
    isWindowHidden,
    compact,
    colors: { ...clientColors, factory: clientColors.droid },
    limit: allWindows ? Infinity : state.settings?.homeLimitAccountCount ?? 3,
    sort: hasConfiguredOrder ? 'configured' : 'remaining',
    orderedAccountProviders: [...new Set([...Object.keys(accountSlotLists), ...Object.keys(state.settings?.limitAccountPresentation || {})])],
    accountPlan: (provider, index, providerEntries) => limitWindowsView.limitAccountPlan(provider, {
      grouped: providerEntries.length > 1
    }),
    accountColor: (provider, id, fallbackColor) => (
      id === 'thirdparty'
        ? limitProviderPresentationApi.thirdPartyAdapterVisual(provider, fallbackColor).color
        : id.startsWith('plugin:') ? limitProviderColor(id) : fallbackColor
    ),
    accountIcon: (provider, id) => (
      id === 'thirdparty'
        ? limitProviderPresentationApi.thirdPartyAdapterVisual(provider, clientColors.thirdparty).markId
        : id
    ),
    accountName: (provider, index, providerEntries) => {
      const id = String(provider?.provider || '').trim().toLowerCase();
      const option = providerOptions.find((entry) => entry.id === id);
      const providerTitle = option?.label || id;
      const showProviderTitle = state.settings?.showHomeLimitProviderNames === true || state.settings?.showToolIcons === false;
      // A provider's row count is its account count — except MiMo, whose two
      // products of one account are two rows. Names resolve over the same
      // logical-account grouping the Limits page groups by, so one account's
      // lanes are told apart by their product word alone and only several
      // accounts earn an account name.
      const accountCount = id === 'mimo'
        ? mimoAccountGroups(providerEntries).length
        : providerEntries.length;
      if (accountCount > 1) {
        const accountTitle = limitAccountTitle(id, provider, index, providerEntries);
        if (id === 'minimax' && !accountTitle) return providerTitle;
        return showProviderTitle ? `${providerTitle} · ${accountTitle}` : accountTitle;
      }
      if (id === 'mimo') {
        const product = mimoProductLabel(provider);
        if (product) return showProviderTitle ? `${providerTitle} · ${product}` : product;
      }
      return providerTitle;
    }
  });
}

function homeLimitWindowLabel(window, providerId = '', visibleWindows = []) {
  const providerLabel = limitProviderPresentationApi.limitProviderHomeWindowLabel(providerId, window);
  if (providerLabel) return providerLabel;
  if (providerId === 'codex' && window?.additional === true) {
    return limitWindowsView.codexAdditionalWindowLabel(window, visibleWindows.filter((candidate) => candidate?.additional === true));
  }
  const label = String(window?.label || '').trim();
  if (window?.kind === 'billing') {
    if (providerId === 'cursor' && label === 'Included usage') return t('home.limit.monthly');
    if (label) return label;
  }
  const key = {
    session: 'home.limit.session',
    daily: 'home.limit.daily',
    weekly: 'home.limit.weekly',
    billing: 'home.limit.billing',
    monthly: 'home.limit.monthly'
  }[window?.kind];
  if (!key) return window?.label;
  const period = t(key);
  // Every window is listed, so a second window of the same period (Claude's
  // Fable weekly, a Kimi model quota) keeps its own name beside the period.
  // A label that only restates the period marks the account's plain window.
  const generic = ['', 'session', '5-hour', '5h', 'daily', 'weekly', 'monthly', 'billing', period.toLowerCase()];
  const named = !generic.includes(label.toLowerCase());
  const sharesPeriod = visibleWindows.some((candidate) => candidate !== window && candidate?.kind === window.kind);
  return named && sharesPeriod ? `${label} ${period}` : period;
}

// The reset column reads as a countdown ("4h 26m") for every timed boundary,
// expiries included, so Home rows read alike; the full sentence ("Expires in
// 23d 1h") remains the accessible name and the Limits page keeps the wording.
// A provider's own description has no time to count down, so it stays as is.
function homeLimitResetText(window, nowMs = Date.now()) {
  const full = window?.resetsAt
    ? formatLimitBoundary(window) || ''
    : window?.resetDescription ? t('home.reset', { value: window.resetDescription }) : '';
  const remainingMs = full && window.resetsAt
    ? limitProviderPresentationApi.limitResetRemainingMs(window.resetsAt, nowMs)
    : null;
  return { text: remainingMs ? limitProviderPresentationApi.limitDurationText(remainingMs) : full, full };
}

function renderHomeLimitModule() {
  const rows = homeLimitRows();
  const showUsed = Boolean(state.settings?.showLimitUsed);
  if (rows.length === 0) {
    const providerOrder = state.settings?.homeLimitProviderOrder || state.settings?.limitProviderOrder;
    const awaitingFirstData = homeOverviewApi.homeLimitsAwaitingFirstData({
      providers: desktopLimitRecords(),
      providerOptions: limitProviderOrderApi.orderedLimitProviders(desktopLimitProviders(), providerOrder),
      enabledProviderIds: Array.from(enabledLimitProviderSet()),
      hiddenProviderIds: Array.from(hiddenHomeLimitProviderSet())
    });
    return homeGhostModule('limits', t('home.limits'), 'limits', {
      reason: t(awaitingFirstData ? 'home.limitsInitializing' : 'home.noLimits'),
      // Synced readings arrive only if another device sends them, so only a
      // local first probe is known to be on its way.
      pending: awaitingFirstData && state.mode !== 'sync',
      count: 2
    });
  }
  // Readings are bare percentages, so the heading says once which way they count.
  const { module, body } = homeModuleShell('limits', t('home.limits'), 'limits',
    t(showUsed ? 'settings.limits.barsUsed' : 'settings.limits.barsRemaining'));
  // Low-limit colour is opt-in in every layout; the reading and meter length
  // already show how much is left.
  const highlightLow = state.settings?.showHomeLimitBars === true;
  function applyWarning(metric, value, remainingPercent) {
    if (!highlightLow) return;
    const warning = homeOverviewApi.limitWarning(remainingPercent);
    if (warning === 'exhausted') {
      value.classList.add('home-limit-value-critical');
      metric.classList.add('is-exhausted');
    } else if (warning === 'low') {
      value.classList.add('home-limit-value-low');
      metric.classList.add('is-low');
    }
  }
  const displayMode = homeModulePreferencesApi.resolveHomeLimitDisplayMode(state.settings?.homeLimitDisplayMode);
  if (displayMode !== 'rows') return renderClassicHomeLimits(module, body, rows, displayMode === 'bars', applyWarning);
  const vendorColors = homeVendorColorsEnabled();
  const nowMs = Date.now();
  for (const row of rows) {
    const item = document.createElement('div');
    item.className = 'home-limit-account';
    item.dataset.key = row.key;
    // Monochrome meters reveal the account's colour while it is hovered.
    item.style.setProperty('--home-vendor-color', homeVendorRevealColor(row.color));
    const account = document.createElement('div');
    account.className = 'home-limit-account-head';
    const mark = document.createElement('span');
    const pluginModule = state.pluginCatalog?.limits?.modules?.find(module => module.id === row.providerId);
    if (pluginModule) mark.append(window.TokenMonitorPluginViews.navigationIcon(document, pluginModule, 14));
    else applyHomeListMark(mark, iconKindFor({ key: row.iconId || row.providerId || row.key }, 'limits'), 'rgba(var(--overlay-rgb), 0.5)');
    const name = document.createElement('span');
    name.className = 'home-list-name';
    name.textContent = row.name;
    if (row.resetCount) {
      // Spare full resets belong to the account, so they sit beside its name.
      const title = document.createElement('span');
      title.className = 'home-limit-account-title';
      // A reset glyph and the count; the full phrase is its accessible name.
      const resets = document.createElement('span');
      resets.className = 'home-limit-resets';
      resets.setAttribute('role', 'img');
      resets.setAttribute('aria-label', t('home.limitResets', { count: row.resetCount }));
      const glyph = document.createElement('span');
      glyph.className = 'home-limit-resets-icon';
      glyph.setAttribute('aria-hidden', 'true');
      const count = document.createElement('span');
      count.className = 'home-limit-resets-count';
      count.textContent = String(row.resetCount);
      resets.append(glyph, count);
      title.append(name, resets);
      account.append(mark, title);
    } else {
      account.append(mark, name);
    }
    if (row.plan) {
      const plan = document.createElement('span');
      plan.className = 'home-limit-plan';
      plan.textContent = row.plan;
      plan.setAttribute('aria-label', row.plan);
      account.append(plan);
    }
    // One row per window, on columns the whole card shares: name, reset,
    // meter, reading. Rows look the same however many windows an account has.
    const windows = document.createElement('div');
    windows.className = 'home-limit-windows';
    for (const window of row.windows) {
      const metric = document.createElement('div');
      metric.className = 'home-limit-window';
      metric.dataset.key = `${window.kind}:${window.label || ''}`;
      const label = document.createElement('span');
      label.className = 'home-limit-window-label';
      label.textContent = homeLimitWindowLabel(window, row.providerId, row.windows);
      metric.append(label);
      // Identifies the window across refreshes so a change can animate; the
      // label is already unique within its account.
      metric.setAttribute('data-limit-motion-key', `${row.key}\0${row.name}\0${label.textContent}`);
      if (window.resetsAt) metric.setAttribute('data-limit-reset-at', String(window.resetsAt));
      // The reset sits beside the name it belongs to.
      const reset = homeLimitResetText(window, nowMs);
      if (reset.text) {
        const resetText = document.createElement('span');
        resetText.className = 'home-limit-reset';
        resetText.textContent = reset.text;
        if (reset.full !== reset.text) {
          // A plain span cannot carry a name, so the shortened countdown is
          // exposed as an image of its full wording, like the reset count.
          resetText.setAttribute('role', 'img');
          resetText.setAttribute('aria-label', reset.full);
        }
        metric.append(resetText);
      }
      const value = document.createElement('span');
      value.className = 'home-list-value';
      value.textContent = window.value || formatHomeLimitWindowValue(window, showUsed);
      const remainingPercent = optionalFiniteNumber(window.remainingPercent);
      const fixedValue = Boolean(window.value) || isCreditsWindow(window);
      if (remainingPercent != null) metric.setAttribute('data-limit-remaining-percent', String(remainingPercent));
      const readingPercent = fixedValue ? null : limitFillPercent(window.remainingPercent, window.usedPercent, showUsed);
      // Only a plain percentage reading rolls; plan states and amounts stay put.
      if (readingPercent != null && value.textContent === formatPercent(readingPercent)) {
        value.setAttribute('data-limit-motion-value', String(readingPercent));
        value.setAttribute('data-limit-motion-text', value.textContent);
      }
      applyWarning(metric, value, remainingPercent);
      // An untouched window needs no attention, so it steps back.
      if (remainingPercent === 100 && !fixedValue) metric.classList.add('is-untouched');
      let reading = value;
      const info = limitWindowsView.limitDetailInfoNode(window.detailEntries);
      if (info) {
        reading = document.createElement('span');
        reading.className = 'home-limit-window-value';
        reading.append(value, info);
      }
      // Money and fixed labels retain a remaining meter; only percentage
      // labels follow the global used/remaining display preference.
      const meterPercent = window.showMeter !== false ? remainingPercent : null;
      if (meterPercent != null) {
        // A groove whose fill brightens toward a lit tail. The ghost is the
        // just-used chunk while it drains (limits/homeMotion.js).
        const track = document.createElement('div');
        track.className = 'home-limit-track';
        const percentUsed = showUsed && !fixedValue;
        const fillPercent = Math.max(0, Math.min(100, limitFillPercent(meterPercent, null, percentUsed)));
        track.setAttribute('data-limit-fill', String(fillPercent));
        track.style.setProperty('--home-limit-fill', `${fillPercent}%`);
        if (vendorColors) {
          track.style.setProperty('--home-limit-bar', row.color);
          track.style.setProperty('--home-limit-tail', row.color);
        }
        const meter = document.createElement('div');
        meter.className = 'home-limit-meter';
        meter.setAttribute('aria-hidden', 'true');
        const ghost = document.createElement('span');
        ghost.className = 'home-limit-ghost';
        const fill = document.createElement('span');
        fill.className = 'home-limit-fill';
        meter.append(ghost, fill);
        const tip = document.createElement('span');
        tip.className = 'home-limit-tip';
        tip.setAttribute('aria-hidden', 'true');
        track.append(meter, tip);
        // The notch marks where an even pace through the window would be now;
        // a fill short of it (or past it, in used mode) is running fast.
        const pace = fixedValue ? null : homeOverviewApi.limitWindowPaceRemainingPercent(window, nowMs);
        if (pace != null) {
          const pacePercent = percentUsed ? 100 - pace : pace;
          track.classList.add('has-pace');
          track.style.setProperty('--home-limit-pace', `${pacePercent}%`);
          const tick = document.createElement('span');
          tick.className = 'home-limit-pace';
          tick.setAttribute('aria-hidden', 'true');
          track.append(tick);
          // No standing caption: it read as clutter under every card.
          track.setAttribute('aria-description', t(percentUsed ? 'home.limitPace.used' : 'home.limitPace.remaining'));
        }
        metric.append(track, reading);
      } else {
        reading.classList.add('home-limit-reading-wide');
        metric.append(reading);
      }
      windows.append(metric);
    }
    item.append(account, windows);
    body.append(item);
  }
  return module;
}

// The classic layouts' label, for their compact pick.
function classicHomeLimitWindowLabel(window, providerId = '', visibleWindows = []) {
  const compactLabel = limitProviderPresentationApi.limitProviderCompactWindowLabel(providerId, window, visibleWindows);
  if (compactLabel) return compactLabel;
  if (window?.kind === 'billing') {
    const label = String(window?.label || '').trim();
    if (providerId === 'cursor' && label === 'Included usage') return t('home.limit.monthly');
    if (label) return label;
  }
  const key = {
    session: 'home.limit.session',
    daily: 'home.limit.daily',
    weekly: 'home.limit.weekly',
    billing: 'home.limit.billing',
    monthly: 'home.limit.monthly'
  }[window.kind];
  if (key) return t(key);
  return window.label;
}

// The earlier Home layouts, kept as choices: each account's compact pick of
// windows sits two to a row, a reading beside its name and the reset
// underneath, with or without a meter.
function renderClassicHomeLimits(module, body, rows, showBars, applyWarning) {
  module.classList.add('home-module-limits-classic');
  const showUsed = Boolean(state.settings?.showLimitUsed);
  for (const row of rows) {
    const item = document.createElement('div');
    item.className = 'home-limit-account';
    item.dataset.key = row.key;
    const account = document.createElement('div');
    account.className = 'home-limit-account-head';
    const mark = document.createElement('span');
    const pluginModule = state.pluginCatalog?.limits?.modules?.find(module => module.id === row.providerId);
    if (pluginModule) mark.append(window.TokenMonitorPluginViews.navigationIcon(document, pluginModule, 14));
    else applyHomeListMark(mark, iconKindFor({ key: row.iconId || row.providerId || row.key }, 'limits'), 'rgba(var(--overlay-rgb), 0.5)');
    const name = document.createElement('span');
    name.className = 'home-list-name';
    name.textContent = row.name;
    account.append(mark, name);
    if (row.plan) {
      const plan = document.createElement('span');
      plan.className = 'home-limit-plan';
      plan.textContent = row.plan;
      plan.setAttribute('aria-label', row.plan);
      account.append(plan);
    }
    const windows = document.createElement('div');
    windows.className = showBars ? 'home-limit-windows home-limit-windows-bars' : 'home-limit-windows';
    for (const window of row.windows) {
      const metric = document.createElement('div');
      metric.className = 'home-limit-window';
      metric.dataset.key = `${window.kind}:${window.label || ''}`;
      if (window.fullWidth) metric.classList.add('home-limit-window-wide');
      const line = document.createElement('div');
      line.className = 'home-limit-window-line';
      const label = document.createElement('span');
      label.className = 'home-limit-window-label';
      label.textContent = classicHomeLimitWindowLabel(window, row.providerId, row.windows);
      const value = document.createElement('span');
      value.className = 'home-list-value';
      value.textContent = window.value || formatHomeLimitWindowValue(window, showUsed);
      const remainingPercent = optionalFiniteNumber(window.remainingPercent);
      applyWarning(metric, value, remainingPercent);
      const info = limitWindowsView.limitDetailInfoNode(window.detailEntries);
      if (info) {
        const right = document.createElement('span');
        right.className = 'home-limit-window-value';
        right.append(value, info);
        line.append(label, right);
      } else {
        line.append(label, value);
      }
      metric.append(line);
      // Money and fixed labels retain a remaining meter; only percentage
      // labels follow the global used/remaining display preference.
      if (showBars && window.showMeter !== false && remainingPercent != null) {
        const fillPercent = limitFillPercent(remainingPercent, null, showUsed && !isCreditsWindow(window) && !window.value);
        const tone = window.kind === 'session' || window.kind === 'daily' ? 0.95 : 0.68;
        const meter = limitWindowsView.limitMeterNode(row.color, fillPercent, tone);
        meter.setAttribute('aria-hidden', 'true');
        metric.append(meter);
      }
      const resetLabel = window.resetsAt
        ? formatLimitBoundary(window) || ''
        : window.resetDescription ? t('home.reset', { value: window.resetDescription }) : '';
      if (resetLabel) {
        const resetText = document.createElement('span');
        resetText.className = 'home-limit-reset';
        const periodLabel = limitProviderPresentationApi.limitProviderCompactWindowPeriodLabel(row.providerId, window, row.windows);
        resetText.textContent = periodLabel ? `${periodLabel} · ${resetLabel}` : resetLabel;
        metric.append(resetText);
      }
      windows.append(metric);
    }
    item.append(account, windows);
    body.append(item);
  }
  return module;
}

function homeNearBlackColor(color) {
  const raw = String(color || '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(raw)) return false;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(raw.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.12;
}

// Home is monochrome unless vendor colours are switched on: list marks and
// limit meters share one neutral ink, and colour is left to status
// (exhausted, nearly out).
function homeVendorColorsEnabled() {
  return state.settings?.homeVendorColors === true;
}

// The colour a limit account reveals on hover in monochrome (and already shows
// with vendor colours on). Near-black brand colours (Grok, Copilot) read as a
// gap on a dark panel, so they take the theme ink instead.
function homeVendorRevealColor(color) {
  return homeNearBlackColor(color) ? 'rgba(var(--overlay-rgb), 0.55)' : color;
}

// A list mark without an icon: the vendor colour when vendor colours are on
// (near-black ones take the theme ink), otherwise ink, so monochrome Home
// keeps colour for status alone.
function homeListMarkColor(color) {
  return homeVendorColorsEnabled() ? homeVendorRevealColor(color) : 'rgba(var(--overlay-rgb), 0.5)';
}

// An empty module keeps its shape: static ghosts of its real rows (same
// classes, so they keep the live geometry) stand in for the content, and the
// head's meta says why. Only data that is still on its way pulses; settled
// emptiness stays still, so a ghost never promises content that is not coming.
const HOME_GHOST_ROWS = 3;

function ghostCell(className, child) {
  const cell = document.createElement('span');
  cell.className = className;
  if (child) cell.append(child);
  return cell;
}

function ghostBar(size) {
  return ghostCell(`ghost-bar is-${size}`);
}

function homeGhostRow(kind) {
  const row = document.createElement('div');
  const mark = ghostCell('home-list-mark');
  const value = ghostCell('home-list-value', ghostBar('num'));
  if (kind === 'limits') {
    row.className = 'home-limit-account is-ghost';
    const head = document.createElement('div');
    head.className = 'home-limit-account-head';
    head.append(mark, ghostCell('home-list-name', ghostBar('name')));
    const windows = document.createElement('div');
    windows.className = 'home-limit-windows';
    const limitWindow = document.createElement('div');
    limitWindow.className = 'home-limit-window';
    const track = document.createElement('div');
    track.className = 'home-limit-track';
    limitWindow.append(ghostCell('home-limit-window-label', ghostBar('label')), ghostCell('home-limit-reset'), track, value);
    windows.append(limitWindow);
    row.append(head, windows);
  } else if (kind === 'session') {
    // The Detailed setting gives every row its details line, so its ghosts do too.
    const detailed = homeModulePreferencesApi.normalizeHomeSessionDisplayMode(state.settings?.homeSessionDisplayMode) === 'detailed';
    row.className = `home-list-row home-session-row${detailed ? '' : ' is-compact'} is-ghost`;
    const name = ghostCell('home-list-name', ghostBar('title'));
    if (detailed) {
      const meta = document.createElement('div');
      meta.className = 'home-session-meta';
      meta.append(ghostCell('home-list-sub', ghostBar('sub')));
      row.append(mark, ghostCell('home-session-state'), name, value, meta);
    } else {
      row.append(mark, ghostCell('home-session-state'), name, ghostCell('home-list-aux home-session-ago', ghostBar('num-sm')), value);
    }
  } else {
    row.className = `home-list-row home-${kind}-row is-ghost`;
    row.append(mark, ghostCell('home-list-name', ghostBar('name')), value);
    if (kind !== 'device') row.append(ghostCell('home-list-aux', ghostBar('num-sm')));
  }
  return row;
}

// The activity card's ghost is the real heatmap with no days filled in, over
// an empty trend plot, so the card is already its populated height.
function homeTrendGhostParts() {
  const charts = window.TokenMonitorUsageCharts;
  const today = charts.localDayKey();
  const signature = JSON.stringify([today, currentLocale()]);
  let heatmap = state.homeActivityGhostHeatmap;
  if (heatmap?.signature !== signature) {
    const { cell, gap, radius } = homeOverviewApi.homeActivityHeatmapLayout();
    heatmap = state.homeActivityGhostHeatmap = {
      signature,
      markup: charts.heatmapSvg(
        charts.rollingYearHeatmap([], { endDate: today, cell, gap }),
        { monthLabel: (month) => compactMonthLabel(month.label), radius }
      )
    };
  }
  const activity = document.createElement('div');
  activity.className = 'home-ghost-activity';
  activity.append(homeHeatmapCanvas(heatmap));
  const head = document.createElement('div');
  head.className = 'home-trend-head';
  head.textContent = t('home.trend');
  const plot = document.createElement('div');
  plot.className = 'home-ghost-plot';
  const dates = document.createElement('div');
  dates.className = 'home-trend-dates';
  for (let index = 0; index < 3; index++) dates.append(ghostCell('home-trend-date', ghostBar('num-sm')));
  return [activity, head, plot, dates];
}

function homeGhostModule(kind, title, viewId, { reason, pending = false, count = HOME_GHOST_ROWS }) {
  const { module, body } = homeModuleShell(kind, title, viewId, reason);
  if (pending) module.classList.add('is-pending');
  const list = document.createElement('div');
  list.className = `ghost-list home-ghost-list home-ghost-list--${kind}`;
  list.setAttribute('aria-hidden', 'true');
  if (kind === 'trends') list.append(...homeTrendGhostParts());
  else for (let index = 0; index < count; index++) list.append(homeGhostRow(kind));
  body.append(list);
  return module;
}

// A cold start publishes each scan window as it lands, so until the full
// record is in, an empty usage module may only be waiting for its window.
function homeEmptyUsageModule(kind, title, emptyKey) {
  const pending = state.stats?.nativeRangesPending === true;
  const reason = t(pending ? 'home.usageCollecting' : emptyKey);
  if (!pending && (kind === 'tool' || kind === 'model')) {
    const { module, body } = homeModuleShell(kind, title, kind);
    module.classList.add('home-module-compact-empty');
    const empty = document.createElement('div');
    empty.className = 'home-module-subtitle';
    empty.textContent = reason;
    body.append(empty);
    module.setAttribute('aria-description', reason);
    return module;
  }
  return homeGhostModule(kind, title, kind, {
    reason,
    pending,
    count: Math.min(HOME_GHOST_ROWS, homeModulePreferencesApi.homeModuleCount(state.settings, kind))
  });
}

// Tools and Models list their split as aligned rows; the share column carries
// the proportion, so Home keeps horizontal bars for limits alone.
function homeSplitRow(className, row, iconKind) {
  const item = document.createElement('div');
  item.className = `home-list-row ${className}`;
  item.dataset.key = row.key;
  const mark = document.createElement('span');
  applyHomeListMark(mark, iconKind, homeListMarkColor(row.color));
  const name = document.createElement('span');
  name.className = 'home-list-name';
  name.textContent = row.name;
  const value = document.createElement('span');
  value.className = 'home-list-value';
  value.textContent = formatCompact(row.value);
  const share = document.createElement('span');
  share.className = 'home-list-aux';
  share.textContent = formatPercent(row.share * 100);
  item.append(mark, name, value, share);
  return item;
}

function renderHomeModelModule(period) {
  const rows = homeOverviewApi.homeModelRows(modelRowsForPeriod(period, 'tokens'), period?.totalTokens, homeModulePreferencesApi.homeModuleCount(state.settings, 'model'));
  if (rows.length === 0) return homeEmptyUsageModule('model', t('home.models'), 'home.noModels');
  const { module, body } = homeModuleShell('model', t('home.models'), 'model');
  for (const row of rows) {
    body.append(homeSplitRow('home-model-row', row, iconKindFor({ key: row.key || row.name, modelSource: row.modelSource }, 'model')));
  }
  return module;
}

function homeToolSourceRows(period) {
  return periodAttributionRows(period, period?.clients, period?.clientCosts, period?.clientUnpricedTokens).map(({ key: client, value }) => ({
    key: client,
    name: client === usageAttributionRowsApi.UNATTRIBUTED_KEY ? t('dashboard.tooltip.unclassified') : clientLabels[client] || client,
    value: Number(value || 0),
    color: clientColors[client] || clientColors.default
  }));
}

function renderHomeToolModule(period) {
  const rows = homeOverviewApi.homeToolRows(homeToolSourceRows(period), period?.totalTokens, homeModulePreferencesApi.homeModuleCount(state.settings, 'tool'));
  if (rows.length === 0) return homeEmptyUsageModule('tool', t('home.tools'), 'home.noTools');
  const { module, body } = homeModuleShell('tool', t('home.tools'), 'tool');
  for (const row of rows) {
    body.append(homeSplitRow('home-tool-row', row, iconKindFor({ key: row.key }, 'tool')));
  }
  return module;
}

function homeSessionAgo(value, now = Date.now()) {
  if (!Number.isFinite(value) || value <= 0) return '';
  const minutes = Math.round(Math.max(0, now - value) / 60000);
  if (minutes < 1) return t('edgeDock.agoNow');
  if (minutes < 60) return t('edgeDock.agoMinutes', { count: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t('edgeDock.agoHours', { count: hours });
  return t('edgeDock.agoDays', { count: Math.round(hours / 24) });
}

function stopHomeSessionRepaint() {
  clearTimeout(state.homeSessionRepaintTimer);
  state.homeSessionRepaintTimer = null;
}

function scheduleHomeSessionRepaint(rows) {
  stopHomeSessionRepaint();
  rows ||= window.TokenMonitorEdgeDockPresentation.recentSessionRows(state.stats, homeModulePreferencesApi.homeModuleCount(state.settings, 'session'), { ...sessionPresentationOptions(), includeRunningBeyondCap: true });
  if (!rows.length) return;
  const now = Date.now();
  const expiry = window.TokenMonitorEdgeDockPresentation.nextRunningExpiryAt(rows, now);
  // Refresh relative ages once a minute, or sooner when a running session expires.
  const cacheExpiry = window.TokenMonitorSessionLive?.nextSessionStatusChangeAt(window.TokenMonitorEdgeDockPresentation.sessionMembers(rows), now) || 0;
  const nextExpiry = [expiry, cacheExpiry].filter((at) => at > now).sort((a, b) => a - b)[0];
  const delay = nextExpiry ? Math.min(60_000, Math.max(1_000, nextExpiry - now + 50)) : 60_000;
  state.homeSessionRepaintTimer = setTimeout(() => {
    state.homeSessionRepaintTimer = null;
    if (visibleStatsSurface() !== 'main' || state.breakdown !== 'home') return;
    const current = els.homePanel?.querySelector('.home-module-session');
    if (!current) return;
    const nextRows = window.TokenMonitorEdgeDockPresentation.recentSessionRows(state.stats, homeModulePreferencesApi.homeModuleCount(state.settings, 'session'), { ...sessionPresentationOptions(), includeRunningBeyondCap: true });
    rendererDom.reconcile(current, renderHomeSessionModule(nextRows));
    scheduleHomeSessionRepaint(nextRows);
  }, delay);
}

// Keep the Sessions metrics slot current even when no collection arrives.
let sessionStatusRepaintTimer = null;
function stopSessionStatusRepaint() {
  clearTimeout(sessionStatusRepaintTimer);
  sessionStatusRepaintTimer = null;
}
function scheduleSessionStatusRepaint(period, incompleteHint = '') {
  stopSessionStatusRepaint();
  const now = Date.now();
  const sessions = [
    ...Object.entries(displayedSessions(state.period, period) || {}).map(([key, session]) => window.TokenMonitorSessionLive.sessionWithActivity(period, key, session)),
    ...Object.values(state.stats?.nativeSessions?.[state.period] || {})
  ];
  const next = window.TokenMonitorSessionLive.nextSessionStatusChangeAt(sessions, now);
  if (!next) return;
  sessionStatusRepaintTimer = setTimeout(() => {
    sessionStatusRepaintTimer = null;
    if (visibleStatsSurface() !== 'main' || state.breakdown !== 'session' || state.openSession) return;
    const rows = sessionRowsForPeriod(period);
    state.sessionRowsCache = { stats: state.stats, period: state.period, rows };
    renderRows(rows, { incompleteHint });
    scheduleSessionStatusRepaint(period, incompleteHint);
  }, Math.min(60_000, Math.max(1_000, next - now + 50)));
}

function renderHomeSessionModule(rows) {
  rows ||= window.TokenMonitorEdgeDockPresentation.recentSessionRows(state.stats, homeModulePreferencesApi.homeModuleCount(state.settings, 'session'), { ...sessionPresentationOptions(), includeRunningBeyondCap: true });
  if (rows.length === 0) return homeEmptyUsageModule('session', t('home.sessions'), 'home.noSessions');
  const runningCount = window.TokenMonitorEdgeDockPresentation.runningSessionSummary(rows).count;
  const meta = runningCount > 0 ? t('home.runningSessions', { count: runningCount }) : '';
  const { module, body } = homeModuleShell('session', t('home.sessions'), 'session', meta);
  // Live sessions (running, waiting) lead with their full details; the rest
  // close the list one line each. When both are present, the first quiet row
  // carries the Recent heading, drawn by CSS so the rows stay the module's only
  // children. Live rows need none: their state marks say so, the module heading
  // counts the running ones, and a "Running" heading would mislabel waiting rows.
  const isLive = (activityState) => activityState === 'running' || activityState === 'waiting';
  const entries = rows.map((row) => ({ row, activityState: window.TokenMonitorEdgeDockPresentation.sessionActivityState(row) }));
  // The Detailed setting keeps every row's details, in the order received.
  const detailed = homeModulePreferencesApi.normalizeHomeSessionDisplayMode(state.settings?.homeSessionDisplayMode) === 'detailed';
  const ordered = detailed ? entries
    : [...entries.filter((entry) => isLive(entry.activityState)), ...entries.filter((entry) => !isLive(entry.activityState))];
  ordered.forEach(({ row, activityState }) => {
    const item = document.createElement('div');
    item.className = 'home-list-row home-session-row';
    item.dataset.key = row.key;
    const mark = document.createElement('span');
    applyHomeListMark(mark, iconKindFor({ client: row.client }, 'session'), clientColors[row.client] || stableColor(row.key, fallbackModelColors));
    const stateMark = document.createElement('span');
    stateMark.className = 'home-session-state';
    stateMark.dataset.state = activityState;
    stateMark.setAttribute('aria-hidden', 'true');
    const modelLabel = sessionRowsApi.sessionModelLabel(row);
    const name = document.createElement('span');
    name.className = 'home-list-name';
    name.textContent = modelLabel || clientLabels[row.client] || row.client || '—';
    bindHoverMarquee(name);
    const value = document.createElement('span');
    value.className = 'home-list-value';
    value.textContent = formatCompact(row.totalTokens);
    const ageAt = Date.parse(row.lastUsedAt || row.startedAt || '');
    const now = Date.now();
    const age = homeSessionAgo(ageAt, now);
    const shortAge = sessionRowsApi.sessionAgeShort(ageAt, now);
    const meta = document.createElement('div');
    meta.className = 'home-session-meta';
    const ago = document.createElement('span');
    ago.className = 'home-list-sub home-session-ago-inline';
    ago.textContent = shortAge || '—';
    if (age) {
      ago.setAttribute('role', 'img');
      ago.setAttribute('aria-label', age);
    }
    const cost = document.createElement('span');
    cost.className = 'home-session-cache';
    cost.textContent = formatCost(row.costUsd || 0, row.unpricedTokens);
    meta.append(ago, cost);
    item.append(mark, stateMark, name, value, meta);
    body.append(item);
  });
  return module;
}

function renderHomeDeviceModule() {
  // Shares are of every device's usage; the count setting only caps the rows.
  const allRows = homeOverviewApi.homeDeviceRows(fixedPeriodDevices(), {
    localDeviceId: state.settings?.deviceId || '',
    period: state.period,
    limit: Infinity
  });
  const rows = allRows.slice(0, homeModulePreferencesApi.homeModuleCount(state.settings, 'device'));
  if (rows.length === 0) return homeEmptyUsageModule('device', t('home.devices'), 'home.noDevices');
  const { module, body } = homeModuleShell('device', t('home.devices'), 'device');
  // Devices take the same rows as Tools and Models, with the local device
  // badged and offline ones muted. A lone device owns 100%, which says
  // nothing, so a share column appears only beside another device.
  const total = allRows.reduce((sum, row) => sum + row.value, 0);
  for (const row of rows) {
    const item = document.createElement('div');
    item.className = 'home-list-row home-device-row';
    item.dataset.key = row.key;
    if (allRows.length > 1) item.classList.add('has-share');
    if (row.isStale) {
      item.classList.add('is-stale');
      item.setAttribute('aria-description', t('home.staleDevice'));
    }
    const mark = document.createElement('span');
    const color = row.isStale ? deviceStaleColor : deviceAccent;
    applyHomeListMark(mark, iconKindFor({ platform: row.platform }, 'device'), homeListMarkColor(color));
    const label = document.createElement('span');
    label.className = 'home-list-name home-device-label';
    const name = document.createElement('span');
    name.className = 'home-device-name';
    name.textContent = row.name;
    label.append(name);
    if (row.isLocal) {
      const badge = document.createElement('span');
      badge.className = 'home-device-badge';
      badge.textContent = 'you';
      label.append(badge);
    }
    const value = document.createElement('span');
    value.className = 'home-list-value';
    value.textContent = formatCompact(row.value);
    item.append(mark, label, value);
    if (allRows.length > 1) {
      const share = document.createElement('span');
      share.className = 'home-list-aux';
      share.textContent = formatPercent(total > 0 ? (row.value / total) * 100 : 0);
      item.append(share);
    }
    body.append(item);
  }
  return module;
}

function dailyWithHeatIntensity(daily) {
  return window.TokenMonitorUsageCharts.computeHeatmapIntensities(daily);
}

const homeActivityProgrammaticScrollers = new WeakSet();

function applyHomeActivityScroll(scroller) {
  const target = homeOverviewApi.homeActivityScrollTarget({
    scrollWidth: scroller.scrollWidth,
    clientWidth: scroller.clientWidth,
    followEnd: state.homeActivityFollowEnd,
    savedLeft: state.homeActivityScrollLeft
  });
  const previousLeft = scroller.scrollLeft;
  if (Math.abs(previousLeft - target) > 0.5) {
    scroller.scrollLeft = target;
    if (scroller.scrollLeft !== previousLeft) homeActivityProgrammaticScrollers.add(scroller);
  }
  scroller.classList.toggle('is-scrolled', target > 2);
}

function setupHomeActivityScroller(scroller, onReady = null) {
  let drag = null;
  let readySignaled = false;
  const applySettledLayout = () => {
    applyHomeActivityScroll(scroller);
    if (readySignaled || typeof onReady !== 'function') return;
    const svg = scroller.querySelector('.dash-heatmap');
    if (scroller.clientWidth <= 0 || !svg || svg.getBoundingClientRect().width <= 0) return;
    readySignaled = true;
    onReady();
  };
  scroller.addEventListener('scroll', () => {
    scroller.classList.toggle('is-scrolled', scroller.scrollLeft > 2);
    // Our own restore dispatches its scroll event a frame later. While the window is
    // being resized the width has changed again by then, so recording that event would
    // turn the right-edge snap into a user scroll back. The hover listener consumes it.
    if (homeActivityProgrammaticScrollers.has(scroller)) return;
    const record = homeOverviewApi.homeActivityScrollRecord({
      scrollLeft: scroller.scrollLeft,
      scrollWidth: scroller.scrollWidth,
      clientWidth: scroller.clientWidth
    });
    if (!record) return; // not laid out / panel hidden — don't persist a bogus position
    state.homeActivityScrollLeft = record.scrollLeft;
    state.homeActivityFollowEnd = record.followEnd;
  });
  scroller.addEventListener('click', (event) => event.stopPropagation());
  scroller.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.pointerType === 'touch') return;
    event.preventDefault();
    drag = { x: event.clientX, left: scroller.scrollLeft };
    scroller.classList.add('is-dragging');
    scroller.setPointerCapture?.(event.pointerId);
  });
  scroller.addEventListener('pointermove', (event) => {
    if (!drag) return;
    event.preventDefault();
    const previousLeft = scroller.scrollLeft;
    scroller.scrollLeft = drag.left - (event.clientX - drag.x);
    // The browser may combine this drag with a pending restore's scroll event.
    if (scroller.scrollLeft !== previousLeft) homeActivityProgrammaticScrollers.delete(scroller);
  });
  const endDrag = (event) => {
    if (!drag) return;
    drag = null;
    scroller.classList.remove('is-dragging');
    if (scroller.hasPointerCapture?.(event.pointerId)) scroller.releasePointerCapture(event.pointerId);
  };
  scroller.addEventListener('pointerup', endDrag);
  scroller.addEventListener('pointercancel', endDrag);

  // Land on the newest (right) column only after the browser has actually laid the
  // heatmap out. A single requestAnimationFrame measures before layout settles on a
  // cold window (far more often on Windows), reads scrollWidth === clientWidth, and
  // sticks at the oldest edge. ResizeObserver delivers post-layout and also fires once
  // the panel becomes visible / the window resizes, so the measurement is always real.
  state.homeActivityResizeObserver?.disconnect();
  if (typeof ResizeObserver === 'function') {
    state.homeActivityResizeObserver = new ResizeObserver(applySettledLayout);
    state.homeActivityResizeObserver.observe(scroller);
  } else if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => requestAnimationFrame(applySettledLayout));
  }
  applyHomeActivityScroll(scroller);
}

function homeActivityTooltipEl(instanceClass = 'home-heatmap-tooltip') {
  let tooltip = document.querySelector(`.${instanceClass}`);
  if (tooltip) return tooltip;
  tooltip = document.createElement('div');
  // Chart tooltips share the heatmap's layout, each with its own instance.
  tooltip.className = `home-activity-tooltip ${instanceClass}`;
  tooltip.setAttribute('role', 'tooltip');
  tooltip.setAttribute('aria-hidden', 'true');

  const count = document.createElement('span');
  count.className = 'home-activity-tooltip-count';
  count.dataset.homeActivityTooltipCount = 'true';

  const label = document.createElement('span');
  label.className = 'home-activity-tooltip-label';
  label.dataset.homeActivityTooltipLabel = 'true';
  label.textContent = 'tokens';

  const date = document.createElement('span');
  date.className = 'home-activity-tooltip-date';
  date.dataset.homeActivityTooltipDate = 'true';

  const row = document.createElement('span');
  row.className = 'home-activity-tooltip-row';
  row.append(count, label);
  tooltip.append(row, date);
  document.body.append(tooltip);
  return tooltip;
}

function moveHomeActivityTooltip(tooltip, cell) {
  const cellRect = cell.getBoundingClientRect();
  const tooltipRect = tooltip.getBoundingClientRect();
  const gap = 9;
  const pad = 6;
  const desiredX = cellRect.left + cellRect.width / 2;
  const x = Math.max(pad + tooltipRect.width / 2, Math.min(window.innerWidth - pad - tooltipRect.width / 2, desiredX));
  const aboveY = cellRect.top - tooltipRect.height - gap;
  const belowY = cellRect.bottom + gap;
  const y = aboveY >= pad ? aboveY : Math.min(window.innerHeight - pad - tooltipRect.height, belowY);
  tooltip.style.transform = `translate(${x}px, ${y}px) translate(-50%, 0)`;
}

function setupHomeActivityHover(scroller) {
  const canvas = scroller.querySelector('.home-activity-canvas');
  const svg = canvas?.querySelector('.dash-heatmap');
  const gradient = svg?.querySelector('#homeActivitySpotlightGradient');
  const tooltip = homeActivityTooltipEl();
  let activeCell = null;
  let spotlightFrame = 0;
  let spotlightVisible = false;
  const spotlightTarget = { x: -200, y: -200 };
  const spotlightCurrent = { x: -200, y: -200 };

  const setSpotlight = (point) => {
    gradient?.setAttribute('cx', String(Math.round(point.x * 10) / 10));
    gradient?.setAttribute('cy', String(Math.round(point.y * 10) / 10));
  };

  const scheduleSpotlight = () => {
    if (spotlightFrame || !gradient) return;
    spotlightFrame = requestAnimationFrame(() => {
      spotlightFrame = 0;
      const dx = spotlightTarget.x - spotlightCurrent.x;
      const dy = spotlightTarget.y - spotlightCurrent.y;
      if (Math.abs(dx) < 0.12 && Math.abs(dy) < 0.12) {
        spotlightCurrent.x = spotlightTarget.x;
        spotlightCurrent.y = spotlightTarget.y;
      } else {
        spotlightCurrent.x += dx * 0.32;
        spotlightCurrent.y += dy * 0.32;
        scheduleSpotlight();
      }
      setSpotlight(spotlightCurrent);
    });
  };

  const moveSpotlight = (x, y) => {
    spotlightTarget.x = x;
    spotlightTarget.y = y;
    if (!spotlightVisible) {
      spotlightVisible = true;
      spotlightCurrent.x = x;
      spotlightCurrent.y = y;
      setSpotlight(spotlightCurrent);
      return;
    }
    scheduleSpotlight();
  };

  const hide = () => {
    tooltip.dataset.visible = 'false';
    tooltip.setAttribute('aria-hidden', 'true');
    tooltip.style.transform = 'translate(-9999px, -9999px)';
    if (spotlightFrame) cancelAnimationFrame(spotlightFrame);
    spotlightFrame = 0;
    spotlightVisible = false;
    spotlightTarget.x = -200;
    spotlightTarget.y = -200;
    spotlightCurrent.x = -200;
    spotlightCurrent.y = -200;
    setSpotlight(spotlightCurrent);
    if (activeCell) activeCell.removeAttribute('data-active');
    activeCell = null;
  };

  const showAtPoint = (clientX, clientY, target) => {
    if (!svg || scroller.classList.contains('is-dragging')) {
      hide();
      return;
    }
    const rect = svg.getBoundingClientRect();
    const view = svg.viewBox.baseVal;
    const x = view.x + (clientX - rect.left) * view.width / Math.max(1, rect.width);
    const y = view.y + (clientY - rect.top) * view.height / Math.max(1, rect.height);
    moveSpotlight(x, y);

    const targetCell = target instanceof Element ? target.closest('.heat[data-d]') : null;
    const cell = targetCell && canvas.contains(targetCell) ? targetCell : null;
    if (!cell) {
      hide();
      return;
    }
    if (activeCell !== cell) {
      activeCell?.removeAttribute('data-active');
      activeCell = cell;
      activeCell.setAttribute('data-active', 'true');
      tooltip.querySelector('[data-home-activity-tooltip-count]').textContent = formatCompact(Number(cell.dataset.t || 0));
      tooltip.querySelector('[data-home-activity-tooltip-label]').textContent = 'tokens';
      tooltip.querySelector('[data-home-activity-tooltip-date]').textContent = cell.dataset.d || '';
    }
    tooltip.dataset.visible = 'true';
    tooltip.setAttribute('aria-hidden', 'false');
    moveHomeActivityTooltip(tooltip, cell);
  };

  scroller.addEventListener('pointermove', (event) => {
    showAtPoint(event.clientX, event.clientY, event.target);
  });
  scroller.addEventListener('pointerleave', () => hide());
  scroller.addEventListener('scroll', () => {
    // Restoring the saved/right-edge position emits a delayed scroll event. It is not
    // user intent and must not dismiss the active tooltip.
    if (homeActivityProgrammaticScrollers.delete(scroller)) {
      state.homeActivityTooltipUpdate?.();
      return;
    }
    hide();
  });
  state.homeActivityHoverTeardown = hide;
  state.homeActivityTooltipUpdate = () => {
    if (!activeCell) return;
    if (!activeCell.isConnected) { hide(); return; }
    tooltip.querySelector('[data-home-activity-tooltip-count]').textContent = formatCompact(Number(activeCell.dataset.t || 0));
    moveHomeActivityTooltip(tooltip, activeCell);
  };
}

function hideHomeActivityTooltip() {
  state.homeActivityHoverTeardown?.();
}

function bindHomeTrendTooltip(chart, model, points) {
  if (state.homeTrendTooltipBinding?.chart === chart) {
    state.homeTrendTooltipBinding.update(model, points);
    return;
  }
  state.homeTrendTooltipBinding?.dispose();
  if (!chart || !model?.points.length) {
    state.homeTrendTooltipBinding = null;
    return;
  }
  const homeModule = chart.closest('.home-module');
  homeModule.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight Home End');
  const svg = chart.querySelector('.area-line');
  const crosshair = chart.querySelector('.home-trend-crosshair');
  const marker = chart.querySelector('.home-trend-marker');
  const tooltip = homeActivityTooltipEl('home-trend-tooltip');
  tooltip.setAttribute('aria-live', 'polite');
  tooltip.setAttribute('aria-atomic', 'true');
  const count = tooltip.querySelector('[data-home-activity-tooltip-count]');
  count.setAttribute('aria-hidden', 'true');
  let exactCount = tooltip.querySelector('.token-number-reading');
  if (!exactCount) {
    exactCount = document.createElement('span');
    exactCount.className = 'token-number-reading';
    tooltip.querySelector('.home-activity-tooltip-row').insertBefore(exactCount, count);
  }
  const date = tooltip.querySelector('[data-home-activity-tooltip-date]');
  let cost = tooltip.querySelector('.home-trend-tooltip-cost');
  if (!cost) {
    cost = document.createElement('span');
    cost.className = 'home-trend-tooltip-cost';
    tooltip.insertBefore(cost, date);
  }
  let pointerX = null;
  let focused = false;
  let selected = -1;
  const dismiss = () => {
    chart.removeAttribute('data-active');
    homeModule.setAttribute('aria-label', t('home.activity'));
    tooltip.dataset.visible = 'false';
    tooltip.setAttribute('aria-hidden', 'true');
    tooltip.style.transform = 'translate(-9999px, -9999px)';
  };
  const hide = () => {
    pointerX = null;
    focused = false;
    dismiss();
  };
  const select = (index) => {
    const rect = svg.getBoundingClientRect();
    if (!(rect.width > 0)) { hide(); return; }
    selected = index;
    const point = model.points[index];
    const daily = points[index];
    const left = `${point.x / model.width * 100}%`;
    crosshair.style.left = left;
    marker.style.left = left;
    marker.style.top = `${point.y / model.height * 100}%`;
    const exactTokens = formatNumber(daily.tokens);
    count.textContent = state.settings?.showExactHomeTrendTokens === true ? exactTokens : formatCompact(daily.tokens);
    exactCount.textContent = exactTokens;
    date.textContent = daily.date;
    const hasCost = daily.cost != null && Number.isFinite(Number(daily.cost));
    cost.textContent = hasCost || Number(daily.unpricedTokens) > 0
      ? usageAttributionRowsApi.compactUsageCostLabel(daily.cost, daily.unpricedTokens,
        (amount) => currencyApi.formatCurrencyFromUsd(amount, currentCurrency())) : '';
    cost.hidden = !cost.textContent;
    homeModule.setAttribute('aria-label', `${t('home.activity')} · ${t('home.trend')} · ${exactTokens} tokens${cost.textContent ? ` · ${cost.textContent}` : ''} · ${daily.date}`);
    chart.setAttribute('data-active', 'true');
    tooltip.dataset.visible = 'true';
    tooltip.setAttribute('aria-hidden', 'false');
    const tipRect = tooltip.getBoundingClientRect();
    const anchorX = rect.left + point.x / model.width * rect.width;
    const anchorY = rect.top + point.y / model.height * rect.height;
    const pad = 6;
    const gap = 9;
    const xPos = Math.max(pad, Math.min(window.innerWidth - pad - tipRect.width, anchorX - tipRect.width / 2));
    const aboveY = anchorY - gap - tipRect.height;
    const yPos = Math.max(pad, Math.min(window.innerHeight - pad - tipRect.height,
      aboveY >= pad ? aboveY : anchorY + gap));
    tooltip.style.transform = `translate(${Math.round(xPos)}px, ${Math.round(yPos)}px)`;
  };
  const showAt = (clientX) => {
    if (!model.points.length) { hide(); return; }
    const rect = svg.getBoundingClientRect();
    if (!(rect.width > 0)) { hide(); return; }
    pointerX = clientX;
    const first = model.points[0].x;
    const last = model.points[model.points.length - 1].x;
    const x = (clientX - rect.left) / rect.width * model.width;
    select(last === first ? 0 : Math.max(0, Math.min(model.points.length - 1,
      Math.round((x - first) / (last - first) * (model.points.length - 1)))));
  };
  chart.addEventListener('pointerenter', (event) => showAt(event.clientX));
  chart.addEventListener('pointermove', (event) => showAt(event.clientX));
  chart.addEventListener('pointerleave', hide);
  const onFocusIn = (event) => {
    if (event.target !== homeModule) return;
    focused = true;
    pointerX = null;
    select(selected < 0 ? points.length - 1 : selected);
  };
  const onKeyDown = (event) => {
    if (event.target !== homeModule) return;
    const index = event.key === 'ArrowLeft' ? Math.max(0, selected - 1)
      : event.key === 'ArrowRight' ? Math.min(points.length - 1, selected + 1)
        : event.key === 'Home' ? 0 : event.key === 'End' ? points.length - 1 : null;
    if (index === null) return;
    event.preventDefault();
    pointerX = null;
    focused = true;
    select(index);
  };
  const onFocusOut = (event) => {
    if (event.target !== homeModule) return;
    focused = false;
    if (pointerX == null) dismiss();
  };
  homeModule.addEventListener('focusin', onFocusIn);
  homeModule.addEventListener('keydown', onKeyDown);
  homeModule.addEventListener('focusout', onFocusOut);
  els.homePanel.addEventListener('scroll', hide);
  state.homeTrendTooltipBinding = { chart, hide, dispose() {
    hide();
    homeModule.removeEventListener('focusin', onFocusIn);
    homeModule.removeEventListener('keydown', onKeyDown);
    homeModule.removeEventListener('focusout', onFocusOut);
    els.homePanel.removeEventListener('scroll', hide);
    homeModule.removeAttribute('aria-keyshortcuts');
  }, update(nextModel, nextPoints) {
    const date = points[selected]?.date;
    model = nextModel;
    points = nextPoints;
    if (!model.points.length) { hide(); return; }
    selected = points.findIndex(point => point.date === date);
    if (selected < 0) selected = points.length - 1;
    if (pointerX != null) showAt(pointerX);
    else if (focused) select(selected);
  } };
}

function hideHomeTrendTooltip() {
  state.homeTrendTooltipBinding?.hide();
}

const rendererDom = window.TokenMonitorDomReconcile.create({ nodesFor: node => pluginContent?.nodesFor(node) || [] });
let homeActivityScroller = null;
function homeHeatmapCanvas(heatmap) {
  const canvas = document.createElement('div');
  canvas.className = 'home-activity-canvas';
  // The mounted canvas updates its SVG only when its drawing inputs change.
  canvas.dataset.domIsland = 'home-activity';
  window.TokenMonitorDomReconcile.data(canvas, heatmap);
  return canvas;
}

function updateHomeActivity() {
  const scroller = els.homePanel.querySelector('.home-activity-scroll');
  const canvas = els.homePanel.querySelector('.home-module-trends .home-activity-canvas');
  if (canvas) {
    const dom = window.TokenMonitorDomReconcile;
    const heatmap = dom.data(canvas);
    if (dom.data(canvas.firstElementChild) !== heatmap) {
      const next = document.createElement('template');
      next.innerHTML = heatmap.markup;
      dom.data(next.content.firstElementChild, heatmap);
      rendererDom.reconcileChildren(canvas, [...next.content.children]);
    }
  }
  const reveal = () => animateHomeHistoryVisuals(scroller,
    scroller.querySelector('.home-activity-canvas'), scroller.closest('.home-module').querySelector('.home-area-chart'));
  if (scroller !== homeActivityScroller) {
    hideHomeActivityTooltip();
    state.homeActivityResizeObserver?.disconnect();
    state.homeActivityResizeObserver = null;
    state.homeActivityHoverTeardown = null;
    state.homeActivityTooltipUpdate = null;
    homeActivityScroller = scroller;
    if (scroller) {
      setupHomeActivityScroller(scroller, reveal);
      setupHomeActivityHover(scroller);
    }
  }
  if (scroller) applyHomeActivityScroll(scroller);
  if (scroller && state.animateChartsOnRender && scroller.clientWidth > 0) reveal();
  state.homeActivityTooltipUpdate?.();
  const trendChart = els.homePanel.querySelector('.home-area-chart');
  const trendData = trendChart && window.TokenMonitorDomReconcile.data(trendChart);
  bindHomeTrendTooltip(trendChart, trendData?.model, trendData?.points);
}

function renderHomeTrendsModule() {
  const charts = window.TokenMonitorUsageCharts;
  const historyEnabled = state.settings?.historyEnabled !== false;
  const preview = state.stats?.historyPreview || { daily: [] };
  const history = homeOverviewApi.pickHomeHistory(state.homeHistory, preview);
  const rawDaily = history.daily || [];
  const summary = state.stats?.historyPreview?.summary;
  const hasLifetimeActivity = summary?.activeDaysComplete === true && summary.activeDays > 0;
  if (!historyEnabled || (rawDaily.length === 0 && !hasLifetimeActivity)) {
    const pending = historyEnabled && (state.trendsActivating || state.stats?.nativeRangesPending === true);
    const module = homeGhostModule('trends', t('home.activity'), 'trends', {
      reason: t(!historyEnabled ? 'home.historyDisabled' : pending ? 'home.historyLoading' : 'home.noHistory'),
      pending
    });
    if (!historyEnabled) {
      const action = document.createElement('button');
      action.type = 'button';
      action.className = 'home-module-empty-action';
      action.textContent = t('home.enableHistory');
      action.addEventListener('click', (event) => {
        event.stopPropagation();
        openTrendCollectionSettings();
      });
      module.querySelector('.home-module-meta').after(action);
    }
    return module;
  }
  // The snapshot's today bucket lags the live headline total between history ticks;
  // patch today's tokens with the live period total (like the trends sparkline's
  // patchTodayBar) so the heatmap and trend line match the number shown above them.
  // The key must be the LOCAL day: the period being patched in is local-day scoped.
  const today = charts.localDayKey();
  const todayPeriod = state.stats?.periods?.today;
  const points = homeOverviewApi.patchDailyToday(
    rawDaily,
    today,
    Number(todayPeriod?.totalTokens || 0),
    Number(todayPeriod?.costUsd || 0),
    Number(todayPeriod?.unpricedTokens || 0)
  );
  const activityLayout = homeOverviewApi.homeActivityHeatmapLayout();
  const heatMetric = state.settings?.heatmapMetric || 'cost';
  // Stats pushes can carry fresh copies of the same history. Key the heatmap
  // by what it draws so unrelated changes skip both SVG creation and DOM diffing.
  const signature = JSON.stringify([
    today, heatMetric, currentLocale(), points.map(row => [row?.date, row?.tokens, row?.cost])
  ]);
  let heatmap = state.homeActivityHeatmap;
  if (heatmap?.signature !== signature) {
    const intensityField = heatMetric === 'cost' ? 'costIntensity' : 'tokenIntensity';
    const intensityPoints = dailyWithHeatIntensity(points).map((p) => ({
      ...p,
      intensity: Number(p[intensityField] ?? p.intensity ?? 0)
    }));
    const activity = charts.rollingYearHeatmap(intensityPoints, {
      endDate: today,
      cell: activityLayout.cell,
      gap: activityLayout.gap
    });
    heatmap = state.homeActivityHeatmap = {
      signature,
      cells: activity.cells,
      markup: charts.heatmapSvg(activity, {
        monthLabel: (month) => compactMonthLabel(month.label),
        radius: activityLayout.radius,
        glowFilterId: 'homeActivityHeatGlow',
        spotlightId: 'homeActivitySpotlight',
        spotlightRadius: 82
      })
    };
  }
  const activeDaysPresentation = homeOverviewApi.homeActiveDaysPresentation({
    requestedWindow: state.settings?.homeActiveDaysWindow || 'all',
    summary,
    cells: heatmap.cells,
    rollingComplete: state.homeHistory != null
      && state.homeHistoryLoadedSignature === homeOverviewApi.homeHistorySignature(state.stats)
  });
  const activeDaysWindow = activeDaysPresentation.window;
  const displayActiveDays = activeDaysPresentation.count;
  const activeDaysLabel = displayActiveDays == null ? '' : activeDaysWindow === 'year'
    ? t('home.activeDaysYear', { count: displayActiveDays })
    : t('home.activeDays', { count: displayActiveDays });
  const { module, body } = homeModuleShell('trends', t('home.activity'), 'trends', activeDaysLabel);
  const activityScroll = document.createElement('div');
  activityScroll.className = 'home-activity-scroll';
  activityScroll.tabIndex = 0;
  activityScroll.setAttribute('role', 'region');
  activityScroll.setAttribute('aria-label', t('home.activityScroll'));
  activityScroll.append(homeHeatmapCanvas(heatmap));
  const linePoints = charts.clampDaily(points, 45);
  const trendSummary = homeOverviewApi.homeTrendSummary(linePoints);
  const longRangePeak = homeOverviewApi.longRangePeakDayTokens({
    historySummary: history.summary,
    daily: points
  });
  const trendHead = document.createElement('div');
  trendHead.className = 'home-trend-head';
  const trendTitle = document.createElement('span');
  trendTitle.textContent = t('home.trend');
  const trendMeta = document.createElement('span');
  trendMeta.className = 'home-module-meta';
  trendMeta.textContent = t('home.peakTokens', { value: formatCompact(longRangePeak) });
  trendHead.append(trendTitle, trendMeta);
  const model = charts.areaLineChart(linePoints, { width: 300, height: 70, padTop: 4, padRight: 3, padBottom: 4, padLeft: 3, metric: 'tokens', curve: true });
  const plot = document.createElement('div');
  plot.className = 'home-trend-plot';
  const chart = document.createElement('div');
  chart.className = 'home-area-chart';
  chart.innerHTML = charts.areaLineSvg(model);
  const crosshair = document.createElement('div');
  crosshair.className = 'home-trend-crosshair';
  const marker = document.createElement('div');
  marker.className = 'home-trend-marker';
  chart.append(crosshair, marker);
  window.TokenMonitorDomReconcile.data(chart, { model, points: linePoints });
  plot.append(chart);
  const dates = document.createElement('div');
  dates.className = 'home-trend-dates';
  for (const date of trendSummary.dates) {
    const label = document.createElement('span');
    label.className = 'home-trend-date';
    label.textContent = trendShortLabel(date, 'date');
    dates.append(label);
  }
  body.append(activityScroll, trendHead, plot, dates);
  return module;
}

// A plugin view on Home: the shell is ours, the body is the plugin's resolved
// view, repainted in place by plugin pushes without re-rendering Home.
function renderHomePluginModule(id) {
  const option = homeModuleOptions().find((entry) => entry.id === id);
  const ref = pluginPlacementsApi.refFromHomeToken(id);
  const existing = [...els.homePanel.children].find(node => node.dataset.pluginRef === ref);
  if (existing) {
    existing.setAttribute('aria-label', option?.label || ref);
    const label = existing.querySelector('.home-module-label'); if (label) label.textContent = option?.label || ref;
    const meta = existing.querySelector('.home-module-meta'); if (meta) meta.textContent = option?.pluginName || '';
    return existing;
  }
  const { module, body } = homeModuleShell('plugin', option?.label || ref, null, option?.pluginName || '');
  module.dataset.pluginRef = ref;
  const mount = document.createElement('div');
  mount.className = 'home-plugin-body';
  body.append(mount);
  pluginViewHost?.mount(mount, ref, 'home');
  return module;
}

// Home modules that read the selected range; the others stay live while it loads.
const HOME_PERIOD_MODULE_TITLES = { tool: 'home.tools', model: 'home.models', device: 'home.devices' };
// Before the first snapshot every usage module waits on it; limits and plugins stay live.
const HOME_USAGE_MODULE_TITLES = { ...HOME_PERIOD_MODULE_TITLES, session: 'home.sessions', trends: 'home.activity' };

function widgetSubscriptionUsageCostUsd(providerId) {
  const id = String(providerId || '').trim().toLowerCase();
  if (!id || subscriptionApi.isCustomProvider(id)) return null;
  const costs = state.stats?.periods?.month?.clientCosts || {};
  let total = 0;
  for (const [client, value] of Object.entries(costs)) {
    if (window.TokenMonitorLimitProviders.limitProviderForClient(client) !== id) continue;
    total += Number(value) || 0;
  }
  return total > 0 ? total : null;
}

// Usage at API prices behind the subscriptions, over the window the hero shows.
// A year or the whole span reads the monthly history; until that has loaded the
// line is left out rather than set against a single month of usage.
function widgetSubscriptionValue(list, today, scope) {
  const monthly = state.homeHistory?.monthly;
  if (scope !== 'month') {
    // Asks only when the history signature has moved, so it is safe on every render.
    void loadHomeHistory();
    if (!(Array.isArray(monthly) && monthly.length > 0)) return null;
  }
  const monthClientCosts = state.stats?.periods?.month?.clientCosts || {};
  const providerOf = (client) => window.TokenMonitorLimitProviders.limitProviderForClient(client);
  return subscriptionApi.subscriptionValue(list, {
    scope,
    today,
    currencyApi,
    usageUsd: (providerId, from) => subscriptionApi.providerUsageUsd({ providerId, from, today, monthClientCosts, monthly, daily: state.homeHistory?.daily, providerOf })
  });
}

// The hero's figures follow a scope switch the way the headline follows a
// period switch: counted or rolled, per the number-animation setting. The page
// is rebuilt on every render, so what each figure last read is kept by name and
// the motion starts once the new page is in place.
const subscriptionFigures = new Map();
let subscriptionFigurePlays = [];
function subscriptionFigure(el, key, value, format = subscriptionTotalText) {
  const text = format(value);
  const previous = subscriptionFigures.get(key);
  subscriptionFigures.set(key, { value, text });
  el.textContent = text;
  if (!previous || previous.text === text || prefersReducedMotion()) return;
  subscriptionFigurePlays.push(() => {
    if (!el.isConnected) return;
    const settle = tokenNumberAnimationApi.normalize(state.settings?.tokenNumberAnimation) === 'count'
      ? tokenNumberAnimationApi.beginCount(el, previous.value, value, format, { toText: text })
      : (() => {
          el.textContent = previous.text;
          return tokenNumberAnimationApi.beginRoll(el, previous.text, text, value > previous.value, null, null, { period: true });
        })();
    setTimeout(settle, tokenNumberAnimationApi.duration);
  });
}
function playSubscriptionFigures() {
  const plays = subscriptionFigurePlays;
  subscriptionFigurePlays = [];
  for (const play of plays) play();
}

// The editor is a sheet over the whole window, so the page opens it where it
// is rather than sending the user to Settings first.
function openSubscriptionSheet(action, id = '') {
  hideHomeTrendTooltip();
  if (action === 'add') beginSubscriptionAdd();
  else if (action === 'edit' && id) beginSubscriptionEdit(id);
}

// Subscriptions read in the display currency: headline totals as whole units,
// a single record at its own currency's precision.
function subscriptionTotalText(usd) {
  return subscriptionText.usdText(currencyApi, currentCurrency(), usd, { whole: true });
}

function subscriptionSectionHead(label, meta = '', action = null) {
  const head = document.createElement('div');
  head.className = 'subs-head';
  const title = document.createElement('span');
  title.className = 'subs-head-title';
  title.textContent = label;
  head.append(title);
  if (meta) {
    const metaEl = document.createElement('span');
    metaEl.className = 'subs-head-meta';
    metaEl.textContent = meta;
    head.append(metaEl);
  }
  if (action) head.append(action);
  return head;
}

// What a record's own line says: the account it is paid from, or the plan when
// there is no account to name.
function subscriptionRecordTitle(subscription, account, today) {
  if (!subscriptionApi.isBoundSubscription(subscription) && !subscriptionApi.isCustomProvider(subscription.provider)) {
    return t('subscriptions.binding.unbound');
  }
  return subscriptionRowAccountLabel(subscription, account) || subscriptionCurrentPlan(subscription, today).planName || subscriptionText.serviceLabel(subscription, t);
}

function subscriptionTitleIsPlan(subscription, account) {
  return !subscriptionRowAccountLabel(subscription, account) && subscriptionApi.isBoundSubscription(subscription);
}

// The plan a record is on today; its top-level fields are the latest plan,
// which a scheduled switch has not reached yet.
function subscriptionCurrentPlan(subscription, today) {
  return subscriptionApi.currentPeriod(subscription, today) || subscription;
}

// The detail line: cadence and the next date that matters, or for a ledger
// this month's top-ups and the last one.
function subscriptionRecordDetail(subscription, status, account, today) {
  const locale = currentLocale();
  const parts = [];
  if (status === 'topup') {
    parts.push(t('settings.subscriptions.topUpMonthMeta', {
      total: subscriptionText.priceMinorText(currencyApi, subscription.currency, subscriptionApi.topUpMonthMinor(subscription, today))
    }));
    const last = subscriptionApi.lastTopUp(subscription);
    if (last) parts.push(t('settings.subscriptions.topUpLastMeta', { date: subscriptionText.shortDateText(locale, last.date) }));
    return { text: parts.join(' · '), urgent: false };
  }
  parts.push(subscriptionText.frequencyText(t, subscriptionCurrentPlan(subscription, today)));
  if (status === 'ended') {
    const stop = subscriptionApi.coverageStopDate(subscription);
    if (stop) parts.push(t('subscriptions.record.endedOn', { date: subscriptionText.shortDateText(locale, stop) }));
    return { text: parts.join(' · '), urgent: false };
  }
  if (status === 'scheduled') {
    parts.push(t('subscriptions.record.startsOn', { date: subscriptionText.shortDateText(locale, subscriptionApi.scheduledStartDate(subscription, today)) }));
    return { text: parts.join(' · '), urgent: false };
  }
  const endDate = subscriptionApi.coverageEndDate(subscription, today);
  const days = subscriptionApi.daysUntilRenewal(subscription, today);
  if (endDate) {
    const date = subscriptionText.shortDateText(locale, endDate);
    parts.push(t(status === 'cancelling' ? 'settings.subscriptions.endsOn' : 'settings.subscriptions.renewsOn', { date }));
  }
  return { text: parts.join(' · '), urgent: days !== null && days <= 3 };
}

// What a record costs, in its own currency, and per what.
function subscriptionRecordReading(subscription, status, today) {
  if (status === 'topup') {
    const total = subscriptionApi.topUpTotalMinor(subscription);
    return { value: subscriptionText.priceMinorText(currencyApi, subscription.currency, total), aux: t('subscriptions.record.topUpTotal') };
  }
  const plan = subscriptionCurrentPlan(subscription, today);
  return {
    value: subscriptionText.priceMinorText(currencyApi, plan.currency, plan.amountMinor),
    aux: `/ ${subscriptionText.cadenceText(t, plan)}`
  };
}

function subscriptionDatePlusDays(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return shifted.toISOString().slice(0, 10);
}

// The current cycle as a ring with the days left inside; yellow inside three
// days. A plan yet to start counts down to its first day, and a finished one
// shows a stop mark, so the state always sits in the ring's place.
function subscriptionCycleRing(subscription, status, today) {
  const color = subscriptionText.serviceColor(subscription, clientColors);
  if (status === 'ended') {
    const stop = subscriptionApi.coverageStopDate(subscription);
    return subscriptionUi.cycleRing({
      ended: true,
      color,
      title: stop ? t('subscriptions.record.endedOn', { date: subscriptionText.shortDateText(currentLocale(), stop) }) : t('subscriptions.status.ended')
    });
  }
  if (status === 'scheduled') {
    const start = subscriptionApi.scheduledStartDate(subscription, today);
    return subscriptionUi.cycleRing({
      scheduled: true,
      label: String(subscriptionApi.daysBetween(today, start)),
      color,
      title: t('subscriptions.record.startsOn', { date: subscriptionText.shortDateText(currentLocale(), start) })
    });
  }
  if (status !== 'active' && status !== 'cancelling') return null;
  const progress = subscriptionApi.currentCycleProgress(subscription, today);
  const days = subscriptionApi.daysUntilRenewal(subscription, today);
  if (!progress || days === null) return null;
  return subscriptionUi.cycleRing({
    fraction: progress.elapsedDays / progress.totalDays,
    label: String(days),
    urgent: days <= 3,
    color,
    title: subscriptionText.daysText(t, days)
  });
}

// A top-up ledger's remaining balance against what was put in, when the limits
// page reads a balance for the bound account.
function subscriptionBalanceReading(subscription, account, today) {
  const win = (account?.windows || []).find((entry) => isCreditsWindow(entry));
  const balance = win ? creditsAmount(account, win) : null;
  if (balance === null || balance === undefined) return null;
  const currency = String(win.currency || account?.balance?.currency || subscription.currency);
  const poured = subscriptionApi.topUpCreditTotalInCurrency(subscription, currency, currencyApi);
  const projection = subscriptionApi.topUpProjection(subscription, balance, today, { currencyApi, balanceCurrency: currency });
  return {
    text: formatMoney(balance, currency),
    // Points cannot be set against money put in; the balance still shows.
    fraction: poured > 0 && subscriptionApi.isMoneyCurrency(currency, currencyApi) ? Math.max(0, Math.min(1, balance / poured)) : null,
    days: projection?.daysRemaining ?? null
  };
}

function subscriptionRowNode(interactive) {
  const row = document.createElement(interactive ? 'button' : 'div');
  if (interactive) row.type = 'button';
  row.className = 'subs-row';
  return row;
}

function subscriptionRowText(nameText, subText, { nameClass = '', tags = [], urgent = false } = {}) {
  const main = document.createElement('span');
  main.className = 'subs-row-main';
  const name = document.createElement('span');
  name.className = 'subs-row-name';
  const label = document.createElement('span');
  label.textContent = nameText;
  if (nameClass) label.className = nameClass;
  name.append(label, ...tags);
  main.append(name);
  if (subText) {
    const sub = document.createElement('span');
    sub.className = 'subs-row-sub';
    const text = document.createElement('span');
    text.textContent = subText;
    if (urgent) text.className = 'is-urgent';
    sub.append(text);
    main.append(sub);
  }
  return main;
}

function subscriptionReadingNode(value, aux, { urgent = false } = {}) {
  const reading = document.createElement('span');
  reading.className = 'subs-row-reading';
  const valueEl = document.createElement('span');
  valueEl.className = 'subs-row-value';
  valueEl.textContent = value;
  reading.append(valueEl);
  if (aux) {
    const auxEl = document.createElement('span');
    auxEl.className = `subs-row-aux${urgent ? ' is-urgent' : ''}`;
    auxEl.textContent = aux;
    reading.append(auxEl);
  }
  return reading;
}

function subscriptionUpcomingRow(item, { interactive = true } = {}) {
  const { subscription } = item;
  const row = subscriptionRowNode(interactive);
  row.dataset.key = `${subscription.id}:${item.date}`;
  const day = subscriptionText.dayText(currentLocale(), item.date);
  const main = subscriptionRowText(
    subscriptionText.serviceLabel(subscription, t),
    item.ends ? t('subscriptions.upcoming.endsOn', { date: day }) : day,
    { tags: item.planName ? [subscriptionUi.planTag(item.planName)] : [] }
  );
  const value = item.ends ? t('subscriptions.upcoming.ends') : subscriptionText.priceMinorText(currencyApi, item.currency, item.amountMinor);
  row.append(subscriptionTile(subscription, 'sm'), main, subscriptionReadingNode(value, subscriptionText.daysText(t, item.days), { urgent: item.days <= 3 }));
  if (interactive) row.addEventListener('click', () => openSubscriptionSheet('edit', subscription.id));
  return row;
}

// The next 30 days as a line: today at the left, a pin per charge day.
function subscriptionRunway(items, horizonDays = 30) {
  const today = subscriptionApi.todayString();
  const locale = currentLocale();
  const mid = Math.round(horizonDays / 2);
  return subscriptionUi.runway({
    horizonDays,
    todayLabel: t('subscriptions.editor.today'),
    ticks: [
      { days: mid, label: subscriptionText.shortDateText(locale, subscriptionDatePlusDays(today, mid)) },
      { days: horizonDays, label: subscriptionText.shortDateText(locale, subscriptionDatePlusDays(today, horizonDays)) }
    ],
    items: items.map((item) => ({
      days: item.days,
      urgent: item.days <= 3,
      tiles: [subscriptionTile(item.subscription, 'sm')]
    })),
    ariaLabel: t('subscriptions.upcoming.title')
  });
}

function subscriptionAccountCount(group) {
  // Records paid from one account count once; an unbound record is its own.
  return new Set(group.records.map(({ subscription }) => {
    if (!subscriptionApi.isBoundSubscription(subscription)) return subscription.id;
    const binding = subscription.binding || {};
    // A key is the account; the email or name it carried can go stale.
    return binding.accountKey ? `key\0${binding.accountKey}` : ['', binding.accountEmail, binding.profileName].join('\0');
  })).size;
}

function subscriptionAccountRow(record, accounts, today) {
  const { subscription, status } = record;
  const account = subscriptionApi.isBoundSubscription(subscription) ? subscriptionApi.matchProviderAccount(subscription, accounts) : null;
  const unbound = !subscriptionApi.isBoundSubscription(subscription) && !subscriptionApi.isCustomProvider(subscription.provider);
  const row = subscriptionRowNode(true);
  row.classList.add('subs-acc', `is-${status}`);
  row.dataset.key = subscription.id;
  const tags = [];
  const planName = subscriptionCurrentPlan(subscription, today).planName;
  if (planName && !subscriptionTitleIsPlan(subscription, account)) tags.push(subscriptionUi.planTag(planName));
  if (status === 'topup') tags.push(subscriptionUi.planTag(t('settings.subscriptions.kindTopUp'), 'topup'));
  if (unbound) tags.push(subscriptionUi.planTag(t('subscriptions.settings.bind'), 'warn'));
  const detail = subscriptionRecordDetail(subscription, status, account, today);
  let detailText = detail.text;
  const balance = status === 'topup' ? subscriptionBalanceReading(subscription, account, today) : null;
  if (balance) {
    detailText = [t('subscriptions.record.balance', { balance: balance.text }),
      balance.days !== null ? t('subscriptions.record.lastsDays', { days: balance.days }) : ''].filter(Boolean).join(' · ');
  }
  const main = subscriptionRowText(subscriptionRecordTitle(subscription, account, today), detailText, {
    nameClass: unbound ? 'is-unbound' : '',
    tags,
    urgent: detail.urgent
  });
  if (balance?.fraction !== null && balance?.fraction !== undefined) {
    const bar = document.createElement('span');
    bar.className = `subs-acc-balance${balance.fraction < 0.2 ? ' is-low' : ''}`;
    const fill = document.createElement('span');
    fill.style.width = `${(balance.fraction * 100).toFixed(1)}%`;
    bar.append(fill);
    main.append(bar);
  }
  if (subscription.note) {
    const note = document.createElement('span');
    note.className = 'subs-row-sub';
    note.textContent = subscription.note;
    main.append(note);
  }
  const reading = subscriptionRecordReading(subscription, status, today);
  const end = document.createElement('span');
  end.className = 'subs-row-end';
  end.append(subscriptionReadingNode(reading.value, reading.aux));
  const ring = subscriptionCycleRing(subscription, status, today);
  if (ring) end.append(ring);
  else {
    const spacer = document.createElement('span');
    spacer.className = 'subs-ring-spacer';
    end.append(spacer);
  }
  row.append(main, end);
  row.setAttribute('aria-label', [subscriptionText.serviceLabel(subscription, t), main.textContent, reading.value].join(', '));
  row.addEventListener('click', () => openSubscriptionSheet('edit', subscription.id));
  return row;
}

function subscriptionServiceCard(group, accounts, today, paidUsd = 0) {
  const lead = group.records[0].subscription;
  const card = document.createElement('section');
  card.className = `subs-card subs-service${group.ended ? ' is-ended' : ''}`;
  card.dataset.key = group.key;
  const head = document.createElement('div');
  head.className = 'subs-row subs-service-head';
  const facts = [];
  const accountCount = subscriptionAccountCount(group);
  if (accountCount > 1) facts.push(t('subscriptions.group.accounts', { count: accountCount }));
  const usage = group.ended ? null : widgetSubscriptionUsageCostUsd(group.provider);
  const multiple = usage === null ? null : subscriptionApi.valueMultiple(group.monthlyUsd, usage);
  if (multiple !== null) facts.push(t('subscriptions.group.value', { multiple: multiple.toFixed(1) }));
  // What this service has cost so far, beside what it costs a month; for a
  // finished service that total is the only figure left to show.
  if (paidUsd > 0 && group.monthlyUsd > 0) facts.push(t('subscriptions.group.paidTotal', { total: subscriptionTotalText(paidUsd) }));
  const main = subscriptionRowText(subscriptionText.serviceLabel(lead, t), facts.join(' · '));
  head.append(subscriptionTile(lead, 'md'), main);
  if (group.monthlyUsd > 0) {
    head.append(subscriptionReadingNode(subscriptionTotalText(group.monthlyUsd), `/ ${t('settings.subscriptions.unitMonth')}`));
  } else if (paidUsd > 0) {
    head.append(subscriptionReadingNode(subscriptionTotalText(paidUsd), t('subscriptions.group.paidLabel')));
  } else {
    head.append(document.createElement('span'));
  }
  card.append(head);
  // A live service folds its finished records under a count at its foot, as
  // the page folds finished services; a finished service shows them all.
  const ended = group.ended ? [] : group.records.filter(({ status }) => status === 'ended');
  for (const record of group.records) {
    if (!ended.includes(record)) card.append(subscriptionAccountRow(record, accounts, today));
  }
  if (ended.length) {
    const { toggle, body } = subscriptionUi.foldSection({
      label: t('subscriptions.view.endedServices', { count: ended.length }),
      open: state.subscriptionsEndedOpen.has(group.key),
      className: 'subs-acc-fold',
      reducedMotion: prefersReducedMotion,
      onToggle: (open) => {
        if (open) state.subscriptionsEndedOpen.add(group.key);
        else state.subscriptionsEndedOpen.delete(group.key);
      }
    });
    for (const record of ended) body.append(subscriptionAccountRow(record, accounts, today));
    card.append(toggle, body);
  }
  return card;
}

// The hero answers one of three questions — what this costs a month, what has
// gone out this year, what has gone out since the first payment — chosen in the
// title bar's range tabs; the primary total pins above Back to Home like
// TOTAL TOKENS while the share bar, legend and value row scroll with the page.
function subscriptionHero(list, groups, today, spend) {
  const scope = ['month', 'year', 'all'].includes(state.subscriptionsHeroScope) ? state.subscriptionsHeroScope : 'month';
  const monthlyUsd = groups.reduce((total, group) => total + group.monthlyUsd, 0);
  const roi = widgetSubscriptionValue(list, today, scope);
  const [year, month] = today.split('-').map(Number);
  const paid = scope === 'year' ? spend.year : spend.all;
  const totalUsd = scope === 'month' ? monthlyUsd : paid.totalUsd;
  const groupUsd = (group) => (scope === 'month' ? group.monthlyUsd : paid.byGroup[group.key] || 0);
  const eyebrow = document.createElement('div');
  eyebrow.className = 'subs-eyebrow';
  const eyebrowLabel = document.createElement('span');
  eyebrowLabel.textContent = t({ month: 'subscriptions.hero.monthlySpend', year: 'subscriptions.dashboard.yearToDate', all: 'subscriptions.dashboard.lifetime' }[scope]);
  eyebrow.append(eyebrowLabel);
  if (scope === 'month') {
    const eyebrowMonth = document.createElement('span');
    eyebrowMonth.textContent = subscriptionUi.monthTitle(currentLocale(), year, month);
    eyebrow.append(eyebrowMonth);
  }

  const figure = document.createElement('div');
  figure.className = 'subs-hero-figure';
  const amount = document.createElement('div');
  amount.className = 'subs-amount';
  const amountValue = document.createElement('span');
  amountValue.className = 'subs-amount-value';
  subscriptionFigure(amountValue, 'total', totalUsd);
  amount.append(amountValue);
  if (scope === 'month') {
    const amountUnit = document.createElement('span');
    amountUnit.className = 'subs-amount-unit';
    amountUnit.textContent = `/ ${t('settings.subscriptions.unitMonth')}`;
    amount.append(amountUnit);
  }
  const statuses = list.map((entry) => subscriptionApi.subscriptionStatus(entry, today));
  const live = statuses.filter((status) => status === 'active' || status === 'cancelling').length;
  const ledgers = statuses.filter((status) => status === 'topup').length;
  const sub = document.createElement('div');
  sub.className = 'subs-hero-sub';
  const since = spend.since ? spend.since.split('-').map(Number) : null;
  sub.textContent = (scope === 'month'
    ? [
        t('subscriptions.hero.annualized', { total: subscriptionTotalText(monthlyUsd * 12) }),
        t('subscriptions.hero.liveCount', { count: live }),
        ledgers ? t('subscriptions.hero.ledgerCount', { count: ledgers }) : ''
      ]
    : [
        scope === 'year'
          ? t('subscriptions.dashboard.yearToDateSub', { year })
          : since ? t('subscriptions.hero.paidSince', { date: subscriptionUi.monthTitle(currentLocale(), since[0], since[1]) }) : '',
        t('subscriptions.hero.paymentCount', { count: paid.count })
      ]).filter(Boolean).join(' · ');
  figure.append(amount, sub);

  const summary = [eyebrow, figure];
  const paying = groups.filter((group) => groupUsd(group) > 0).sort((a, b) => groupUsd(b) - groupUsd(a));
  if (paying.length) {
    summary.push(subscriptionUi.shareBar(paying.map((group) => ({
      weight: groupUsd(group),
      color: subscriptionText.serviceColor(group.records[0].subscription, clientColors)
    }))));
    const legend = document.createElement('div');
    legend.className = 'subs-legend';
    for (const group of paying.slice(0, 4)) {
      const item = document.createElement('span');
      item.className = 'subs-legend-item';
      const label = document.createElement('span');
      label.textContent = subscriptionTotalText(groupUsd(group));
      item.append(subscriptionTile(group.records[0].subscription, 'xs'), label);
      item.setAttribute('aria-label', `${subscriptionText.serviceLabel(group.records[0].subscription, t)} ${label.textContent}`);
      legend.append(item);
    }
    if (paying.length > 4) {
      const more = document.createElement('span');
      more.className = 'subs-legend-item subs-legend-more';
      more.textContent = `+${paying.length - 4}`;
      legend.append(more);
    }
    summary.push(legend);
  }

  const details = document.createElement('section');
  details.className = 'subs-card subs-hero';

  if (roi) {
    const row = document.createElement('div');
    row.className = 'subs-roi';
    const label = document.createElement('span');
    label.className = 'subs-roi-label';
    const labelText = document.createElement('span');
    labelText.textContent = t('subscriptions.hero.usageValue');
    const labelValue = document.createElement('strong');
    subscriptionFigure(labelValue, 'usage', roi.usageUsd);
    label.append(labelText, labelValue);
    const value = document.createElement('span');
    value.className = `subs-roi-value${roi.multiple >= 1 ? ' is-good' : ''}`;
    const multiple = document.createElement('strong');
    subscriptionFigure(multiple, 'multiple', roi.multiple, (current) => `${current.toFixed(1)}×`);
    const caption = document.createElement('span');
    caption.textContent = t('subscriptions.hero.valueMultiple');
    value.append(multiple, caption);
    row.append(label, value);
    details.append(row);
  }
  return { summary, details: details.childNodes.length ? details : null };
}

// The last twelve months as each month's share of what was running, stacked by
// service in the colours the hero uses.
function subscriptionSpendBars(list, groups, today) {
  const colorByKey = new Map(groups.map((group) => [group.key, subscriptionText.serviceColor(group.records[0].subscription, clientColors)]));
  const history = subscriptionApi.monthlySpendHistory(list, currencyApi, 12, today);
  return subscriptionUi.spendBars({
    ariaLabel: t('subscriptions.chart.title'),
    columns: history.map((bucket, index) => {
      const month = Number(bucket.month.slice(5, 7));
      return {
        value: bucket.totalUsd,
        valueText: bucket.totalUsd > 0 ? subscriptionTotalText(bucket.totalUsd) : '',
        label: String(month),
        current: index === history.length - 1,
        segments: Object.entries(bucket.byProvider || {}).map(([key, usd]) => ({
          weight: usd,
          color: colorByKey.get(key.startsWith('custom:') ? key.toLowerCase() : key) || ''
        }))
      };
    })
  });
}

function renderHomeSubscriptionsModule() {
  const list = subscriptionList();
  // Unobtrusive when empty: don't take space on Home until the user records a subscription.
  if (list.length === 0) return null;
  const today = subscriptionApi.todayString();
  const monthlyUsd = subscriptionApi.monthlyTotalUsd(list, currencyApi, today);
  const meta = `${subscriptionTotalText(monthlyUsd)} / ${t('settings.subscriptions.unitMonth')}`;
  const { module, body } = homeModuleShell('subscriptions', t('home.subscriptions'), 'subscriptions', meta);
  const upcoming = subscriptionApi.upcomingCharges(list, today, 30);
  if (upcoming.length === 0) {
    const quiet = document.createElement('div');
    quiet.className = 'subs-row subs-upcoming-empty';
    const text = document.createElement('span');
    text.className = 'subs-row-sub';
    text.textContent = t('subscriptions.upcoming.empty');
    quiet.append(text);
    body.append(quiet);
    return module;
  }
  const runway = document.createElement('div');
  runway.className = 'home-subs-runway';
  runway.append(subscriptionRunway(upcoming));
  body.append(runway);
  // The module itself is the link to the page; rows here are not buttons.
  const count = homeModulePreferencesApi.homeModuleCount(state.settings, 'subscriptions') || 3;
  for (const item of upcoming.slice(0, count)) body.append(subscriptionUpcomingRow(item, { interactive: false }));
  return module;
}

function syncSubscriptionScopeTabs() {
  const nav = els.subscriptionScopeTabs;
  if (!nav) return;
  const tabs = [...nav.querySelectorAll('.tab')];
  const index = Math.max(0, tabs.findIndex((tab) => tab.dataset.scope === state.subscriptionsHeroScope));
  tabs.forEach((tab, i) => {
    tab.classList.toggle('active', i === index);
    tab.setAttribute('aria-pressed', String(i === index));
  });
  nav.style.setProperty('--period-index', String(index));
}

function renderSubscriptionsPanel() {
  const panel = els.subscriptionsPanel;
  if (!panel) return;
  syncSubscriptionScopeTabs();
  const today = subscriptionApi.todayString();
  const list = subscriptionList();
  const frag = document.createDocumentFragment();

  if (list.length === 0) {
    const emptySpend = {
      since: null,
      year: { totalUsd: 0, count: 0, byGroup: {} },
      all: { totalUsd: 0, count: 0, byGroup: {} }
    };
    const { summary } = subscriptionHero(list, [], today, emptySpend);
    els.subscriptionTotalPanel?.replaceChildren(...summary);
    els.subscriptionTotalPanel?.classList.remove('hidden');

    const empty = document.createElement('section');
    empty.className = 'subs-card subs-empty-card';
    const title = document.createElement('div');
    title.className = 'home-empty-title';
    title.textContent = t('subscriptions.empty.title');
    const body = document.createElement('div');
    body.className = 'home-empty-body';
    body.textContent = t('subscriptions.empty.body');
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'home-empty-action';
    add.dataset.icon = 'plus';
    add.textContent = t('settings.subscriptions.add');
    add.addEventListener('click', () => openSubscriptionSheet('add'));
    empty.append(title, body, add);

    const ghostWrap = document.createElement('div');
    ghostWrap.className = 'subs-empty-ghost';
    ghostWrap.setAttribute('aria-hidden', 'true');
    ghostWrap.append(subscriptionSectionHead(t('subscriptions.view.services'), ''));
    const ghostList = document.createElement('div');
    ghostList.className = 'ghost-list subs-ghost-list';
    ghostList.append(
      subscriptionUi.ghostServiceCard({ size: 'md', rows: 2 }),
      subscriptionUi.ghostServiceCard({ size: 'md', rows: 1 })
    );
    ghostWrap.append(ghostList);

    frag.append(empty, ghostWrap);
    // Focus on a record that is gone moves to the one thing left to do.
    const hadFocus = panel.contains(document.activeElement);
    panel.replaceChildren(frag);
    if (hadFocus) add.focus({ preventScroll: true });
    playSubscriptionFigures();
    return;
  }

  const accounts = subscriptionAccountChoices().map((choice) => choice.provider);
  const groups = subscriptionApi.groupSubscriptionsByService(list, currencyApi, today);

  const since = subscriptionApi.firstPaidDate(list, today);
  const spend = {
    since,
    year: subscriptionApi.paidBetween(list, currencyApi, `${today.slice(0, 4)}-01-01`, today, today),
    all: subscriptionApi.paidBetween(list, currencyApi, since || today, today, today)
  };

  // The money at a glance — a month, this year or to date — pins above Back to
  // Home like TOTAL TOKENS so it stays anchored while scrolling or opening
  // Settings; the value row stays in the scrollable panel.
  const { summary, details } = subscriptionHero(list, groups, today, spend);
  els.subscriptionTotalPanel?.replaceChildren(...summary);
  els.subscriptionTotalPanel?.classList.remove('hidden');
  if (details) frag.append(details);

  const upcoming = subscriptionApi.upcomingCharges(list, today, 30);
  if (upcoming.length) {
    frag.append(subscriptionSectionHead(t('subscriptions.upcoming.title'), t('subscriptions.upcoming.next30', { total: subscriptionTotalText(subscriptionApi.upcomingChargesUsd(list, currencyApi, today, 30)) })));
    const card = document.createElement('section');
    card.className = 'subs-card subs-upcoming';
    card.append(subscriptionRunway(upcoming));
    for (const item of upcoming.slice(0, 3)) card.append(subscriptionUpcomingRow(item));
    frag.append(card);
  }

  const live = groups.filter((group) => !group.ended);
  const ended = groups.filter((group) => group.ended);
  // Adding sits on the list it adds to, small like a service group's own add,
  // rather than as a button at the foot of a long page.
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'subscription-group-add subs-head-add';
  add.textContent = '+';
  add.setAttribute('aria-label', t('settings.subscriptions.add'));
  add.addEventListener('click', () => openSubscriptionSheet('add'));
  frag.append(subscriptionSectionHead(t('subscriptions.view.services'), t('subscriptions.view.servicesMeta', { services: live.length, records: list.length }), add));
  for (const group of live) frag.append(subscriptionServiceCard(group, accounts, today, spend.all.byGroup[group.key]));
  if (ended.length) {
    const { toggle, body } = subscriptionUi.foldSection({
      label: t('subscriptions.view.endedServices', { count: ended.length }),
      lead: subscriptionUi.tileStack(ended.map((group) => subscriptionTile(group.records[0].subscription, 'xs')), 4),
      open: state.subscriptionsShowEnded === true,
      className: 'subs-services-fold',
      reducedMotion: prefersReducedMotion,
      onToggle: (open) => { state.subscriptionsShowEnded = open; }
    });
    for (const group of ended) body.append(subscriptionServiceCard(group, accounts, today, spend.all.byGroup[group.key]));
    frag.append(toggle, body);
  }

  frag.append(subscriptionSectionHead(t('subscriptions.chart.title'), t('subscriptions.chart.months', { count: 12 })));
  const chartCard = document.createElement('section');
  chartCard.className = 'subs-card subs-spend';
  chartCard.append(subscriptionSpendBars(list, groups, today));
  frag.append(chartCard);

  // A redraw replaces every control; keyboard focus stays on the same one,
  // found by the record it belongs to, or by its place among its kind.
  const active = panel.contains(document.activeElement) ? /** @type {HTMLElement} */ (document.activeElement) : null;
  const activeKey = active?.closest('[data-key]')?.getAttribute('data-key') || '';
  const activeClass = active?.classList.length ? `.${[...active.classList].map((name) => CSS.escape(name)).join('.')}` : '';
  const activeIndex = activeClass ? [...panel.querySelectorAll(activeClass)].indexOf(/** @type {HTMLElement} */ (active)) : -1;
  const scrollTop = panel.scrollTop;
  panel.replaceChildren(frag);
  panel.scrollTop = scrollTop;
  if (activeClass) {
    const scope = activeKey ? panel.querySelector(`[data-key="${CSS.escape(activeKey)}"]`) : null;
    const same = scope ? (scope.matches(activeClass) ? scope : scope.querySelector(activeClass)) : panel.querySelectorAll(activeClass)[activeIndex];
    /** @type {HTMLElement | null | undefined} */ (same)?.focus({ preventScroll: true });
  }
  playSubscriptionFigures();
}

function widgetNode(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function widgetColor(key, fallback) {
  const id = String(key).toLowerCase();
  if (/claude|anthropic/.test(id)) return 'var(--brand-claude)';
  if (/gemini|antigravity|google/.test(id)) return 'var(--brand-gemini)';
  if (/codex|openai|gpt/.test(id)) return 'var(--brand-codex)';
  if (/grok|xai/.test(id)) return 'var(--brand-grok)';
  if (/deepseek|dsh/.test(id)) return 'var(--brand-dsh)';
  return fallback || 'var(--secondary)';
}

function widgetTokens(value) {
  return compactTokenApi.formatCompactTokens(value, effectiveCompactTokenUnits(), currentLocale(), { style: 'tray' });
}

function widgetCost(cost, unpricedTokens) {
  const node = widgetNode('span', 'widget-cost', cost == null || (unpricedTokens > 0 && !cost) ? '—' : formatCost(cost));
  node.title = t('widget.cost');
  return node;
}

function widgetPeriodLabel() {
  return t(state.period === 'allTime' ? 'widget.allTime' : periodLabelKey(state.period));
}

function widgetAccountRows({ rows, activeAlias, unmappedCount }, showUnused) {
  const used = rows.filter(account => account.tokens > 0 || account.costUsd > 0);
  const nodes = used.map(account => {
    const row = widgetNode('div', 'widget-account');
    const label = widgetNode('span', 'account-label', account.unattributed ? t('antigravity.accountUsage.unattributed') : account.label);
    label.title = label.textContent;
    if (account.key === activeAlias && !account.unattributed) row.append(widgetNode('i', 'widget-dot'));
    const tokens = widgetNode('b', '', widgetTokens(account.tokens));
    tokens.title = formatNumber(account.tokens);
    row.classList.toggle('unattributed', account.unattributed);
    row.append(label, widgetNode('span', 'account-share', (account.share * 100).toFixed(1) + '%'), tokens, widgetCost(account.costUsd));
    return row;
  });
  if (showUnused && state.period === 'today' && !state.periodLoadingReason) {
    const aliases = state.stats?.antigravityAccounts?.aliases || Object.values(state.settings?.antigravityAccountAliases || {});
    const unused = aliases.filter(alias => alias && !used.some(account => account.key === alias));
    if (unused.length) nodes.push(widgetNode('div', 'widget-unused', t('widget.unused', { names: unused.join(' · ') })));
  }
  if (unmappedCount) {
    const button = widgetNode('button', 'antigravity-usage-hint', t('widget.unmapped', { count: unmappedCount }));
    button.type = 'button';
    button.addEventListener('click', () => { void window.tokenMonitor.openConfig(); });
    nodes.push(button);
  }
  return nodes;
}

function widgetReset(quota, percent = quota.remainingPercent) {
  const remaining = limitProviderPresentationApi.limitResetRemainingMs(quota.resetsAt);
  if (remaining == null) return percent === 0 ? t('widget.empty') : quota.resetDescription || '—';
  const minutes = Math.max(1, Math.ceil(remaining / 60000));
  const hours = Math.floor(minutes / 60);
  const time = hours >= 24 ? t('widget.days', { days: Math.floor(hours / 24), hours: hours % 24 })
    : hours > 0 ? t('widget.hours', { hours, minutes: minutes % 60 })
      : t('widget.minutes', { minutes });
  return t('widget.reset', { time });
}

function quotaRing(percent) {
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ring.setAttribute('viewBox', '0 0 54 54');
  ring.setAttribute('aria-hidden', 'true');
  ring.innerHTML = '<circle cx="27" cy="27" r="24.5"/><circle cx="27" cy="27" r="24.5" pathLength="100"/>';
  if (percent > 0) ring.lastChild.setAttribute('stroke-dasharray', Math.min(100, percent) + ' 100');
  else ring.lastChild.remove();
  return ring;
}

function renderWidgetQuotas() {
  const accounts = state.stats && enabledLimitProviderSet().size ? homeLimitRows(true) : [];
  const lanes = accounts.flatMap(({ providerId, windows, color }) => windows.flatMap(quota => {
    const disabledAntigravityLane = providerId === 'antigravity' && quota.remainingPercent == null && quota.showMeter === false;
    const percent = disabledAntigravityLane ? 0 : quota.remainingPercent;
    if (percent == null && !quota.value && !isCreditsWindow(quota)) return [];
    const pool = providerId === 'antigravity' && limitProviderPresentationApi.antigravityQuotaWindow(quota);
    const group = pool ? pool.groupLabel.replace(/^Claude.*$/i, 'Claude') : clientLabels[providerId] || providerId;
    const cycle = quota.kind === 'weekly' ? t('widget.week') : quota.windowMinutes === 300 || quota.kind === 'session' && !quota.windowMinutes ? '5h' : homeLimitWindowLabel(quota, providerId, windows);
    const label = quota.additional ? homeLimitWindowLabel(quota, providerId, windows) : group + ' ' + cycle;
    const rank = providerId === 'codex' ? 0 : providerId === 'antigravity' ? (/claude/i.test(group) ? 2 : 1) : 3;
    return [{ quota, percent, label, rank, color: widgetColor(group, color) }];
  })).sort((left, right) => left.rank - right.rank);
  const rings = document.getElementById('quotaRings');
  const micro = document.getElementById('capsuleQuotas');
  els.widgetQuotaZone.hidden = !lanes.length;
  document.getElementById('quotaHeading').textContent = accounts.some(account => account.providerId === 'codex') ? 'Codex' : '';
  const badge = document.getElementById('activeAccount');
  const provider = desktopLimitRecords().find(record => record.provider === 'antigravity');
  badge.hidden = !accounts.some(account => account.providerId === 'antigravity');
  const email = provider?.accountEmail;
  const identity = state.stats?.antigravityAccounts?.activeAlias || antigravityQuotaAlias(provider)
    || (state.settings?.maskLimitAccountEmails && email ? accountIdentityApi.maskEmailAddress(email) : email);
  badge.textContent = ['Antigravity', identity].filter(Boolean).join(' · ');
  rings.style.setProperty('--columns', Math.max(1, lanes.length));
  micro.classList.toggle('dense', lanes.length > 5);
  const cards = [];
  const pills = [];
  for (const { quota, percent, label, color } of lanes) {
    const low = percent != null && percent <= 20;
    const value = quota.value || (isCreditsWindow(quota) ? formatHomeLimitWindowValue(quota, false) : formatPercent(percent));
    const reset = widgetReset(quota, percent);
    const card = widgetNode('div', 'ring-card widget-card');
    const pill = widgetNode('span', 'micro-quota');
    for (const node of [card, pill]) {
      node.classList.toggle('low', low);
      node.style.setProperty('--brand', color);
      node.title = [label, value, reset].join(' · ');
    }
    const gauge = widgetNode('div', 'quota-gauge');
    gauge.append(quotaRing(percent), widgetNode('strong', '', value));
    card.append(widgetNode('b', 'quota-label', label), gauge, widgetNode('span', 'quota-reset', reset));
    pill.append(quotaRing(percent), value);
    cards.push(card);
    pills.push(pill);
  }
  rendererDom.reconcileChildren(rings, cards);
  rendererDom.reconcileChildren(micro, pills);
}

function renderWidgetHeatmap() {
  const grid = document.getElementById('widgetHeatmap');
  const localDay = window.TokenMonitorUsageCharts.localDayKey;
  const date = new Date();
  const today = localDay(date);
  if (state.settings?.historyEnabled === false) widgetHeatCache.clear();
  const daily = state.settings?.historyEnabled === false ? [] : homeOverviewApi.pickHomeHistory(state.homeHistory, state.mode === 'local' ? state.stats?.historyPreview : null)?.daily || [];
  if (daily.length) {
    widgetHeatCache = new Map(daily.map(row => [String(row.date || '').slice(0, 10), Number(row.tokens || 0)]));
  }
  const totals = new Map(widgetHeatCache);
  if (state.mode === 'local' && state.stats && state.settings?.historyEnabled !== false) totals.set(today, state.stats.periods?.today?.totalTokens || 0);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - date.getDay() - 25 * 7);
  const cells = [];
  const months = [];
  const monthFormat = new Intl.DateTimeFormat(currentLocale(), { month: 'short' });
  for (let index = 0; index < 182; index++) {
    const key = localDay(date);
    if (!index || date.getDate() === 1) {
      const column = Math.min(24, Math.floor(index / 7) + 1);
      if (months.length && column - Number(months.at(-1).style.gridColumnStart) < 3) months.pop();
      const month = widgetNode('span', '', monthFormat.format(date));
      month.style.gridColumnStart = String(column);
      months.push(month);
    }
    cells.push({ key, tokens: totals.get(key) || 0 });
    date.setDate(date.getDate() + 1);
  }
  const signature = JSON.stringify([today, currentLocale(), effectiveCompactTokenUnits(), cells]);
  if (signature === widgetHeatSignature) return;
  widgetHeatSignature = signature;
  grid.replaceChildren(...dailyWithHeatIntensity(cells).map(({ key, tokens, tokenIntensity }) => {
    const cell = widgetNode('i', 'heat-' + tokenIntensity);
    if (key <= today) cell.title = key + ' · ' + widgetTokens(tokens);
    else cell.classList.add('future');
    return cell;
  }));
  document.getElementById('widgetMonths').replaceChildren(...months);
}

let widgetHeatSignature = '';
let widgetHeatCache = new Map();

function renderWidgetOverview(period) {
  if (state.stats && state.settings?.historyEnabled !== false) void loadHomeHistory();
  const total = period.totalTokens || 0;
  const loading = state.periodLoadingReason || state.stats?.pendingPeriods?.includes(state.period);
  const figure = document.getElementById('widgetTotal');
  document.getElementById('widgetPeriod').textContent = widgetPeriodLabel() + ' TOKENS';
  figure.textContent = loading ? '—' : state.settings?.showCompactTotalTokens === false ? formatNumber(total) : widgetTokens(total);
  figure.title = loading ? '' : formatNumber(total);
  const meta = [];
  if (state.period === 'month' || state.period === 'allTime') meta.push(t(periodLabelKey('today')) + ' ' + widgetTokens(state.stats?.periods?.today?.totalTokens));
  if (total && period.cacheReadTokens != null) meta.push(t('widget.cache', { value: formatPercent(period.cacheReadTokens * 100 / total) }));
  document.getElementById('widgetMeta').replaceChildren(widgetCost(loading ? null : period.costUsd, period.unpricedTokens), loading ? '' : meta.join(' · '));
  const tools = loading ? [] : toolRowsForPeriod(period).filter(row => row.value > 0).sort((left, right) => right.value - left.value);
  const legend = [];
  const bars = tools.map(row => {
    const color = widgetColor(row.key, row.color);
    const bar = widgetNode('i', '');
    bar.style.flexGrow = String(row.value);
    bar.style.background = color;
    const name = row.key === 'antigravity' ? 'AGY' : row.name.replace(/ Build$/, '');
    bar.title = name + ' ' + formatPercent(row.value * 100 / total);
    if (legend.length < 3) {
      const item = widgetNode('span', '', bar.title);
      item.style.setProperty('--brand', color);
      legend.push(item);
    }
    return bar;
  });
  document.getElementById('widgetShares').replaceChildren(...bars);
  document.getElementById('widgetLegend').replaceChildren(...legend);
  document.getElementById('accountTotal').textContent = loading ? '—' : widgetTokens(period.clients?.antigravity);
  rendererDom.reconcileChildren(document.getElementById('widgetAccounts'), widgetAccountRows(selectedAntigravityAccounts(), true));
  renderWidgetHeatmap();
}

function renderWidgetStatus() {
  const status = document.getElementById('widgetStatus');
  const age = relativeAgeLabel(state.stats?.updatedAt);
  const activity = window.TokenMonitorEdgeDockPresentation;
  const running = state.stats && activity.recentSessionRows(state.stats, 1, { ...sessionPresentationOptions(), includeRunningBeyondCap: true })
    .find(row => activity.sessionActivityState(row) === 'running');
  const name = running && clientLabels[running.client];
  status.textContent = [name && t('widget.running', { name }), age && t('widget.updated', { age })].filter(Boolean).join(' · ');
  status.title = status.textContent;
}

let ledgerStatusState = null;

function formatLedgerClock(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function renderLedgerStatus(next = ledgerStatusState) {
  if (next !== undefined) ledgerStatusState = next;
  const button = document.getElementById('ledgerStatus');
  if (!button) return;
  const info = ledgerStatusState;
  if (!info?.enabled) {
    button.hidden = true;
    return;
  }
  button.hidden = false;
  const stateName = info.state || 'idle';
  button.className = `is-${stateName}`;
  if (stateName === 'syncing') {
    button.textContent = t('widget.ledger.syncing');
    button.title = t('widget.ledger.tipSyncing');
  } else if (stateName === 'error') {
    button.textContent = t('widget.ledger.error');
    button.title = t('widget.ledger.tipError');
  } else if (stateName === 'ok' && info.lastOkAt) {
    const time = formatLedgerClock(info.lastOkAt);
    button.textContent = t('widget.ledger.ok', { time });
    button.title = t('widget.ledger.tipOk', { time });
  } else {
    button.textContent = t('widget.ledger.idle');
    button.title = t('widget.ledger.tipIdle');
  }
  button.setAttribute('aria-label', button.title);
}

function renderWidgetChrome() {
  els.shell.dataset.widgetView = state.breakdown;
  document.getElementById('widgetSummary').hidden = true;
  for (const button of document.querySelectorAll('#widgetNav [data-widget-view]')) {
    button.setAttribute('aria-pressed', String(button.dataset.widgetView === state.breakdown));
    if (button.dataset.widgetView === 'home') button.textContent = t('widget.home');
  }
  for (const [id, key] of [['capsuleToggleButton', 'collapse'], ['capsuleExpandButton', 'expand'], ['capsuleQuotas', 'expand'], ['themeToggleButton', 'theme']]) {
    const button = document.getElementById(id);
    button.title = t('widget.' + key);
    button.setAttribute('aria-label', button.title);
  }
  renderWidgetStatus();
  renderLedgerStatus();
  renderWidgetQuotas();
}

function renderWidgetSummary(period, rows) {
  const summary = document.getElementById('widgetSummary');
  const total = widgetNode('strong', '', widgetTokens(period.totalTokens));
  total.title = formatNumber(period.totalTokens);
  summary.replaceChildren(widgetPeriodLabel(), total, widgetCost(period.costUsd, period.unpricedTokens), ' · ' + t('widget.' + state.breakdown, { count: rows.length }));
  summary.hidden = false;
}

async function setWidgetCapsule(collapsed) {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  if (state.periodMenuOpen) setPeriodMenuOpen(false);
  els.liveTokenRateCard.hidePopover();
  await window.tokenMonitor.setCapsuleCollapsed(collapsed);
}

document.getElementById('ledgerStatus')?.addEventListener('click', async () => {
  const next = await window.tokenMonitor.syncLedgerNow?.();
  if (next) renderLedgerStatus(next);
});
window.tokenMonitor.onLedgerStatus?.(status => renderLedgerStatus(status));
window.tokenMonitor.getLedgerStatus?.().then(status => renderLedgerStatus(status)).catch(() => {});

for (const button of document.querySelectorAll('#widgetNav [data-widget-view]')) {
  button.addEventListener('click', () => {
    if (isSettingsPanelOpen()) els.settingsButton.click();
    renderBreakdownChange(button.dataset.widgetView, { allowHidden: true });
  });
}
document.getElementById('capsuleToggleButton').addEventListener('click', () => setWidgetCapsule(true));
document.getElementById('capsuleExpandButton').addEventListener('click', () => setWidgetCapsule(false));
document.getElementById('capsuleQuotas').addEventListener('click', () => setWidgetCapsule(false));
document.getElementById('themeToggleButton').addEventListener('click', async () => {
  const themeBase = document.documentElement.classList.contains('widget-light') ? 'dark' : 'light';
  await saveSettings({ themeBase, themeColors: themePresetsApi.WIDGET_PALETTES[themeBase], macGlassFollowSystem: false, pluginSkinRef: null });
});
setInterval(() => {
  if (visibleStatsSurface() !== 'main' || !state.stats) return;
  renderWidgetStatus();
  renderWidgetQuotas();
}, 30000);

function renderHome() {
  if (!els.homePanel) return;
  const period = state.stats?.periods?.[state.period] || { totalTokens: 0, costUsd: 0, clients: {} };
  if (els.widgetQuotaZone) return renderWidgetOverview(period);
  const heldTitles = state.stats ? HOME_PERIOD_MODULE_TITLES : HOME_USAGE_MODULE_TITLES;
  const moduleIds = homeModuleIds();
  if (state.stats && moduleIds.includes('trends')) void loadHomeHistory();
  if (moduleIds.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'home-empty';
    const title = document.createElement('div');
    title.className = 'home-empty-title';
    title.textContent = t('home.emptyTitle');
    const body = document.createElement('div');
    body.className = 'home-empty-body';
    body.textContent = t('home.emptyBody');
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'home-empty-action';
    action.textContent = t('home.customize');
    action.addEventListener('click', openHomeSettings);
    empty.append(title, body, action);
    const current = els.homePanel.querySelector('.home-empty');
    if (current) rendererDom.reconcile(current, empty);
    else els.homePanel.replaceChildren(rendererDom.reconcile(null, empty));
    updateHomeActivity();
    return;
  }
  let sessionRows;
  const limitMotion = homeLimitMotion.capture(els.homePanel);
  const renderedModules = [];
  for (const id of moduleIds) {
    let node;
    if (id === 'limits') node = renderHomeLimitModule();
    else if (id === 'subscriptions') node = renderHomeSubscriptionsModule();
    else if (state.periodLoadingReason && heldTitles[id]) {
      node = homeGhostModule(id, t(heldTitles[id]), id, {
        reason: state.periodLoadingReason,
        pending: true,
        count: Math.min(HOME_GHOST_ROWS, homeModulePreferencesApi.homeModuleCount(state.settings, id))
      });
    } else if (id === 'tool') node = renderHomeToolModule(period);
    else if (id === 'device') node = renderHomeDeviceModule();
    else if (id === 'model') node = renderHomeModelModule(period);
    else if (id === 'session') {
      sessionRows = window.TokenMonitorEdgeDockPresentation.recentSessionRows(state.stats, homeModulePreferencesApi.homeModuleCount(state.settings, 'session'), { ...sessionPresentationOptions(), includeRunningBeyondCap: true });
      node = renderHomeSessionModule(sessionRows);
    } else if (homeModulePreferencesApi.isPluginModuleId(id)) node = renderHomePluginModule(id);
    else node = renderHomeTrendsModule();
    if (node) renderedModules.push({ id, node });
  }
  const usageHeightChanges = [];
  const nodes = renderedModules.map(({ id, node }, index) => {
    if (node.dataset.pluginRef) return node;
    const current = [...els.homePanel.children].find((candidate) => candidate.classList.contains(`home-module-${id}`));
    if (current && (id === 'tool' || id === 'model') && !prefersReducedMotion()) {
      const changed = current.classList.contains('home-module-compact-empty') !== node.classList.contains('home-module-compact-empty');
      const running = current.getAnimations().find(animation => animation.id === 'home-usage-height');
      if (changed || running) {
        // Rows can arrive during expansion. Retarget from the measured height
        // and keep the original deadline unless the empty state changes again.
        const duration = changed ? 180 : Number(running.effect.getTiming().duration) - Number(running.currentTime);
        usageHeightChanges.push({ index, from: current.getBoundingClientRect().height, duration });
        running?.cancel();
      }
    }
    return rendererDom.reconcile(current, node);
  });
  // Reconcile siblings without detaching retained plugin controls. Collector
  // pushes must not discard focused drafts or cancel captured drawing gestures.
  // A module-level selector places author controls beside the module. Reorder
  // those outlets with their anchor instead of moving them back after rendering.
  const ordered = nodes.flatMap(node => [node, ...pluginContent?.nodesFor(node) || []]);
  ordered.forEach((node, index) => {
    const current = els.homePanel.children[index];
    if (node === current) return;
    if (node.parentNode === els.homePanel && els.homePanel.moveBefore) els.homePanel.moveBefore(node, current || null);
    else els.homePanel.insertBefore(node, current || null);
  });
  // Attach replacements before removing obsolete siblings: a synchronous layout
  // must never observe the page with its retained content/scroll range missing.
  for (const child of [...els.homePanel.children]) {
    if (!ordered.includes(child)) child.remove();
  }
  // Animate the layout itself so following modules move with it and rows stay clipped.
  for (const { index, from, duration } of usageHeightChanges) {
    const module = nodes[index];
    const to = module.getBoundingClientRect().height;
    if (duration <= 0 || Math.abs(to - from) < 1) continue;
    const frame = (height) => ({ height: `${height}px`, minHeight: '0px', overflow: 'clip', alignContent: 'start' });
    module.animate([frame(from), frame(to)], {
      id: 'home-usage-height', duration, easing: 'cubic-bezier(.25,.6,.3,1)'
    });
  }
  // Attached now, so meters and readings can measure and animate. Page entry
  // grows the meters from zero like the other breakdowns' bars.
  homeLimitMotion.animate(els.homePanel, limitMotion, { entry: state.animateBarsFromZero });
  if (state.stats && moduleIds.includes('session')) scheduleHomeSessionRepaint(sessionRows);
  updateHomeActivity();
}

let localSessionActivity = null;
// Native range periods are part of the stats the next delta applies to. A
// History fallback shown in their place keeps the native period here, so the
// delta base and a later native snapshot still see every session row.
const replacedNativeRangePeriods = new WeakMap();

function statsWithNativeRangePeriods(stats) {
  const replaced = stats ? replacedNativeRangePeriods.get(stats) : null;
  return replaced ? { ...stats, periods: { ...stats.periods, ...replaced } } : stats;
}

// Stats derived from the current ones (an activity patch, hidden titles)
// carry the native periods a History fallback replaced.
function replaceDerivedStats(next) {
  const replaced = state.stats ? replacedNativeRangePeriods.get(state.stats) : null;
  if (replaced && next && next !== state.stats) {
    // Saved periods follow the same title policy as the stats they belong to.
    replacedNativeRangePeriods.set(next,
      window.TokenMonitorSessionTitleDisplay.withoutSessionTitleStats({ periods: replaced }).periods);
  }
  state.stats = next;
}

function applyLocalSessionActivity(stats) {
  const incoming = localSessionActivity;
  if (!stats || !incoming || incoming.snapshot?.id !== stats.snapshot?.id
    || incoming.snapshot?.source !== stats.snapshot?.source) return stats;
  return window.TokenMonitorSessionActivityProjection.applyActivityPatch(stats, incoming.patch);
}

function sessionStatsForDisplay(stats) {
  const current = applyLocalSessionActivity(stats);
  return window.TokenMonitorSessionTitleDisplay.withoutSessionTitleStats(current);
}

function setRendererSettings(next) {
  const titlesChanged = (state.settings?.sessionTitlesEnabled !== false) !== (next.sessionTitlesEnabled !== false);
  const animationChanged = tokenNumberAnimationApi.normalize(state.settings?.tokenNumberAnimation)
    !== tokenNumberAnimationApi.normalize(next.tokenNumberAnimation);
  const restoringPeriodTabs = state.settings?.periodTabOrder?.length && !next.periodTabOrder?.length;
  const previousLocale = currentLocale();
  const detailCompactChanged = (state.settings?.detailTokensUseCompactUnits === true) !== (next.detailTokensUseCompactUnits === true);
  const detailUnitsChanged = (state.settings?.compactTokenUnits === 'localized') !== (next.compactTokenUnits === 'localized');
  state.settings = next;
  const localeChanged = previousLocale !== currentLocale();
  if (next.periodTabOrder?.length) ensureVisiblePeriod(next.periodTabOrder);
  else if (restoringPeriodTabs && fixedPeriodRangesApi.slotForSelection(state.period) === 'month') {
    const defaultPeriod = fixedPeriodRangesApi.normalizeMonthMode(next.periodMonthMode);
    if (state.period !== defaultPeriod && setPeriod(defaultPeriod)) followOpenSessionToPeriod();
  }
  if (next.detailTokensUseCompactUnits !== true) detailTokenDisplayApi.reset();
  if (detailCompactChanged || detailUnitsChanged || localeChanged) {
    settleRowNumberAnimations();
    if (state.openSession?.kind === 'session' && state.openSession.detail) {
      state.openSession.pendingDisplayRefresh = true;
    }
  }
  if (animationChanged) {
    pluginViewHost?.refreshMotion();
    cancelNumberAnimation();
    settleRowNumberAnimations();
    numberAnimValue = state.currentTotal;
    els.totalTokens.textContent = formatNumber(state.currentTotal);
    updateTotalCompact(state.currentTotal);
  }
  if (titlesChanged) {
    if (next.sessionTitlesEnabled === false) replaceDerivedStats(sessionStatsForDisplay(state.stats));
    // Main may have returned a titleless map while disabled. Pull it again
    // when re-enabled, even if no new usage snapshot has arrived.
    allTimeSessions.invalidate();
    allTimeSessions.ensure();
  }
  if (titlesChanged) refreshSessionDetailHeading();
}

function periodContentAvailability() {
  const derived = fixedPeriodRangesApi.isDerived(state.period);
  return {
    fixedUnavailable: derived && state.fixedPeriodSnapshot?.status !== 'ready',
    detailUnavailable: derived && !fixedPeriodRangesApi.supportsBreakdown(state.period, state.breakdown, {
      deviceRowsAvailable: Array.isArray(state.fixedPeriodHistory?.deviceHistories)
        || (state.breakdown === 'device' && fixedPeriodDevices().length > 0),
      native: state.fixedPeriodSnapshot?.native === true || state.fixedPeriodSnapshot?.detailsAvailable === true
    })
  };
}

function render({ fromSearch = false } = {}) {
  renderAppContent({ fromSearch });
  // Composition supplies current native anchors/context below. Do not dispatch
  // an extra update with the previous composition options first.
  pluginViewHost?.refreshContext({ includeContent: false });
  if (pluginContent) {
    const target = `main.${state.breakdown}.content`;
    const roots = { home: els.homePanel, limits: els.limitsPanel, trends: els.trendsPanel, subscriptions: els.subscriptionsPanel, status: els.serviceStatusPanel };
    const native = state.breakdown === 'session' && state.openSession ? els.sessionDetail : roots[state.breakdown] || els.breakdown;
    const visible = visibleStatsSurface() === 'main' && !isSettingsPanelOpen() && !isRendererWindowHidden() && !state.floatingBubble.collapsed;
    pluginContent.retain(visible ? [target, 'main.navigation.content'] : []);
    if (visible && !state.breakdown.startsWith('plugin:')) pluginContent.render(target, native, {
      surface: 'page', period: state.period, source: state.settings?.hubMode, stats: state.stats,
      navigate: openViewFromTray, session: state.openSession
    });
  }

}
// Startup shows the window before the first snapshot lands. Until it does, each
// view keeps its shape with pending ghosts instead of the page's static zeros.
function renderStatsPending() {
  state.periodLoadingReason = t('home.usageCollecting');
  cancelNumberAnimation();
  els.totalTokens.textContent = '—';
  updateTotalCompact(0);
  setTotalCost(0, 0, false);
  els.fixedPeriodMessage.classList.add('hidden');
  els.sessionToolFilter.classList.add('hidden');
  els.sessionToolSubtotal?.classList.add('hidden');
  els.shell.classList.toggle('session-mode', state.breakdown === 'session');
  els.shell.classList.toggle('home-mode', state.breakdown === 'home');
  els.shell.classList.toggle('subscriptions-mode', state.breakdown === 'subscriptions');
  renderViewSwitcher();
  els.viewBackRow?.classList.toggle('hidden', state.breakdown === 'home' || !state.homeReturnVisible);
  const panels = { home: els.homePanel, limits: els.limitsPanel, trends: els.trendsPanel, subscriptions: els.subscriptionsPanel, status: els.serviceStatusPanel };
  for (const [id, panel] of Object.entries(panels)) panel?.classList.toggle('hidden', id !== state.breakdown);
  els.breakdown.classList.toggle('hidden', Boolean(panels[state.breakdown]));
  if (state.breakdown === 'home') renderHome();
  else if (state.breakdown === 'limits') renderLimits();
  else if (state.breakdown === 'trends') renderTrends();
  else if (state.breakdown === 'subscriptions') renderSubscriptionsPanel();
  else if (state.breakdown === 'status') { ensureServiceStatusTicker(); renderServiceStatus(); }
  else renderPeriodLoadingRows(state.periodLoadingReason);
}

function renderAppContent({ fromSearch = false } = {}) {
  const surface = visibleStatsSurface();
  if (surface !== 'main') {
    if (!surface) statsRenderScheduler.request();
    return;
  }
  ensureBreakdownVisible();
  renderWidgetChrome();
  loadReasonixSessionList();
  syncSessionSearchChrome();
  if (state.breakdown !== 'session' || state.openSession) {
    els.sessionToolFilter.classList.add('hidden');
    els.sessionToolSubtotal?.classList.add('hidden');
  }
  const pluginPage = pluginMainPages?.render(pluginPageOptions(), state.breakdown) || false;
  els.shell.classList.toggle('plugin-page-mode', pluginPage);
  if (pluginPage) {
    stopHomeSessionRepaint(); stopSessionStatusRepaint(); stopServiceStatusTicker(); hideHomeActivityTooltip(); hideHomeTrendTooltip();
    cancelNumberAnimation();
    state.openSession = null;
    for (const panel of [els.homePanel, els.breakdown, els.limitsPanel, els.trendsPanel, els.subscriptionsPanel, els.serviceStatusPanel,
      els.sessionDetail, els.sessionDetailHead, els.sessionPagerHost, els.sessionSearchHost, els.toolDetailFooter, els.projectBreakdownFooter, els.fixedPeriodMessage, els.viewBackRow]) panel?.classList.add('hidden');
    els.shell.classList.remove('home-mode', 'session-mode');
    renderViewSwitcher(); signalContentReady();
    return;
  }
  if (!state.stats) {
    renderStatsPending();
    return;
  }
  allTimeSessions.ensure();
  stopHomeSessionRepaint();
  stopSessionStatusRepaint();
  els.toolDetailFooter.classList.add('hidden');
  els.projectBreakdownFooter.classList.add('hidden');
  syncLiveTokenRateFooterState();
  ensureBreakdownVisible();
  renderViewSwitcher();
  const derivedPeriod = fixedPeriodRangesApi.isDerived(state.period);
  if (derivedPeriod) {
    const signature = fixedPeriodHistorySignature();
    if (!state.fixedPeriodHistoryRequested
      || state.fixedPeriodHistorySignature !== signature
      || state.fixedPeriodHistoryBusy) {
      // Joining an existing background preload upgrades its completion into a
      // visible repaint, so switching to a fixed range cannot remain on loading.
      void loadFixedPeriodHistory();
    }
    requestSyncedFixedPeriod();
    state.fixedPeriodSnapshot = buildFixedPeriodSnapshot();
    showFixedPeriod(state.fixedPeriodSnapshot);
  } else {
    state.fixedPeriodSnapshot = null;
    if (needsPagedSessions()) requestSyncedFixedPeriod();
  }
  warmSyncedFixedPeriod();
  if (state.openSession && state.breakdown !== 'session') { state.openSession = null; els.sessionDetail.classList.add('hidden'); rendererDom.clear(els.sessionDetail); els.sessionDetailHead.classList.add('hidden'); rendererDom.clear(els.sessionDetailHead); }
  if (state.openSession) { els.sessionDetail.classList.remove('hidden'); els.sessionDetailHead.classList.remove('hidden'); } else { els.sessionDetail.classList.add('hidden'); els.sessionDetailHead.classList.add('hidden'); }
  const period = state.stats.periods?.[state.period] || { totalTokens: 0, costUsd: 0, clients: {} };
  const { fixedUnavailable, detailUnavailable } = periodContentAvailability();
  const periodHeld = fixedUnavailable || detailUnavailable;
  const messageKey = periodHeld && !PERIOD_INDEPENDENT_VIEWS.has(state.breakdown)
    ? fixedPeriodMessageKey(state.fixedPeriodSnapshot, detailUnavailable ? state.breakdown : '') : '';
  // An open session detail has no ghost of its own, so it keeps the message.
  state.periodLoadingReason = PERIOD_LOADING_KEYS.has(messageKey) && !state.openSession ? t(messageKey) : '';
  // A cold start's first scan may not have reached this window yet, with no
  // earlier reading to stand in for it: its zero is not known to be no usage.
  const totalUnknown = fixedUnavailable || state.stats.pendingPeriods?.includes(state.period) === true;
  const headlineHeld = periodHeld || totalUnknown;
  if (periodHeld) {
    els.sessionToolFilter.classList.add('hidden');
    els.sessionToolSubtotal?.classList.add('hidden');
  }
  if (headlineHeld) {
    cancelNumberAnimation();
    els.totalTokens.textContent = totalUnknown ? '—' : formatNumber(Number(period.totalTokens || 0));
    updateTotalCompact(totalUnknown ? 0 : Number(period.totalTokens || 0));
    setTotalCost(period.costUsd || 0, period.unpricedTokens, !totalUnknown);
    renderPricingCatalogWarning();
    state.currentTotal = totalUnknown ? 0 : Number(period.totalTokens || 0);
  }
  if (messageKey && !state.periodLoadingReason) {
    // Leaving Subscriptions for a held view still swaps its scope tabs back.
    els.shell.classList.toggle('subscriptions-mode', state.breakdown === 'subscriptions');
    els.sessionSortToggle.classList.add('hidden');
    els.sessionSearchToggle.classList.add('hidden');
    els.sessionSearchHost.classList.add('hidden');
    hidePeriodContentForMessage(t(messageKey));
    renderFloatingBubbleContent();
    signalContentReady();
    return;
  }
  els.fixedPeriodMessage.classList.add('hidden');
  const nextTotal = Number(period.totalTokens || 0);
  const totalChanged = nextTotal !== state.currentTotal;
  if (headlineHeld) {
    // The headline was settled above; a held range has no total to count toward.
  } else if (state.suppressInitialNumberAnimation) {
    cancelNumberAnimation();
    numberAnimValue = nextTotal;
    els.totalTokens.textContent = formatNumber(nextTotal);
    updateTotalCompact(nextTotal);
    state.suppressInitialNumberAnimation = false;
  } else if (totalChanged) {
    const animationFrom = numberAnimHandle ? numberAnimValue : state.currentTotal;
    // Count-up keeps a stable font throughout its intermediate values. Digit
    // roll measures the old layout before fitting its destination, so geometry
    // and font scaling finish together without a second jump on cleanup.
    if (tokenNumberAnimationApi.normalize(state.settings?.tokenNumberAnimation) !== 'roll') {
      const widest = formatNumber(nextTotal).length >= formatNumber(animationFrom).length ? nextTotal : animationFrom;
      els.totalTokens.textContent = formatNumber(widest);
      updateTotalCompact(nextTotal);
    }
    animateTotalNumber(els.totalTokens, animationFrom, nextTotal, state.periodMotionActive ? 800 : 1000,
      { synchronized: state.periodMotionActive });
    pulseLiveDot();
  } else if (!headlineNumberIsAnimatingTo(nextTotal)) {
    cancelNumberAnimation();
    numberAnimValue = nextTotal;
    els.totalTokens.textContent = formatNumber(nextTotal);
    updateTotalCompact(nextTotal);
  }
  if (!headlineHeld) {
    state.currentTotal = nextTotal;
    setTotalCost(period.costUsd || 0, period.unpricedTokens);
  }
  renderPricingCatalogWarning();
  renderTokenRate();
  if (!state.refreshBusy && !state.refreshFeedbackTimer) setRefreshButtonState('idle');
  els.shell.classList.toggle('session-mode', state.breakdown === 'session');
  els.shell.classList.toggle('home-mode', state.breakdown === 'home');
  els.shell.classList.toggle('subscriptions-mode', state.breakdown === 'subscriptions');
  syncSessionSearchChrome();
  if (state.breakdown !== 'session' || state.openSession) els.sessionPagerHost.classList.add('hidden');
  els.viewBackRow?.classList.toggle('hidden', state.breakdown === 'home' || !state.homeReturnVisible);
  // Leaving Home only CSS-hides the panel, so its charts may not see pointerleave.
  if (state.breakdown !== 'home') { hideHomeActivityTooltip(); hideHomeTrendTooltip(); }
  if (state.breakdown !== 'trends') hideTrendTooltip();
  if (state.breakdown === 'status') ensureServiceStatusTicker(); else stopServiceStatusTicker();
  if (state.breakdown === 'home') {
    els.breakdown.classList.add('hidden');
    els.serviceStatusPanel?.classList.add('hidden');
    els.trendsPanel?.classList.add('hidden');
    els.limitsPanel.classList.add('hidden');
    els.subscriptionsPanel?.classList.add('hidden');
    els.homePanel.classList.remove('hidden');
    renderHome();
  } else if (state.breakdown === 'limits') {
    els.homePanel.classList.add('hidden');
    els.breakdown.classList.add('hidden');
    els.serviceStatusPanel?.classList.add('hidden');
    els.trendsPanel?.classList.add('hidden');
    els.subscriptionsPanel?.classList.add('hidden');
    els.limitsPanel.classList.remove('hidden');
    maybeFetchCodexResetForecast();
    renderLimits();
  } else if (state.openSession) {
    // session-detail view replaces the breakdown list; keep both the list and
    // limits hidden so a periodic re-render doesn't surface them over the detail.
    els.limitsPanel.classList.add('hidden');
    els.serviceStatusPanel?.classList.add('hidden');
    els.trendsPanel?.classList.add('hidden');
    els.subscriptionsPanel?.classList.add('hidden');
    els.homePanel.classList.add('hidden');
    els.breakdown.classList.add('hidden');
    if (state.openSession.kind === 'session-group') {
      const latest = sessionRowsForPeriod(period).find((row) => row.key === state.openSession.summary.key);
      if (!latest && (state.settings?.sessionTitlesEnabled === false || !pagedSessionsPending())) {
        closeSessionDetail();
        return;
      }
      if (latest) state.openSession.summary = latest;
      // Update group readings while retaining the controls being read.
      renderSessionGroupDetail(state.openSession);
    }
    refreshSessionDetailHeading();
    if (state.openSession.renderOptions) {
      const options = state.openSession.renderOptions;
      state.openSession.renderOptions = null;
      state.openSession.pendingDisplayRefresh = false;
      renderSessionDetail(options);
    } else if (state.openSession.pendingDisplayRefresh && state.openSession.detail) {
      state.openSession.pendingDisplayRefresh = false;
      renderSessionDetail({ detail: state.openSession.detail, preserveScroll: true });
    }
    void refreshOpenSessionDetail();
  } else {
    els.homePanel.classList.add('hidden');
    els.limitsPanel.classList.add('hidden');
    els.serviceStatusPanel?.classList.add('hidden');
    els.trendsPanel?.classList.add('hidden');
    els.subscriptionsPanel?.classList.add('hidden');
    els.breakdown.classList.remove('hidden');
    if (state.periodLoadingReason) {
      renderPeriodLoadingRows(state.periodLoadingReason);
      renderFloatingBubbleContent();
      signalContentReady();
      return;
    }
    const projectStats = state.breakdown === 'project' && state.period === 'allTime'
      ? readAllTimeProjects(state.stats, state.settings) : state.stats;
    const rows = projectStats === state.stats ? rowsForPeriod(period) : projectRowsForPeriod(projectStats.periods.allTime, projectStats);
    state.sessionRowsCache = state.breakdown === 'session'
      ? { stats: state.stats, period: state.period, rows }
      : null;
    let incompleteHint = '';
    if (state.breakdown === 'project' && projectRowsApi.projectBreakdownIncomplete(projectStats, state.period)) {
      incompleteHint = 'projects.incomplete';
    } else if (state.breakdown === 'session' && sessionBreakdownIncomplete()) {
      incompleteHint = 'sessions.incomplete';
    }
    if (state.breakdown === 'tool' || state.breakdown === 'model') renderWidgetSummary(period, rows);
    renderRows(rows, { incompleteHint, fromSearch });
    if (state.breakdown === 'session') scheduleSessionStatusRepaint(period, incompleteHint);
  }

  renderFloatingBubbleContent();
  // Tell main the window has painted real content (not the static "0" defaults),
  // so a recreated window can stay hidden until it's populated. See loadWindowFile.
  signalContentReady();
}

function setStatus(text, isError = false) {
  els.status.textContent = text;
  els.status.classList.toggle('error', isError);
}

const STREAM_REASON_KEYS = {
  unauthorized: 'settings.sync.offline.unauthorized',
  refused: 'settings.sync.offline.refused',
  timeout: 'settings.sync.offline.timeout',
  dns: 'settings.sync.offline.dns',
  unreachable: 'settings.sync.offline.unreachable',
  server_error: 'settings.sync.offline.serverError',
  disconnected: 'settings.sync.offline.disconnected',
  network: 'settings.sync.offline.network'
};

function streamFailureText(failure) {
  if (!failure || !failure.reason) return '';
  // Only render reasons that come from the stream classifier. Local-collector
  // statuses (e.g. 'collecting') can land in streamFailure during client→local
  // fallback; mapping those to a sync error would be a false "Connection failed".
  const key = STREAM_REASON_KEYS[failure.reason];
  if (!key) return '';
  const base = t(key);
  return failure.detail ? `${base} (${failure.detail})` : base;
}

function statusTextFor(mode, connected) {
  if (mode === 'sync' && state.settings?.hubMode === 'icloud') {
    return String(state.icloudStatus?.state || '').toLowerCase() === 'available'
      ? 'iCloud'
      : 'Waiting…';
  }
  if (mode === 'sync') return connected ? 'Live' : 'Offline';
  if (mode === 'local') return connected ? 'Local' : 'Collecting…';
  return 'Starting…';
}

function liveDotTitle(mode, connected) {
  if (mode === 'sync') {
    if (state.settings?.hubMode === 'icloud') {
      const status = String(state.icloudStatus?.state || 'waiting');
      return status === 'available'
        ? t('settings.sync.icloudAvailable')
        : t('settings.sync.icloudWaiting');
    }
    if (connected) return t('status.hubStreamLive');
    const reason = streamFailureText(state.streamFailure);
    return reason ? `${t('status.hubStreamOffline')}: ${reason}` : t('status.hubStreamOffline');
  }
  if (mode === 'local') return connected ? 'Local collector running' : 'Local collector starting…';
  return 'Idle';
}

function setLiveDot(connected) {
  els.liveDot.classList.toggle('live', Boolean(connected));
  els.liveDot.setAttribute('aria-label', liveDotTitle(state.mode, connected));
  if (!connected) for (const animation of els.liveDot.getAnimations()) animation.cancel();
}

// A single opacity cue acknowledges fresh data without animating a shadow or
// forcing layout to restart a CSS animation.
function pulseLiveDot() {
  const dot = els.liveDot;
  if (!dot || !dot.classList.contains('live') || prefersReducedMotion() || isRendererWindowHidden()) return;
  for (const animation of dot.getAnimations()) animation.cancel();
  dot.animate([{ opacity: 0.4 }, { opacity: 1 }], {
    duration: 420,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
  });
}

function refreshButtonIdleTitle() {
  const action = t('refreshButton.label');
  return state.stats?.updatedAt
    ? `${action} · ${t('refreshButton.refreshedAt', { time: formatTime(state.stats.updatedAt) })}`
    : action;
}

function clearRefreshButtonFeedbackTimer() {
  if (!state.refreshFeedbackTimer) return;
  clearTimeout(state.refreshFeedbackTimer);
  state.refreshFeedbackTimer = null;
}

function setRefreshButtonState(status = 'idle') {
  if (!els.refreshButton) return;
  els.refreshButton.classList.toggle('is-refreshing', status === 'refreshing');
  els.refreshButton.classList.toggle('is-refreshed', status === 'refreshed');
  els.refreshButton.classList.toggle('is-refresh-error', status === 'error');
  els.refreshButton.disabled = status === 'refreshing';
  if (status === 'refreshing') {
    els.refreshButton.setAttribute('aria-label', t('refreshButton.refreshing'));
    els.refreshButton.setAttribute('aria-busy', 'true');
  } else if (status === 'refreshed') {
    els.refreshButton.setAttribute('aria-label', t('refreshButton.refreshed'));
    els.refreshButton.setAttribute('aria-busy', 'false');
  } else if (status === 'error') {
    els.refreshButton.setAttribute('aria-label', t('refreshButton.failed'));
    els.refreshButton.setAttribute('aria-busy', 'false');
  } else {
    els.refreshButton.setAttribute('aria-label', refreshButtonIdleTitle());
    els.refreshButton.removeAttribute('aria-busy');
  }
}

function settleRefreshButtonState(status) {
  clearRefreshButtonFeedbackTimer();
  setRefreshButtonState(status);
  state.refreshFeedbackTimer = setTimeout(() => {
    state.refreshFeedbackTimer = null;
    setRefreshButtonState('idle');
  }, REFRESH_BUTTON_FEEDBACK_MS);
}

async function refreshStats(options = {}) {
  const feedback = options.feedback === true;
  if (feedback) {
    if (state.refreshBusy) return;
    state.refreshBusy = true;
    clearRefreshButtonFeedbackTimer();
    setRefreshButtonState('refreshing');
  }
  try {
    const nextStats = await window.tokenMonitor.getStats(options);
    allTimeSessions.invalidate();
    state.stats = sessionStatsForDisplay(allTimeSessions.attach(nextStats));
    observeDisplayLiveTokenRates(nextStats);
    if (typeof signalHibernateRevealIfReady === 'function') signalHibernateRevealIfReady();
    const forceFixedPeriodHistory = options.forceHistory === true;
    const retryHomeHistory = feedback && state.homeHistoryRequested && !state.homeHistoryBusy
      && state.homeHistoryLoadedSignature !== state.homeHistorySignature;
    if (forceFixedPeriodHistory || retryHomeHistory) {
      // A manual refresh may recover a failed read even if its revision is unchanged.
      clearTimeout(state.homeHistoryRetryTimer);
      state.homeHistoryRetryTimer = null;
      if (forceFixedPeriodHistory) state.homeHistoryLoadedSignature = '';
      state.homeHistoryRetrySignature = '';
      state.homeHistoryRetries = 0;
      state.homeHistorySignature = '';
    }
    if (forceFixedPeriodHistory || (feedback && state.syncedFixedPeriod
      && !state.syncedFixedPeriod.pending && !state.syncedFixedPeriod.snapshot?.detailsAvailable)) {
      clearTimeout(state.syncedFixedPeriod?.retryTimer);
      state.syncedFixedPeriod = null;
      if (forceFixedPeriodHistory) state.syncedFixedPeriodCache.clear();
    }
    applyCodexActiveAccountFromStats();
    const fixedPeriodRefresh = { force: forceFixedPeriodHistory, retryFailed: feedback || forceFixedPeriodHistory };
    if (fixedPeriodRangesApi.isDerived(state.period)) {
      if (syncedFixedPeriodKey() || canRenderNativeDevices()) statsRenderScheduler.request();
      await warmFixedPeriodHistory(fixedPeriodRefresh);
      statsRenderScheduler.request();
    } else {
      statsRenderScheduler.request();
      void warmFixedPeriodHistory(fixedPeriodRefresh);
    }
    maybeUpdateBarsIcon();
    if (feedback) settleRefreshButtonState('refreshed');
  } catch (error) {
    // The dot colour shows the offline state and the reason lives in the
    // live-dot tooltip + sync settings line, so keep the header status pill
    // hidden instead of surfacing the raw hub error (e.g. a 404 HTML page).
    console.log(`[refresh] getStats failed: ${error.message}`);
    if (!isRendererWindowHidden() && !state.floatingBubble.collapsed) {
      setStatus(statusTextFor(state.mode, state.streamConnected));
    }
    if (feedback) settleRefreshButtonState('error');
  } finally {
    if (feedback) state.refreshBusy = false;
  }
}

async function refreshStatusViewManually() {
  if (state.refreshBusy || state.serviceStatusBusy) return;
  state.refreshBusy = true;
  clearRefreshButtonFeedbackTimer();
  setRefreshButtonState('refreshing');
  try {
    await refreshServiceStatus({ force: true });
    settleRefreshButtonState('refreshed');
  } catch (error) {
    setStatus(error.message, true);
    settleRefreshButtonState('error');
  } finally {
    state.refreshBusy = false;
  }
}

function publishViewState() {
  window.tokenMonitor.setViewState?.({ period: state.period, breakdown: state.breakdown });
}

function setPeriod(period) {
  const next = normalizeInitialViewValue(period, viewPeriodValues, state.period);
  if (next === state.period) {
    if (fixedPeriodRangesApi.isDerived(next) && state.fixedPeriodHistoryFailed) {
      void warmFixedPeriodHistory({ retryFailed: true, renderOnComplete: true });
    }
    publishViewState();
    return false;
  }
  state.period = next;
  state.sessionPage = 0;
  if (fixedPeriodRangesApi.isDerived(next) && state.fixedPeriodHistoryFailed) {
    void warmFixedPeriodHistory({ retryFailed: true, renderOnComplete: true });
  }
  publishViewState();
  return true;
}

function setBreakdown(breakdown, options = {}) {
  const next = normalizeInitialViewValue(breakdown, viewBreakdownValues, state.breakdown);
  directBreakdownOverride = options.allowHidden === true || options.fromHome === true ? next : null;
  if (next === state.breakdown) {
    publishViewState();
    return false;
  }
  state.homeReturnVisible = options.fromHome === true && state.breakdown === 'home' && next !== 'home';
  state.breakdown = next;
  state.sessionSearchOpen = false;
  state.sessionSearchQuery = '';
  sessionSearchComposing = false;
  syncPluginLimitsDemand();
  state.sessionPage = 0;
  state.rowSignature = '';
  publishViewState();
  return true;
}

function renderBreakdownChange(breakdown, options = {}) {
  if (!setBreakdown(breakdown, options)) return false;
  state.animateBarsFromZero = true;
  state.animateChartsOnRender = true;
  let renderSucceeded = false;
  try {
    render();
    renderSucceeded = true;
  } finally {
    state.animateBarsFromZero = false;
    // Home consumes this flag asynchronously after ResizeObserver confirms layout.
    // Clear it only after a failed render so that deferred entry motion still runs.
    if (!renderSucceeded) state.animateChartsOnRender = false;
  }
  return true;
}

function restartTimer() {
  const interval = state.streamConnected
    ? 5 * 60 * 1000
    : Number(state.settings?.refreshMs || 15000);
  // Local pushes can arrive every few seconds. Keep the existing deadline so
  // they cannot indefinitely postpone the fallback read from the Hub.
  if (state.refreshTimer && state.refreshTimerIntervalMs === interval) return;
  if (state.refreshTimer) clearInterval(state.refreshTimer);
  state.refreshTimerIntervalMs = interval;
  // Only this periodic fallback may reuse fresh stream data instead of downloading.
  state.refreshTimer = setInterval(() => refreshStats({ streamCache: true }), interval);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number(value)));
}

function initFooterActionDisclosure() {
  const actions = els.utilityActions?.closest('.footer-update-actions');
  if (!actions) return;
  // The footer group's width changes on every frame of the update's margin
  // transition. Observe it so an open card follows both motion and instant
  // reduced-motion changes without a permanent animation-frame loop.
  const anchorObserver = new ResizeObserver(() => {
    if (els.appUpdatePopover?.matches(':popover-open')) positionAppUpdatePopover();
  });
  anchorObserver.observe(actions);
  window.addEventListener('unload', () => anchorObserver.disconnect(), { once: true });
  const reveal = () => actions.classList.add('is-disclosed');
  const hide = () => actions.classList.remove('is-disclosed');
  els.utilityActions.addEventListener('pointerenter', reveal);
  actions.addEventListener('pointerleave', () => {
    if (!actions.querySelector(':focus-visible')) hide();
  });
  actions.addEventListener('focusin', (event) => {
    if (event.target.matches(':focus-visible') && els.utilityActions.contains(event.target)) reveal();
  });
  actions.addEventListener('focusout', (event) => {
    if (!actions.contains(event.relatedTarget) && !actions.matches(':hover')) hide();
  });
  window.addEventListener('blur', () => hide());
}

function applyControlLayout(swapSettingsAndRefresh) {
  const footerSlot = document.getElementById('footerActionSlot');
  if (!footerSlot || !els.utilityActions) return;
  footerSlot.appendChild(els.utilityActions);
  els.utilityActions.classList.toggle('is-swapped', swapSettingsAndRefresh);
  if (swapSettingsAndRefresh) {
    els.utilityActions.append(els.settingsButton, els.refreshButton);
  } else {
    els.utilityActions.append(els.refreshButton, els.settingsButton);
  }
}

function resolveMainWindowFonts(settings) {
  return fontSettingsApi.resolveEffectiveFontSettings(settings, state.settings?.fontContext);
}

function applyFontSettings(settings) {
  const source = { ...(state.settings || {}), ...(settings || {}) };
  const root = document.documentElement.style;
  const { interfaceFont, displayFont } = resolveMainWindowFonts(source);
  document.documentElement.dataset.textSize = fontSettingsApi.normalizeTextSize(source.textSize);
  root.setProperty('--ui-text-scale', String(fontSettingsApi.textScaleForSize(source.textSize)));
  root.setProperty('--ui-font', interfaceFont);
  root.setProperty('--display-font', displayFont);
}

function applyAppearanceSettings(settings) {
  glassRenderingApi.applyNativeMaterialClasses(nativeMaterialState);
  const opacity = glassRenderingApi.renderedGlassOpacity(settings, {
    platform: state.appInfo?.platform,
    userAgent: navigator.userAgent
  });
  const depth = (glassRenderingApi.usesNativeMaterial(nativeMaterialState) ? 32 : clamp(settings?.glassBlur ?? 0, 0, 100)) / 100;
  const systemGlassDisabled = settings?.systemGlass === false;
  const isWindows = navigator.userAgent.toLowerCase().includes('windows');
  document.documentElement.style.setProperty('--glass-alpha', opacity.toFixed(2));
  const imageOpacity = clamp(Number(settings?.backgroundImageOpacity ?? defaultAppearance.backgroundImageOpacity), 0, 100) / 100;
  document.documentElement.style.setProperty('--background-image-alpha', imageOpacity.toFixed(2));
  document.documentElement.style.setProperty('--line-alpha', (0.1 + depth * 0.09).toFixed(3));
  document.documentElement.style.setProperty('--line-strong-alpha', (0.18 + depth * 0.14).toFixed(3));
  document.documentElement.style.setProperty('--control-alpha', (0.03 + depth * 0.045).toFixed(3));
  document.documentElement.classList.toggle('system-glass-disabled', systemGlassDisabled);
  applyReduceMotionPreference(settings?.reduceMotion);
  applyFontSettings(settings);
  // Only full settings objects carry themeColors; glass/zoom preview patches
  // omit it, so we must not wipe theme overrides mid-slider-drag.
  if (settings && 'themeColors' in settings) {
    const key = themePresetsApi.themePaletteKey(settings, nativeMaterialState.colorScheme);
    applyThemeColors(themePresetsApi.themePalette(settings, key));
  }
  els.liveDot.style.display = (settings?.showLiveDot !== false) ? '' : 'none';
  renderLiveTokenRate();
  els.shell.classList.toggle('desktop-mode', settings?.windowBehavior === 'desktop');
  els.shell.classList.toggle('title-icon-only', settings?.titleIconOnly === true);
  const trayMode = settings && 'trayMode' in settings
    ? settings.trayMode === true
    : state.settings?.trayMode === true;
  els.shell.classList.toggle('tray-mode', trayMode);
  if (settings && ('settingsInTitlebar' in settings || 'trayMode' in settings)) {
    applyControlLayout(settings.settingsInTitlebar === true);
  }
  let isMacLegacyRadius = false;
  if (!isWindows && state.appInfo?.platform === 'darwin' && state.appInfo?.osRelease) {
    // macOS Tahoe (macOS 26) is Darwin 25. Older macOS versions (like 14, 15) use a ~12px native vibrancy radius.
    const major = parseInt(state.appInfo.osRelease.split('.')[0], 10);
    if (major < 25) isMacLegacyRadius = true;
  }

  document.documentElement.classList.remove('is-windows-glass'); // cleanup old class
  document.body.classList.remove('is-windows-glass');

  document.documentElement.classList.toggle('is-windows', isWindows);
  const windowsGlass = window.TokenMonitorWindowsGlass.appearanceState(settings, { isWindows, osRelease: state.appInfo?.osRelease, accentActive: (settings?.windowsAccentActive ?? state.settings?.windowsAccentActive) === true });
  document.documentElement.classList.toggle('windows-accent-square', windowsGlass.squareCorners);
  document.body.classList.toggle('is-windows', isWindows);

  document.documentElement.classList.toggle('is-mac-legacy', isMacLegacyRadius);
  document.body.classList.toggle('is-mac-legacy', isMacLegacyRadius);
  updateTitleFit();
}

let backgroundImageActive = false;
let backgroundImageRequest = 0;
let backgroundImageObjectUrl = null;

function applyBackgroundImage(bytes) {
  // The PNG is carried over IPC as bytes and shown through a blob: URL. A
  // data: URL is not an option: Blink silently truncates CSS values set via
  // setProperty() at 2 MiB, which corrupted the url("data:...") value and made
  // larger saved images render as nothing at all.
  const buffer = bytes instanceof Uint8Array && bytes.byteLength > 0 ? bytes : null;
  backgroundImageActive = buffer !== null;
  if (backgroundImageObjectUrl) {
    URL.revokeObjectURL(backgroundImageObjectUrl);
    backgroundImageObjectUrl = null;
  }
  if (backgroundImageActive) {
    backgroundImageObjectUrl = URL.createObjectURL(new Blob([buffer], { type: 'image/png' }));
    els.shell.style.setProperty('--custom-background-image', `url("${backgroundImageObjectUrl}")`);
  } else {
    els.shell.style.removeProperty('--custom-background-image');
  }
  els.shell.classList.toggle('has-custom-background', backgroundImageActive);
}

async function loadBackgroundImage() {
  const request = ++backgroundImageRequest;
  try {
    const bytes = await window.tokenMonitor.getBackgroundImage();
    if (request === backgroundImageRequest) applyBackgroundImage(bytes);
  } catch (_) { /* Optional background may be missing. */ }
}

const themePresetsApi = window.TokenMonitorThemePresets;
let appliedThemeOverrides = {};
// Snapshot of the canonical brand colours, taken before any override is
// applied. clientColors is mutated in place (other modules hold the same
// reference), so this is the source of truth for "reset to brand".
const BRAND_VENDOR_COLORS = vendorPresentationApi.vendorColors();

function applyThemeColors(overrides) {
  appliedThemeOverrides = themePresetsApi.normalizeOverrides(overrides, themePresetsApi.INTERFACE_COLOR_KEYS);
  const light = themePresetsApi.isLightHex(appliedThemeOverrides.bg);
  document.documentElement.classList.toggle('widget-light', light);
  const root = document.documentElement.style;
  for (const { name, value } of themePresetsApi.themeCssVarEntries(appliedThemeOverrides)) {
    if (value) root.setProperty(name, value);
    else root.removeProperty(name);
  }
  renderFloatingBubbleContent();
}

function applyVendorColorOverrides(overrides) {
  const merged = themePresetsApi.mergeVendorColors(BRAND_VENDOR_COLORS, overrides);
  window.TokenMonitorUsageCharts.applyVendorColors(merged);
}

// Current resolved palette value for an interface colour key.
function resolvedThemeColor(key) {
  return appliedThemeOverrides[key] || themePresetsApi.DEFAULT_THEME[key];
}

function currentWindowBehavior(source = state.settings) {
  if (WINDOW_BEHAVIOR_VALUES.includes(source?.windowBehavior)) return source.windowBehavior;
  return source?.alwaysOnTop ? 'floating' : 'normal';
}

function nextWindowBehavior(mode) {
  const index = WINDOW_BEHAVIOR_VALUES.indexOf(mode);
  return WINDOW_BEHAVIOR_VALUES[(index + 1) % WINDOW_BEHAVIOR_VALUES.length] || 'floating';
}

function applyFloatingBubbleState(payload = {}, options = {}) {
  const wasCollapsed = state.floatingBubble.collapsed;
  const side = payload?.collapsed && ['left', 'right'].includes(payload.side) ? payload.side : null;
  state.floatingBubble = { collapsed: Boolean(side), side };
  syncPluginTrayDemand();
  syncPluginLimitsDemand();
  if (isRendererWindowHidden()) {
    statsRenderScheduler.request();
    return;
  }
  document.documentElement.classList.toggle('floating-bubble-collapsed-left', side === 'left');
  document.documentElement.classList.toggle('floating-bubble-collapsed-right', side === 'right');
  document.body.classList.toggle('floating-bubble-collapsed-left', side === 'left');
  document.body.classList.toggle('floating-bubble-collapsed-right', side === 'right');
  // Suspend an open subscription sheet popover while collapsed to the bubble so
  // its top-layer dialog and scrim never cover the bubble's expand button, and
  // restore it on expansion without disturbing the draft or its write base.
  if (els.subscriptionAddDetails && subscriptionEditorOpen()) {
    const shown = els.subscriptionAddDetails.matches(':popover-open');
    if (state.floatingBubble.collapsed && shown) {
      els.subscriptionAddDetails.hidePopover();
    } else if (!state.floatingBubble.collapsed) {
      if (!shown) els.subscriptionAddDetails.showPopover();
      if (els.subscriptionAddDetails.matches(':popover-open') && !els.subscriptionAddDetails.contains(document.activeElement)) {
        els.subscriptionAddDetails.focus({ preventScroll: true });
      }
    }
  }
  const title = t('floatingBubble.expand');
  if (els.floatingBubbleTab) {
    els.floatingBubbleTab.setAttribute('aria-label', title);
  }
  if (options.renderContent === false) return;
  if (wasCollapsed && !state.floatingBubble.collapsed) {
    if (isSettingsPanelOpen() && !isNativeWindowTransfer()) syncSettingsForm();
    renderStatsUpdate();
  } else {
    renderFloatingBubbleContent();
  }
  ensureServiceStatusTicker();
}

const BUBBLE_CONTENT_MIN_W = 34;
const BUBBLE_CONTENT_HEIGHT = 34;
const BUBBLE_CONTENT_PAD_X = 10;
const BUBBLE_GENERATED_IMAGE_CSS_HEIGHT = 24;
let floatingBubbleRenderedBitmapHeight = null;

function currentFloatingBubbleBitmapHeight() {
  return window.TokenMonitorTrayComposer.floatingBubbleBitmapHeight(
    window.devicePixelRatio,
    BUBBLE_GENERATED_IMAGE_CSS_HEIGHT
  );
}

function floatingBubbleGeneratedColors() {
  const text = resolvedThemeColor('text');
  const rgb = themePresetsApi.hexToRgbTriplet(text);
  return {
    track: `rgba(${rgb}, 0.22)`,
    fill: `rgba(${rgb}, 0.92)`,
    text: `rgba(${rgb}, 0.92)`
  };
}

function renderFloatingBubbleContent() {
  if (visibleStatsSurface() !== 'bubble') return;
  const el = els.floatingBubbleContent;
  if (!el || !state.floatingBubble.collapsed) return;
  const mode = state.settings?.floatingBubbleContent || 'icon';
  if (window.TokenMonitorTrayText.isGeneratedTrayIconMode(mode)) {
    // The generated content is a raster image displayed at 24 CSS px. Match its
    // backing height to the current display scale so Chromium never has to
    // interpolate already-rasterized text on fractional or high-DPI displays.
    const bitmapHeight = currentFloatingBubbleBitmapHeight();
    const dataUrl = state.stats
      ? trayDataUrlForMode(mode, bitmapHeight, floatingBubbleGeneratedColors(), {
          contentOnly: mode === 'barsAllSessions' || mode === 'limitsAllSessions',
          providerContrastHalo: true,
          showProviderBadge: false,
          layout: mode === 'custom' ? state.settings?.floatingBubbleCustomLayout : undefined
        })
      : null;
    if (dataUrl) {
      el.classList.add('bars');
      const img = new Image();
      img.alt = '';
      // A data-URL image has no layout width until it loads; size once it does.
      img.addEventListener('load', reportFloatingBubbleSize, { once: true });
      img.src = dataUrl;
      el.replaceChildren(img);
      floatingBubbleRenderedBitmapHeight = bitmapHeight;
      return;
    }
    floatingBubbleRenderedBitmapHeight = null;
    el.classList.remove('bars');
    el.textContent = (state.stats && window.TokenMonitorTrayText.formatTrayText(state.stats, mode, currentCurrency(), compactTokenDisplayOptions())) || 'Σ';
  } else if (mode === 'icon') {
    floatingBubbleRenderedBitmapHeight = null;
    el.classList.remove('bars');
    el.textContent = 'Σ';
  } else {
    floatingBubbleRenderedBitmapHeight = null;
    el.classList.remove('bars');
    el.textContent = state.stats ? (window.TokenMonitorTrayText.formatTrayText(state.stats, mode, currentCurrency(), compactTokenDisplayOptions()) || '0') : '0';
  }
  reportFloatingBubbleSize();
}

function reportFloatingBubbleSize() {
  if (!state.floatingBubble.collapsed) return;
  const el = els.floatingBubbleContent;
  const mode = state.settings?.floatingBubbleContent || 'icon';
  // Height is constant; only the width tracks the content.
  let width = BUBBLE_CONTENT_MIN_W;
  if (mode !== 'icon' && el) {
    const pad = window.TokenMonitorTrayText.isGeneratedTrayIconMode(mode) ? 8 : BUBBLE_CONTENT_PAD_X * 2;
    width = Math.max(BUBBLE_CONTENT_MIN_W, Math.ceil(el.scrollWidth) + pad);
  }
  window.tokenMonitor.setFloatingBubbleCollapsedSize?.({ width, height: BUBBLE_CONTENT_HEIGHT });
}

function refreshFloatingBubbleBitmapForDeviceScale() {
  if (!state.floatingBubble.collapsed || !state.stats) return;
  const mode = state.settings?.floatingBubbleContent || 'icon';
  if (!window.TokenMonitorTrayText.isGeneratedTrayIconMode(mode)) return;
  // Moving the collapsed window between displays can change devicePixelRatio
  // without changing its CSS dimensions. Repaint only when the backing height
  // actually changes, which also avoids a size-report/resize loop.
  const bitmapHeight = currentFloatingBubbleBitmapHeight();
  if (bitmapHeight !== floatingBubbleRenderedBitmapHeight) renderFloatingBubbleContent();
}

const stopFloatingBubbleDeviceScaleWatcher = window.TokenMonitorTrayComposer.watchDeviceScaleChanges({
  matchMedia: typeof window.matchMedia === 'function' ? (query) => window.matchMedia(query) : null,
  getDevicePixelRatio: () => window.devicePixelRatio,
  onChange: refreshFloatingBubbleBitmapForDeviceScale
});
window.addEventListener('unload', stopFloatingBubbleDeviceScaleWatcher, { once: true });

const HOVER_REVEAL_DELAY_MS = 250;
const HOVER_COLLAPSE_GRACE_MS = 200;
let floatingBubbleHoverRevealTimer = null;
let floatingBubbleHoverCollapseTimer = null;
let suppressHoverRevealUntilReentry = false;

function floatingBubbleHoverMode() {
  return state.settings?.floatingBubbleTrigger === 'hover' && state.settings?.floatingBubbleEnabled === true;
}

function clearHoverRevealTimer() {
  if (floatingBubbleHoverRevealTimer) { clearTimeout(floatingBubbleHoverRevealTimer); floatingBubbleHoverRevealTimer = null; }
}

function clearHoverCollapseTimer() {
  if (floatingBubbleHoverCollapseTimer) { clearTimeout(floatingBubbleHoverCollapseTimer); floatingBubbleHoverCollapseTimer = null; }
}

function handleFloatingBubbleHoverEnter() {
  if (!floatingBubbleHoverMode() || !state.floatingBubble.collapsed || suppressHoverRevealUntilReentry) return;
  clearHoverRevealTimer();
  floatingBubbleHoverRevealTimer = setTimeout(() => {
    floatingBubbleHoverRevealTimer = null;
    if (!floatingBubbleHoverMode() || !state.floatingBubble.collapsed || floatingBubbleDrag) return;
    window.tokenMonitor.peekFloatingBubble?.();
  }, HOVER_REVEAL_DELAY_MS);
}

function handleFloatingBubbleHoverLeave() {
  clearHoverRevealTimer();
  suppressHoverRevealUntilReentry = false;
}

function handleDocumentHoverLeave() {
  if (!floatingBubbleHoverMode() || state.floatingBubble.collapsed) return;
  clearHoverCollapseTimer();
  floatingBubbleHoverCollapseTimer = setTimeout(() => {
    floatingBubbleHoverCollapseTimer = null;
    if (!floatingBubbleHoverMode() || state.floatingBubble.collapsed) return;
    window.tokenMonitor.collapseFloatingBubbleIfIdle?.();
  }, HOVER_COLLAPSE_GRACE_MS);
}

let floatingBubbleDrag = null;

function floatingBubblePointerOffset(event) {
  const rect = els.floatingBubbleTab?.getBoundingClientRect?.();
  const width = rect?.width || els.floatingBubbleTab?.offsetWidth || 18;
  const height = rect?.height || els.floatingBubbleTab?.offsetHeight || 34;
  const rawX = rect ? event.clientX - rect.left : width / 2;
  const rawY = rect ? event.clientY - rect.top : height / 2;
  const offsetX = Number.isFinite(rawX) ? Math.max(0, Math.min(width, rawX)) : width / 2;
  const offsetY = Number.isFinite(rawY) ? Math.max(0, Math.min(height, rawY)) : height / 2;
  return {
    offsetX: Math.round(offsetX),
    offsetY: Math.round(offsetY),
    offsetRatioX: width > 0 ? offsetX / width : 0.5,
    offsetRatioY: height > 0 ? offsetY / height : 0.5
  };
}

function finishFloatingBubbleDrag(pointerId) {
  if (!floatingBubbleDrag || floatingBubbleDrag.pointerId !== pointerId) return null;
  const drag = floatingBubbleDrag;
  floatingBubbleDrag = null;
  els.floatingBubbleTab?.classList.remove('dragging');
  try { els.floatingBubbleTab?.releasePointerCapture?.(pointerId); } catch (_) {}
  return drag;
}

function handleFloatingBubblePointerDown(event) {
  if (!state.floatingBubble.collapsed || event.button !== 0) return;
  clearHoverRevealTimer();
  floatingBubbleDrag = {
    pointerId: event.pointerId,
    startX: event.screenX,
    startY: event.screenY,
    ...floatingBubblePointerOffset(event),
    moved: false
  };
  els.floatingBubbleTab?.setPointerCapture?.(event.pointerId);
  event.preventDefault();
}

function handleFloatingBubblePointerMove(event) {
  const drag = floatingBubbleDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  const totalDx = event.screenX - drag.startX;
  const totalDy = event.screenY - drag.startY;
  if (!drag.moved && Math.hypot(totalDx, totalDy) < 4) return;
  drag.moved = true;
  els.floatingBubbleTab?.classList.add('dragging');
  const move = window.tokenMonitor.moveFloatingBubble?.({
    offsetX: drag.offsetX,
    offsetY: drag.offsetY,
    offsetRatioX: drag.offsetRatioX,
    offsetRatioY: drag.offsetRatioY
  });
  move?.catch?.(() => {});
  event.preventDefault();
}

function handleFloatingBubblePointerUp(event) {
  const drag = finishFloatingBubbleDrag(event.pointerId);
  if (!drag) return;
  if (!drag.moved) window.tokenMonitor.expandFloatingBubble?.();
  else {
    suppressHoverRevealUntilReentry = true;
    const move = window.tokenMonitor.moveFloatingBubble?.({
      offsetX: drag.offsetX,
      offsetY: drag.offsetY,
      offsetRatioX: drag.offsetRatioX,
      offsetRatioY: drag.offsetRatioY
    });
    move?.catch?.(() => {});
  }
  event.preventDefault();
}

async function copyToClipboard(text, button) {
  try {
    if (window.tokenMonitor.copyText) await window.tokenMonitor.copyText(text);
    else await navigator.clipboard.writeText(text);
    if (button) {
      const previous = button.textContent;
      button.textContent = '✓';
      setTimeout(() => { button.textContent = previous; }, 900);
    }
    return true;
  } catch (_) {
    return false;
  }
}

const periodTabs = document.getElementById('periodTabs');
const legacyPeriodTabs = Array.from(periodTabs.querySelectorAll('.tab'));
let periodTabSignature = '';

function shownPeriodOrder() {
  const custom = state.settings?.periodTabOrder;
  if (custom?.length) return custom;
  return ['today', legacyMiddlePeriod(), 'allTime'];
}

function periodLabelKey(period) {
  return period === 'today' || period === 'allTime' ? `trayComposer.period.${period}` : `periodRange.${period}`;
}

function syncPeriodButtonName(button, period, { tooltip = false } = {}) {
  const name = t(periodLabelKey(period));
  if (button.getAttribute('aria-label') === name) return;
  if (tooltip) limitWindowsView.setDetailTooltip(button, [{ full: name }], { centered: true });
  else button.setAttribute('aria-label', name);
}

function ensureVisiblePeriod(order) {
  if (!order.includes(state.period) && setPeriod(order[0])) followOpenSessionToPeriod();
}

function syncPeriodTabs() {
  const order = state.settings?.periodTabOrder || [];
  const custom = order.length > 0;
  const signature = order.join(',');
  if (signature !== periodTabSignature) {
    if (state.periodMenuOpen) setPeriodMenuOpen(false);
    periodTabSignature = signature;
    const buttons = custom ? order.map(period => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tab';
      button.dataset.period = period;
      button.textContent = fixedPeriodRangesApi.displayLabel(period);
      return button;
    }) : legacyPeriodTabs;
    for (const tab of periodTabs.querySelectorAll('.tab')) tab.remove();
    periodTabs.append(...buttons);
    periodTabs.style.setProperty('--period-count', String(buttons.length));
    periodTabs.parentElement.style.setProperty('--period-width', `${Math.max(148, buttons.length * 44)}px`);
    periodTabs.classList.toggle('custom-period-tabs', custom);
  }
  const tabs = Array.from(periodTabs.querySelectorAll('.tab'));
  const activeSlot = custom ? state.period : fixedPeriodRangesApi.slotForSelection(state.period);
  const activeIndex = Math.max(0, tabs.findIndex(tab => (tab.dataset.periodSlot || tab.dataset.period) === activeSlot));
  periodTabs.style.setProperty('--period-index', String(activeIndex));
  if (!custom) {
    const mode = legacyMiddlePeriod();
    els.monthPeriodTab.textContent = fixedPeriodRangesApi.displayLabel(mode);
    els.monthPeriodTab.dataset.period = mode;
    syncPeriodMenu();
  }
  for (const tab of tabs) {
    const active = (tab.dataset.periodSlot || tab.dataset.period) === activeSlot;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-pressed', String(active));
    syncPeriodButtonName(tab, tab.dataset.period);
  }
}

function applyInitialBreakdownPreference() {
  if (initialBreakdownPreferenceApplied || !state.settings) return;
  initialBreakdownPreferenceApplied = true;
  const next = viewDisplayPreferencesApi.preferredViewId({
    views: VIEW_DISPLAY_OPTIONS,
    orderValue: effectiveViewDisplayOrderValue(),
    hiddenValue: state.settings?.hiddenViews,
    availableIds: availableBreakdownIds(),
    currentId: state.breakdown,
    preferFirst: true
  });
  if (next !== state.breakdown) setBreakdown(next);
}

let settingsDomSyncPending = false;

const settingResetRows = [];

function settingResetControl(row) {
  return row.querySelector('.select-control-trigger')
    || row.querySelector('select, input:not([type="radio"]), input[type="radio"]:checked');
}

function syncSettingResetVisibility(button, control, hide) {
  if (!button) return;
  if (hide && document.activeElement === button) control?.focus({ preventScroll: true });
  button.hidden = hide;
}

function createSettingReset(row, heading, title, defaultValue, read, save) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'settings-reset-button';
  button.hidden = true;
  heading.append(button);
  let saving = false;
  const sync = () => {
    const control = settingResetControl(row);
    const hidden = !saving && (control?.disabled || (read() ?? defaultValue) === defaultValue);
    syncSettingResetVisibility(button, control, hidden);
    const setting = title.dataset.i18n ? t(title.dataset.i18n) : title.textContent;
    button.setAttribute('aria-label', t('settings.common.resetSetting', { setting }));
  };
  button.addEventListener('click', async () => {
    if (button.hidden || saving || settingResetControl(row)?.disabled) return;
    saving = true;
    button.setAttribute('aria-disabled', 'true');
    try {
      await save(defaultValue);
    } catch (_) {
      window.alert(t('settings.common.resetSettingFailed'));
    } finally {
      saving = false;
      button.removeAttribute('aria-disabled');
      sync();
    }
  });
  return sync;
}

function setupSettingResets() {
  const defaults = state.appInfo?.resettableSettingsDefaults || {};
  for (const heading of els.settingsPanel.querySelectorAll('[data-reset-setting]')) {
    const key = heading.dataset.resetSetting;
    if (defaults[key] === undefined) continue;
    const row = heading.closest('.settings-item');
    const title = heading.querySelector('.settings-item-title');
    let read = () => state.settings[key];
    let save = value => saveSettings({ [key]: value });

    settingResetRows.push(createSettingReset(row, heading, title, defaults[key], read, save));
  }
}

function syncSettingResets() {
  for (const sync of settingResetRows) sync();
}

function syncSettingsForm() {
  if (isRendererWindowHidden()) {
    applyInitialBreakdownPreference();
    // Native show precedes the visibility IPC. Keep saved appearance current
    // while hidden so the first tray/reopen frame cannot paint old fonts/title.
    applyAppearanceSettings(Object.assign({}, state.settings, ...pendingSettingsPatches, appearancePreview));
    applyVendorColorOverrides(state.settings.vendorColors);
    settingsDomSyncPending = true;
    return;
  }
  settingsDomSyncPending = false;

  applyInitialBreakdownPreference();
  applyVisibleSettingsAppearance();

  els.showLiveTokenRateInput.checked = state.settings.showLiveTokenRate === true;

  if (els.compactTokenUnitsInput) {
    els.compactTokenUnitsInput.value = state.settings.compactTokenUnits === 'localized' ? 'localized' : 'western';
  }

  if (els.startAtLoginInput) {
    els.startAtLoginInput.disabled = !state.appInfo?.loginItemSupported;
    els.startAtLoginInput.checked = Boolean(state.settings.startAtLogin && state.appInfo?.loginItemSupported);
  }
  if (els.startupNote) {
    els.startupNote.textContent = t(state.appInfo?.loginItemSupported
      ? 'settings.startup.launchAtSignIn'
      : 'settings.startup.available');
  }

  syncSettingResets();
}

function applyVisibleSettingsAppearance() {
  applySettingsTranslations();
  syncPeriodTabs();
  applyVendorColorOverrides(state.settings.vendorColors);
  applyAppearanceSettings(state.settings);
}

function hiddenHomeModuleSet() {
  return new Set(homeModulePreferencesApi.normalizeHiddenHomeModules(state.settings?.hiddenHomeModules, homeModuleOptions()).split(',').filter(Boolean));
}

function hiddenHomeLimitProviderSet() {
  const hidden = limitProviderOrderApi.normalizeLimitProviderSelection(state.settings?.hiddenHomeLimitProviders || '', desktopLimitProviders());
  return new Set(hidden);
}

function viewLabel(view) {
  return t(view.labelKey || `views.${view.id}`);
}

// A quota row's own refresh. The result says whether anything new is coming,
// so the row can tell the user when it is not.
async function refreshLimitAccount(provider) {
  let result;
  try {
    result = await window.tokenMonitor.limits.refresh(provider.provider, {
      accountKey: provider.accountKey,
      accountEmail: provider.accountEmail,
      accountName: provider.accountName,
      accountLabel: provider.accountLabel,
      sourceDetail: provider.sourceDetail,
      region: provider.region
    });
  } catch (_) {
    result = { ok: false, reason: 'failed' };
  }
  await refreshStats();
  return result;
}

function preserveSettingsPanelScroll(callback) {
  // A stats refresh can update many account panels in one synchronous pass.
  if (preservingSettingsPanelScroll || isRendererWindowHidden()) return callback();
  const panel = els.settingsPanel;
  if (!panel || panel.classList.contains('hidden')) return callback();
  const scrollTop = panel.scrollTop;
  const scrollLeft = panel.scrollLeft;
  const interactionRevision = settingsScrollInteractionRevision;
  const restore = () => {
    if (panel.scrollTop !== scrollTop) panel.scrollTop = scrollTop;
    if (panel.scrollLeft !== scrollLeft) panel.scrollLeft = scrollLeft;
  };
  preservingSettingsPanelScroll = true;
  let result;
  try {
    result = callback();
  } finally {
    preservingSettingsPanelScroll = false;
  }
  restore();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      if (settingsScrollInteractionRevision === interactionRevision) restore();
    });
  }
  return result;
}

async function saveSettings(patch) {

  for (const key of Object.keys(patch)) delete appearancePreview[key];
  const settingsPushRevision = state.settingsPushRevision;
  let next;
  pendingSettingsPatches.add(patch);
  try {
    next = await window.tokenMonitor.updateSettings(patch);
  } catch (error) {
    pendingSettingsPatches.delete(patch);

    console.error('Could not persist settings:', error);
    try { state.settings = await window.tokenMonitor.getSettings(); } catch (_) {}
    const trackingScanPending = String(error?.message || '').includes('tracking-scan-pending');
    if (trackingScanPending) state.toolPreferenceRenderSignature = '';
    applyEffectiveCurrencyRates();
    preserveSettingsPanelScroll(syncSettingsForm);
    if (isSettingsSurfaceVisible()) render(); else statsRenderScheduler.request();
    restartTimer();
    maybeUpdateBarsIcon();
    if (trackingScanPending) {
      window.alert(t('settings.tools.trackingScanPending'));
    }
    throw error;
  }
  pendingSettingsPatches.delete(patch);
  applyPersistedSettings(next, settingsPushRevision);
  if (patch.showTrayProviderBadge !== undefined) {
    await deliverTrayProviderIcons(patch.showTrayProviderBadge === true);
  }
  return true;
}

// The resolved settings of a write that went through settings:update in main,
// whether the renderer sent it as a patch or as an account credential command.
function applyPersistedSettings(next, settingsPushRevision) {
  setRendererSettings(next);
  void refreshAccountOrder();

  applyEffectiveCurrencyRates();
  // settings:update broadcasts the normalized settings before resolving the
  // IPC request. The push already ran the full sync; repeating it when the
  // promise resolves rebuilds the provider rows a second time and restarts
  // their accordion/switch layout transition.
  if (state.settingsPushRevision === settingsPushRevision) {
    preserveSettingsPanelScroll(syncSettingsForm);
    if (isSettingsSurfaceVisible()) render(); else statsRenderScheduler.request();
  }
  restartTimer();
  maybeUpdateBarsIcon();
}

function renderHomeIfVisible() {
  if (state.breakdown === 'home') render();
}

function updateTitleFit() {
  const measure = document.querySelector('.app-title-measure');
  const container = document.querySelector('.app-title');
  if (!measure || !container) return;
  if (state.settings?.titleIconOnly || els.shell.classList.contains('title-icon-only')) {
    els.shell.classList.remove('title-collapsed');
    return;
  }
  const dotSpace = (els.liveDot?.offsetWidth || 4) + 5;
  // 4px buffer so the swap happens just before clipping would visibly start.
  const collapse = measure.scrollWidth + 4 > container.clientWidth - dotSpace;
  els.shell.classList.toggle('title-collapsed', collapse);
}

if (typeof ResizeObserver === 'function') {
  const tb = document.querySelector('.titlebar');
  if (tb) new ResizeObserver(updateTitleFit).observe(tb);
}

els.viewSwitcher?.addEventListener('pointerenter', clearViewSwitcherHoverClose);
els.viewSwitcher?.addEventListener('pointerleave', scheduleViewSwitcherHoverClose);
els.backHomeButton?.addEventListener('click', (event) => {
  if (state.viewSwitcherOpen) setViewSwitcherOpen(false);
  if (!renderBreakdownChange('home')) return;
  if (event.detail === 0) {
    requestAnimationFrame(() => els.viewSwitcher?.querySelector('.view-switcher-current')?.focus());
  }
});

window.addEventListener('blur', () => {
  cancelTokenRateBoost();
  clearViewSwitcherLongPress();
  clearViewSwitcherHoverClose();
  viewSwitcherLongPressTriggered = false;
  if (state.viewSwitcherOpen) setViewSwitcherOpen(false);
});

// ---- Plugins -------------------------------------------------------------
// The catalog (from main) decides which plugin views exist; the view host
// paints resolved views into Home and reports what is visible, so main only
// samples sources something on screen, or a background rule, needs.
const pluginBridge = window.tokenMonitor.plugins || null;
pluginViewHost = pluginViewsApi && pluginBridge ? pluginViewsApi.createPluginViewHost({
  document,
  window,
  t,
  services: {
    app: window.tokenMonitor,
    native: {
      quota: limitWindowsView,
      credentials: call => window.TokenMonitorPluginCredentials.create({ document, call, t, localize: value => window.TokenMonitorPluginLocalized.localize(value, state.settings?.language),
        statusInHeader: container => Boolean(container.closest('[data-limit-module]')) }),
      usageRow: data => { const node = rowTemplate(data); updateRow(node, { ...data, barValue: data.barValue ?? data.value, max: data.max ?? data.value, color: data.color || 'var(--accent)' }); return node; },
      updateUsageRow: updateRow,
      quotaProvider: (id, label, record, color) => renderLimitProviderSolo(id, label, record, color),
      quotaGroup: (id, label, records, color) => renderLimitProviderGroup(id, label, records, color)
    },
    navigate: openViewFromTray
  },
  getContext: () => ({ period: state.period, source: state.settings?.hubMode, stats: state.stats }),
  onLoaded: () => { void maybeUpdateBarsIcon(); renderFloatingBubbleContent(); },
  onDemand: (surface, refs) => pluginBridge.setDemand(surface, refs),
  motionAllowed: () => !prefersReducedMotion(),
  motionMode: () => tokenNumberAnimationApi.normalize(state.settings?.tokenNumberAnimation),
  isSurfaceActive: (surface, container) => !isRendererWindowHidden() && !state.floatingBubble.collapsed
    && (surface === 'settings' ? isSettingsPanelOpen() : !isSettingsPanelOpen()
      || (surface === 'page' && Boolean(container?.closest('#pluginMainPanel'))))
}) : null;
pluginContent = pluginViewHost ? window.TokenMonitorPluginContent.create({ document,
  host: { mount: (container, view, context) => pluginViewHost.mount(container, view.ref, 'page', context), unmount: container => pluginViewHost.unmount(container) },
  getViews: () => (state.pluginCatalog?.plugins || []).filter(plugin => plugin.status === 'active').flatMap(plugin => plugin.views || []),
  selection: target => state.pluginCatalog?.contentSelections?.[target]
}) : null;
pluginMainPages = pluginViewHost ? window.TokenMonitorPluginMainPages.create({
  document, container: document.getElementById('pluginMainPanel'), headingContainer: document.getElementById('pluginPageHeading'), actionsContainer: document.getElementById('pluginPageActions'), host: pluginViewHost, t,
  openWindow: ref => pluginBridge.openPage(ref),
  formatError: error => window.TokenMonitorPluginSettings.actionErrorMessage(error, t)
}) : null;
if (pluginViewHost) new MutationObserver(() => { pluginViewHost.refreshDemand(); syncPluginLimitsDemand(); }).observe(els.shell, { attributes: true, attributeFilter: ['class'] });
let pluginCatalogKey = '';
let pluginLimitReadingsKey = '';

function applyPluginCatalog(list) {
  if (!list) return list;
  state.pluginCatalog = list;
  // Home and the theme chips depend only on which plugins and views are
  // active; process metrics refresh every few seconds and must not re-render.
  const readingsKey = JSON.stringify(list.limits?.providers);
  const readingsChanged = readingsKey !== pluginLimitReadingsKey;
  pluginLimitReadingsKey = readingsKey;
  const key = JSON.stringify([list.limits?.modules, list.contentSelections, list.contentOrder, (list.plugins || []).map((plugin) => [plugin.id, plugin.name, plugin.status, plugin.revision,
    (plugin.views || []).map((view) => [view.ref, view.title, view.surfaces, view.placements?.page, view.placements?.notch]), plugin.skins, plugin.revision])]);
  if (key !== pluginCatalogKey) {
    pluginCatalogKey = key;
    state.limitProviderRenderSignature = '';
    render();
    renderViewSwitcher();
    renderFloatingBubbleContent();
    syncPluginLimitsDemand();
    void deliverTrayProviderIcons();
  } else if (readingsChanged) {
    state.limitProviderRenderSignature = '';
    if (state.breakdown === 'limits') renderLimits();
    renderHomeIfVisible();
    renderFloatingBubbleContent();
    void maybeUpdateBarsIcon();
  }
  return list;
}

async function loadPluginCatalog() {
  try {
    const list = applyPluginCatalog(await pluginBridge.list());
    return list;
  }
  catch (error) {
    // Initial failure must resolve the pending restored page. Later transient
    // failures retain the last known catalog until a successful refresh.
    if (!state.pluginCatalog) applyPluginCatalog({ enabled: false, plugins: [] });
    throw error;
  }
}

async function refreshPluginCatalog() {
  if (!pluginBridge) return;
  try { await loadPluginCatalog(); } catch (_) {}
}

// The tray bitmap has no DOM to observe, so its demand is the plugin items in
// the custom layout whenever that layout is the one being drawn.
function syncPluginTrayDemand() {
  if (!pluginViewHost) return;
  const refs = state.settings?.showTrayIcon !== false && state.settings?.trayContent === 'custom'
    ? trayLayoutApi.trayLayoutPluginRefs(state.settings?.trayCustomLayout) : [];
  if (!isRendererWindowHidden() && state.floatingBubble.collapsed && state.settings?.floatingBubbleContent === 'custom') {
    refs.push(...trayLayoutApi.trayLayoutPluginRefs(state.settings.floatingBubbleCustomLayout));
  }
  pluginViewHost.setExplicitDemand('tray', [...new Set(refs)]);
}

function pluginTrayViews(layout) {
  const views = {};
  for (const ref of trayLayoutApi.trayLayoutPluginRefs(layout)) {
    views[ref] = pluginViewHost?.state('tray', ref) || null;
  }
  return views;
}

if (pluginBridge) {
  pluginBridge.onViews((payload) => {
    pluginViewHost?.update(payload);
    if (payload?.surface === 'tray') { void maybeUpdateBarsIcon(); renderFloatingBubbleContent(); }
  });
  pluginBridge.onChanged(() => void refreshPluginCatalog());
}

let hibernateRevealPending = false;

function signalHibernateRevealIfReady() {
  if (!hibernateRevealPending || !initialSettingsApplied || !state.stats) return;
  hibernateRevealPending = false;
  window.tokenMonitor.signalAppearanceReady?.();
}

async function init() {
  // Subscribe before querying: a native appearance/accessibility change can
  // arrive while the initial state round trip is in flight.
  const materialPush = window.tokenMonitor.onNativeMaterialState;
  if (typeof materialPush === 'function') {
    materialPush((next) => {
      nativeMaterialRevision += 1;
      nativeMaterialState = glassRenderingApi.normalizeNativeMaterialState(next);
      glassRenderingApi.applyNativeMaterialClasses(nativeMaterialState);
      if (state.settings) applyAppearanceSettings(Object.assign({}, state.settings, ...pendingSettingsPatches, appearancePreview));
    });
  }
  const materialQueryRevision = nativeMaterialRevision;
  try {
    const initialMaterial = await window.tokenMonitor.getNativeMaterialState?.();
    if (materialQueryRevision === nativeMaterialRevision && initialMaterial) {
      nativeMaterialState = glassRenderingApi.normalizeNativeMaterialState(initialMaterial);
      glassRenderingApi.applyNativeMaterialClasses(nativeMaterialState);
    }
  } catch (_) {}
  // Subscribed before the app-info round trip, not after: a theme flipped while
  // that call is in flight would otherwise be missed until the next flip. The
  // seeded value then only fills in when no push has already answered.
  let systemUiThemeSeeded = false;
  const applySystemUiTheme = (dark) => {
    systemUiThemeSeeded = true;
    if (dark === state.systemDarkUi) return;
    state.systemDarkUi = dark;
    // Two caches carry baked-in ink and both go stale here: the generated bitmap
    // for the current mode, and the provider bitmaps main holds for the usage
    // modes. Repainting only the first leaves a black provider icon sitting on a
    // taskbar that just turned dark.
    void maybeUpdateBarsIcon();
    void deliverTrayProviderIcons();
  };

  window.tokenMonitor.onSystemUiThemePush?.((payload) => applySystemUiTheme(payload?.dark === true));
  try { state.appInfo = await window.tokenMonitor.getAppInfo?.(); } catch (_) {}
  setupSettingResets();

  // Seeding assigns directly: the rest of init delivers both icon sets anyway,
  // and settings have not loaded yet, so repainting from here would only churn.
  if (!systemUiThemeSeeded) state.systemDarkUi = state.appInfo?.systemDarkUi === true;

  state.settings = await window.tokenMonitor.getSettings();
  await refreshAccountOrder();
  if (state.settings.periodTabOrder?.length) ensureVisiblePeriod(state.settings.periodTabOrder);

  // Local appearance is sufficient for first reveal. Plugin discovery, sync,
  // updater and stats queries below must not hold the window off screen.
  // Tray startup also needs its saved appearance prepared before native show.
  applyVisibleSettingsAppearance();
  initialSettingsApplied = true;
  // A tray action can arrive at did-finish-load, before this asynchronous init
  // finishes. Replay it now, before the window can announce appearance, so the
  // first painted frame is the requested view or settings section.
  flushPendingTrayOpen();
  // The first snapshot can still be scanning when the window shows; paint each
  // view's loading shape now rather than the page's static zeros.
  if (!state.stats) renderAppContent();
  const hibernateReveal = new URLSearchParams(window.location.search).get('hibernateReveal') === '1';
  if (hibernateReveal) {
    // Do not reveal the recreated popover on the static zero defaults. Wait for
    // the first real stats snapshot; the main process still falls back after
    // its short wake timeout if stats do not arrive.
    hibernateRevealPending = true;
    signalHibernateRevealIfReady();
  } else if (state.windowVisible) {
    const signalAppearanceReady = () => window.tokenMonitor.signalAppearanceReady?.();
    // A retained WebContentsView can be document.hidden until its native host
    // shows. Prepare it now, without waiting on animation frames that pause while
    // hidden.
    if (document.hidden) signalAppearanceReady();
    else requestAnimationFrame(() => requestAnimationFrame(signalAppearanceReady));
  }
  await refreshPluginCatalog();
  syncPluginTrayDemand();

  applyEffectiveCurrencyRates();
  deliverTrayProviderIcons();

  // Upstream auto-updates are disabled in this fork.
  state.appUpdate = null;
  if (state.appInfo?.loginItemSupported) {
    state.settings.startAtLogin = Boolean(state.appInfo.loginItemOpenAtLogin);
  }
  syncSettingsForm();
  initialSettingsApplied = true;

  publishViewState();

  restartTimer();
  try {
    const status = await window.tokenMonitor.getStreamStatus?.();
    if (status) {
      state.streamConnected = Boolean(status.connected);
      state.mode = status.mode || state.mode;
      state.streamFailure = status.connected ? null : (status.reason ? { reason: status.reason, detail: status.detail ?? null } : null);
      setLiveDot(state.streamConnected);
    }
  } catch (_) {}
  await refreshStats();
  restartTimer();
  updateTitleFit();
}

// An open session follows a period change when the new period lists sessions,
// re-reading its detail for the new period (and range); otherwise it closes.
function followOpenSessionToPeriod() {
  if (state.openSession && fixedPeriodRangesApi.supportsBreakdown(state.period, 'session', {
    native: Boolean(currentNativeRangeSnapshot())
  })) {
    if (state.openSession.kind === 'session-group') {
      const period = state.stats?.periods?.[state.period];
      const summary = sessionRowsForPeriod(period).find((row) => row.key === state.openSession.summary.key);
      if (summary || pagedSessionsPending()) {
        state.openSession = { kind: 'session-group', period: state.period, summary: summary || state.openSession.summary };
      } else {
        state.openSession = null;
      }
    } else {
      state.openSession = null;
    }
  } else if (state.openSession) {
    state.openSession = null;
  }
}

periodTabs.addEventListener('click', (event) => {
  const tab = event.target.closest('.tab');
  if (!tab) return;
  if (tab === els.monthPeriodTab && fixedPeriodRangesApi.slotForSelection(state.period) === 'month') {
    event.stopPropagation();
    setPeriodMenuOpen(!state.periodMenuOpen, { focus: state.periodMenuOpen ? '' : 'current' });
    return;
  }
  setPeriodMenuOpen(false);
  const snapshot = captureBreakdownMotion();
  if (!setPeriod(tab.dataset.period)) return;
  syncPeriodTabs();
  followOpenSessionToPeriod();
  state.rowSignature = '';
  state.periodMotionActive = true;
  render();
  state.periodMotionActive = false;
  animateBreakdownFrom(snapshot, { duration: periodBreakdownMotionDuration(), synchronized: true });
});

for (const button of els.monthPeriodMenu?.querySelectorAll('[data-fixed-period]') || []) {
  button.addEventListener('click', async (event) => {
    event.stopPropagation();
    const selection = fixedPeriodRangesApi.normalizeMonthMode(button.dataset.fixedPeriod);
    setPeriodMenuOpen(false, { restoreFocus: true });
    const snapshot = captureBreakdownMotion();
    const changed = setPeriod(selection);
    state.settings.periodMonthMode = selection;
    syncPeriodTabs();
    if (changed) {
      followOpenSessionToPeriod();
      state.rowSignature = '';
      state.periodMotionActive = true;
      render();
      state.periodMotionActive = false;
      animateBreakdownFrom(snapshot, { duration: periodBreakdownMotionDuration(), synchronized: true });
    }
    await saveSettings({ periodMonthMode: selection });
  });
}

els.monthPeriodTab?.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  setPeriodMenuOpen(true, { focus: event.key === 'ArrowUp' ? 'last' : 'first' });
});

els.monthPeriodMenu?.addEventListener('keydown', (event) => {
  if (event.key === 'Tab') {
    setPeriodMenuOpen(false);
    return;
  }
  const buttons = periodMenuButtons();
  const currentIndex = buttons.findIndex((button) => button === event.target);
  fixedPeriodRangesApi.handlePeriodMenuNavigation(event, {
    currentIndex,
    itemCount: buttons.length,
    focusIndex: focusPeriodMenuButton
  });
});

document.addEventListener('click', (event) => {
  if (!state.periodMenuOpen) return;
  if (els.monthPeriodMenu?.contains(event.target) || els.monthPeriodTab?.contains(event.target)) return;
  setPeriodMenuOpen(false);
});

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  hideHomeTrendTooltip();
  if (state.periodMenuOpen) {
    event.preventDefault();
    setPeriodMenuOpen(false, { restoreFocus: true });
  }
});

els.breakdown.addEventListener('scroll', settleOffscreenBreakdownNumbers, { passive: true });

els.breakdown.addEventListener('keydown', (event) => {
  sessionRowsApi.handleBreakdownRowKeydown(event);
});

els.pinButton.addEventListener('click', (event) => {
  // Pointer focus would keep .window-actions:focus-within true after the cursor
  // leaves, pinning the hover-only controls open. Keyboard activation keeps
  // focus so the controls remain reachable without a pointer.
  if (event.detail > 0) els.pinButton.blur();
  saveSettings({ windowBehavior: nextWindowBehavior(currentWindowBehavior()) });
});
initFooterActionDisclosure();
els.settingsButton.addEventListener('click', (event) => {
  if (state.viewSwitcherOpen) setViewSwitcherOpen(false);
  els.settingsPanel.classList.toggle('hidden');
  const settingsOpen = isSettingsPanelOpen();
  // Settings is an overlay over a surface that keeps rendering behind it, so
  // closing it needs no catch-up repaint. Only the panel's own DOM has to be
  // caught up when it opens, because its renderers idle while it is closed.
  if (settingsOpen) {
    hideHomeTrendTooltip();

    syncSettingsForm();
  }
  els.shell.classList.toggle('settings-open', settingsOpen);
  syncLiveTokenRateFooterState();
  syncPluginLimitsDemand();
  if (!settingsOpen && event.detail > 0) els.settingsButton.blur();
  els.shell.style.transform = 'translateZ(0)';
  requestAnimationFrame(() => { els.shell.style.transform = ''; });
  ensureServiceStatusTicker();

});

// Both, not just the mark: either one reveals the reading on hover, so a click or hold that
// only worked on one of them would leave the other looking broken. The suppression listener
// must be registered before the existing toggle listener so a long hold does not also toggle
// the persisted speed/burn framing when its pointerup synthesizes a click.

els.appTitleMark?.addEventListener('pointerdown', startTokenRateBoost);
els.liveDot?.addEventListener('pointerdown', startTokenRateBoost);
els.appTitleMark?.addEventListener('lostpointercapture', (event) => {
  // A normal pointerup has already entered settling before capture is released. Only an
  // unexpected loss while boosting is a cancellation; otherwise the release animation would
  // be cut off immediately by the browser's follow-up lostpointercapture event.
  cancelTokenRateBoost(event, { preserveSettling: true });
});
els.liveDot?.addEventListener('lostpointercapture', (event) => {
  cancelTokenRateBoost(event, { preserveSettling: true });
});
els.appTitleMark?.addEventListener('click', suppressTokenRateClickAfterHold);
els.liveDot?.addEventListener('click', suppressTokenRateClickAfterHold);
els.appTitleMark?.addEventListener('click', toggleTokenRateMode);
els.liveDot?.addEventListener('click', toggleTokenRateMode);
els.liveTokenRate?.addEventListener('click', toggleTokenRateMode);
if (els.liveTokenRate && els.liveTokenRateCard && els.liveTokenRateCardBody) {
  bindLiveTokenRateCard(els.liveTokenRate, els.liveTokenRateCard, els.liveTokenRateCardBody, () => renderLiveTokenRate(true));
}

els.languageInput?.addEventListener('change', async () => {
  await saveSettings({ language: els.languageInput.value });
});

void loadBackgroundImage();

els.sessionSortToggle.addEventListener('click', () => {
  state.sessionSort = state.sessionSort === 'tokens' ? 'recent' : 'tokens';
  state.sessionPage = 0;
  els.breakdown.scrollTop = 0;
  render();
});
els.sessionSearchToggle?.addEventListener('click', () => {
  const open = !state.sessionSearchOpen;
  setSessionSearchOpen(open, { focus: open });
  render({ fromSearch: true });
});
let sessionSearchComposing = false;
els.sessionSearchInput?.addEventListener('compositionstart', () => {
  sessionSearchComposing = true;
});
els.sessionSearchInput?.addEventListener('compositionend', () => {
  sessionSearchComposing = false;
  if (state.sessionSearchOpen) updateSessionSearchQuery(els.sessionSearchInput.value);
});
els.sessionSearchInput?.addEventListener('input', (event) => {
  if (!state.sessionSearchOpen || sessionSearchComposing || event.isComposing) return;
  updateSessionSearchQuery(els.sessionSearchInput.value);
});
els.sessionSearchInput?.addEventListener('search', () => {
  if (state.sessionSearchOpen && !sessionSearchComposing) updateSessionSearchQuery(els.sessionSearchInput.value);
});
els.sessionSearchClear?.addEventListener('click', () => {
  updateSessionSearchQuery('');
  els.sessionSearchInput?.focus({ preventScroll: true });
});
els.sessionSearchInput?.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || event.isComposing) return;
  event.preventDefault();
  event.stopPropagation();
  if (sessionSearchQuery()) {
    updateSessionSearchQuery('');
    els.sessionSearchInput?.focus({ preventScroll: true });
    return;
  }
  setSessionSearchOpen(false);
  render({ fromSearch: true });
  els.sessionSearchToggle?.focus({ preventScroll: true });
});
els.sessionToolFilterItems.addEventListener('scroll', updateSessionToolScrollButtons, { passive: true });
els.sessionToolPrevious.addEventListener('click', () => scrollSessionTools(-1));
els.sessionToolNext.addEventListener('click', () => scrollSessionTools(1));
new ResizeObserver(updateSessionToolScrollButtons).observe(els.sessionToolFilterItems);

els.showLiveTokenRateInput.addEventListener('change', () => saveSettings({
  showLiveTokenRate: els.showLiveTokenRateInput.checked
}));

els.compactTokenUnitsInput.addEventListener('change', () => saveSettings({
  compactTokenUnits: els.compactTokenUnitsInput.value
}));
window.addEventListener('resize', () => {
  if (!numberAnimHandle) fitTotalNumber();
  refreshFloatingBubbleBitmapForDeviceScale();
});

els.startAtLoginInput?.addEventListener('change', () => saveSettings({ startAtLogin: els.startAtLoginInput.checked }));

els.refreshButton.addEventListener('click', () => {
  if (state.breakdown === 'status') refreshStatusViewManually().catch(() => {});
  else {
    if (state.breakdown === 'session' && !state.openSession) {
      reasonixSessionList = null;
      loadReasonixSessionList();
    }
    refreshStats({ force: true, feedback: true });
  }
});
els.minButton.addEventListener('click', (event) => {
  if (event.detail > 0) els.minButton.blur();
  window.tokenMonitor.minimize();
});
els.closeButton.addEventListener('click', (event) => {
  if (event.detail > 0) els.closeButton.blur();
  window.tokenMonitor.close();
});
els.openDashboardButton?.classList.toggle('hidden', typeof window.tokenMonitor?.openDashboard !== 'function');
els.openDashboardButton?.addEventListener('click', (event) => {
  if (event.detail > 0) els.openDashboardButton.blur();
  window.tokenMonitor?.openDashboard?.();
});
els.trendsPanel?.addEventListener('click', (event) => {
  if (event.target.closest('.trends-spark, .trends-open-hint')) window.tokenMonitor.openDashboard();
});
els.trendsPanel?.addEventListener('keydown', (event) => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.closest('.trends-spark')) {
    event.preventDefault();
    window.tokenMonitor.openDashboard();
  }
});
els.floatingBubbleTab.addEventListener('pointerdown', handleFloatingBubblePointerDown);
els.floatingBubbleTab.addEventListener('pointermove', handleFloatingBubblePointerMove);
els.floatingBubbleTab.addEventListener('pointerup', handleFloatingBubblePointerUp);
els.floatingBubbleTab.addEventListener('pointercancel', (event) => { finishFloatingBubbleDrag(event.pointerId); });
els.floatingBubbleTab.addEventListener('mouseenter', handleFloatingBubbleHoverEnter);
els.floatingBubbleTab.addEventListener('mouseleave', handleFloatingBubbleHoverLeave);
document.documentElement.addEventListener('mouseleave', handleDocumentHoverLeave);
document.documentElement.addEventListener('mouseleave', hideTrendTooltip);
window.addEventListener('blur', handleTrendsWindowBlur);
window.addEventListener('blur', hideHomeTrendTooltip);
window.addEventListener('resize', hideHomeTrendTooltip);
document.documentElement.addEventListener('mouseenter', clearHoverCollapseTimer);
els.floatingBubbleTab.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  window.tokenMonitor.expandFloatingBubble?.();
});

async function runAppUpdateAction() {
  const mode = appUpdatePresentationApi.appUpdateActionMode(state.appUpdate);
  if (mode === 'install') {
    state.appUpdate = await window.tokenMonitor.installAppUpdate();
  } else if (mode === 'download') {
    state.appUpdate = await window.tokenMonitor.downloadAppUpdate();
  } else if (mode === 'release') {
    const latest = state.appUpdate?.latest;
    if (!latest?.htmlUrl) return;
    await window.tokenMonitor.openExternal(latest.htmlUrl);
  } else {
    return;
  }
  renderAppUpdatePill();

}

if (els.appUpdatePillAction && els.appUpdatePopover) {
  els.appUpdatePillAction.addEventListener('click', async () => {
    if (els.appUpdatePillAction.getAttribute('aria-disabled') === 'true') {
      showAppUpdatePopover();
      return;
    }
    if (appUpdatePresentationApi.appUpdateActionMode(state.appUpdate) === 'release') hideAppUpdatePopover();
    await runAppUpdateAction();
  });

  for (const target of [els.appUpdatePillAction, els.appUpdatePopover]) {
    target.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      if (target === els.appUpdatePopover || els.appUpdatePopover.matches(':popover-open')) clearAppUpdateCardTimers();
      else scheduleAppUpdatePopoverOpen();
    });
    target.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'touch') return;
      scheduleAppUpdatePopoverClose();
    });
  }

  els.appUpdatePillAction.addEventListener('focus', () => {
    if (suppressAppUpdateCardFocusOpen) {
      suppressAppUpdateCardFocusOpen = false;
      return;
    }
    if (els.appUpdatePillAction.matches(':focus-visible')) showAppUpdatePopover();
  });
  els.appUpdatePillAction.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' || event.shiftKey || !els.appUpdatePopover.matches(':popover-open')) return;
    const dismiss = els.appUpdatePopoverDismiss?.classList.contains('hidden') || els.appUpdatePopoverDismiss?.disabled
      ? null
      : els.appUpdatePopoverDismiss;
    const target = dismiss || (els.appUpdatePopoverBody?.classList.contains('hidden') ? null : els.appUpdatePopoverBody);
    if (!target) return;
    event.preventDefault();
    target.focus();
  });
  for (const target of [els.appUpdatePillAction, els.appUpdatePopover]) {
    target.addEventListener('focusout', (event) => {
      const next = event.relatedTarget;
      if (next && (els.appUpdatePopover.contains(next) || next === els.appUpdatePillAction)) return;
      if (els.appUpdatePopover.matches(':hover') || els.appUpdatePillAction.matches(':hover')) return;
      hideAppUpdatePopover();
    });
  }

  document.addEventListener('pointerdown', (event) => {
    if (!els.appUpdatePopover.matches(':popover-open')) return;
    if (els.appUpdatePopover.contains(event.target) || els.appUpdatePill?.contains(event.target)) return;
    hideAppUpdatePopover();
  }, true);
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !els.appUpdatePopover.matches(':popover-open')) return;
    hideAppUpdatePopover();
  });

  els.appUpdatePopover.addEventListener('toggle', (event) => {
    const open = event.newState === 'open';
    if (els.appUpdatePillAction.hasAttribute('aria-haspopup')) {
      els.appUpdatePillAction.setAttribute('aria-expanded', String(open));
    }
  });

  els.appUpdatePopoverDismiss?.addEventListener('click', async () => {
    const version = state.appUpdate?.latest?.version;
    if (!version) return;
    hideAppUpdatePopover();
    state.appUpdate = await window.tokenMonitor.dismissAppUpdate(version);
    renderAppUpdatePill();

  });

  for (const container of [els.appUpdatePopoverBody, els.appUpdateNotesBody].filter(Boolean)) {
    container.addEventListener('click', async (event) => {
      const link = event.target.closest('[data-release-url]');
      if (!link || !container.contains(link)) return;
      await window.tokenMonitor.openExternal(link.dataset.releaseUrl);
    });
  }

  window.addEventListener('resize', () => {
    if (els.appUpdatePopover.matches(':popover-open')) positionAppUpdatePopover();
  });
}

window.tokenMonitor.onSettingsPush?.((next) => {
  if (!next) return;
  state.settingsPushRevision += 1;
  void refreshAccountOrder();
  for (const key of Object.keys(appearancePreview)) {
    if (JSON.stringify(next[key]) !== JSON.stringify(state.settings?.[key])) delete appearancePreview[key];
  }
  setRendererSettings(next);

  syncPluginTrayDemand();
  applyEffectiveCurrencyRates();
  observeDisplayLiveTokenRates(state.stats);
  preserveSettingsPanelScroll(syncSettingsForm);
  if (isSettingsSurfaceVisible()) render(); else statsRenderScheduler.request();
  maybeUpdateBarsIcon();
});

window.tokenMonitor.codex.onActiveAccount?.((account) => {
  if (!account) return;
  applyCodexOptimisticActiveAccount(account);
  renderLimits();

  maybeUpdateBarsIcon();
});

reducedMotionMedia?.addEventListener?.('change', () => {
  if (motionPreferenceApi.normalize(state.settings?.reduceMotion) !== 'system') return;
  applyReduceMotionPreference('system');
});

// The main process sends tray navigation as soon as did-finish-load fires,
// which can be earlier than the asynchronous settings load above. Dispatching
// then would open the panel or switch views against the default state; keep the
// last request until init has applied the saved settings instead.
let pendingTrayOpen = null;

function dispatchTrayOpen(request) {
  // An explicit tray view outranks the saved startup preference. Consume the
  // one-time preference so the later syncSettingsForm() cannot replace it; a
  // plugin page as the last view leaves the query seed absent, so this is not
  // already covered by initialViewState.
  if (request.kind === 'view') initialBreakdownPreferenceApplied = true;
  if (request.kind === 'view') openViewFromTray(request.value);
  else openSettingsPanel(request.value);
}

function handleTrayOpenRequest(kind, value) {
  if (!initialSettingsApplied || !state.settings) {
    pendingTrayOpen = { kind, value };
    return;
  }
  dispatchTrayOpen({ kind, value });
}

function flushPendingTrayOpen() {
  if (!pendingTrayOpen) return;
  const request = pendingTrayOpen;
  pendingTrayOpen = null;
  dispatchTrayOpen(request);
}

window.tokenMonitor.onOpenSettings?.((section) => handleTrayOpenRequest('settings', section));
window.tokenMonitor.onOpenView?.((viewId) => handleTrayOpenRequest('view', viewId));

window.tokenMonitor.onFloatingBubbleState?.((payload) => {
  applyFloatingBubbleState(payload);
});

window.tokenMonitor.onHubPush?.((payload) => {
  if (!payload?.info) return;
  state.hubInfo = payload.info;
  if (payload.info.icloud) state.icloudStatus = payload.info.icloud;
  // The first switch to Host mode generates the shared secret asynchronously
  // after settings:update has already returned, so mirror the freshly minted
  // value back into state + input — otherwise the Shared Secret field stays
  // blank and other devices can't pair until the user clicks Regenerate.
  if (payload.info.secret && payload.info.secret !== state.settings?.hubHostSecret) {
    state.settings = { ...state.settings, hubHostSecret: payload.info.secret };
  }
});

function renderConnectionStatus(surface = visibleStatsSurface()) {
  if (surface !== 'main') return;
  setLiveDot(state.streamConnected);
  setStatus(statusTextFor(state.mode, state.streamConnected));
}

function renderStatsUpdate() {
  const surface = visibleStatsSurface();
  renderConnectionStatus(surface);
  if (surface === 'bubble') {
    renderFloatingBubbleContent();
    signalContentReady();
    return;
  }
  if (surface !== 'main') return;
  render();
  if (!isSettingsSurfaceVisible()) return;
  signalContentReady();
}

const statsRenderScheduler = statsRenderSchedulerApi.createStatsRenderScheduler({
  isHidden: isRendererWindowHidden,
  render: renderStatsUpdate
});
// Pulled once up front, then only while TOTAL sessions/projects show it.
// Settings' archived count is counted in main (requestArchivedSessionCount), and
// bot identity arrives in a compact snapshot projection; neither needs the list.
function allTimeSessionsNeeded() {
  if (!allTimeSessions.loaded()) return true;
  return state.period === 'allTime' && (state.breakdown === 'session' || state.breakdown === 'project');
}
const allTimeSessions = allTimeSessionsApi.createAllTimeSessionsLoader({
  fetchSessions: (snapshotId) => window.tokenMonitor.getAllTimeSessions(snapshotId),
  currentSnapshot: () => state.stats?.snapshot,
  needed: allTimeSessionsNeeded,
  projectSessions: (sessions) => window.TokenMonitorSessionTitleDisplay.withoutSessionTitles(sessions),
  projectionKey: () => false,
  onLoaded: () => {
    if (state.stats) replaceDerivedStats(sessionStatsForDisplay(allTimeSessions.attach(state.stats)));
    statsRenderScheduler.request();
  },
  onError: (error) => console.log(`[stats] all-time sessions failed: ${error?.message || error}`)
});
function handleWindowVisibilityChange() {
  syncPluginLimitsDemand();
  syncPluginTrayDemand();
  pluginViewHost?.refreshDemand();
  if (!statsRenderScheduler.visibilityChanged()) return;
  if (isRendererWindowHidden()) cancelTokenRateBoost();
  else applyFloatingBubbleState(state.floatingBubble, { renderContent: false });
  const settingsVisible = isSettingsSurfaceVisible();
  if (settingsDomSyncPending || (settingsVisible && !isNativeWindowTransfer())) syncSettingsForm();
  statsRenderScheduler.flush();
  if (liveTokenRateRenderPending && !isRendererWindowHidden()) renderLiveTokenRate();
  if (settingsVisible) {
    renderConnectionStatus();
    // syncSettingsForm() is not a stats render, so a window revealed straight
    // into Settings still needs to report that its visible content has painted.
    signalContentReady();
  }
  ensureServiceStatusTicker();
}
document.addEventListener('visibilitychange', handleWindowVisibilityChange);
document.addEventListener('visibilitychange', hideTrendTooltip);
const windowActivationFocus = window.TokenMonitorWindowActivationFocus.create({ document, shell: els.shell, header: document.querySelector('.titlebar') });
window.tokenMonitor.onWindowVisibilityPush?.((visible) => {
  if (!visible) windowActivationFocus.cancel();
  if (!visible) hideTrendTooltip();
  state.windowVisible = visible;
  handleWindowVisibilityChange();
});
window.tokenMonitor.onWindowSummoned(() => windowActivationFocus.summon());
window.tokenMonitor.onWindowSummonCancelled(() => windowActivationFocus.cancel());

window.tokenMonitor.onLiveTokenRatePush?.((reading) => {
  widgetLiveRate = reading;
  renderLiveTokenRate();
});
window.tokenMonitor.onStatsPush?.((payload) => {
  if (!payload) return;
  if (payload.event === 'session-activity') {
    localSessionActivity = payload.data;
    replaceDerivedStats(applyLocalSessionActivity(state.stats));
    statsRenderScheduler.request();
    return;
  }
  let incomingStats = null;
  if (payload.event === 'status') {
    state.streamConnected = Boolean(payload.data?.connected);
    if (payload.data?.mode) state.mode = payload.data.mode;
    if (payload.data?.icloud) state.icloudStatus = payload.data.icloud;
    state.streamFailure = state.streamConnected ? null : (payload.data?.reason ? { reason: payload.data.reason, detail: payload.data.detail ?? null } : state.streamFailure);
  } else {
    if (payload.data?.stats) {
      incomingStats = payload.data.stats;
      state.statsDeltaResyncPending = null;
    } else if (payload.data?.statsDelta) {
      incomingStats = window.TokenMonitorStatsDelta?.applyStatsDelta(statsWithNativeRangePeriods(state.stats), payload.data.statsDelta) || null;
      if (!incomingStats) {
        // Recover on the stats push channel, where a full snapshot arrives
        // before any delta based on it. The invoke reply carries no stats.
        if (!state.statsDeltaResyncPending) {
          const request = window.tokenMonitor.getStats({ deltaResync: true }).catch(() => {});
          state.statsDeltaResyncPending = request;
          void request.finally(() => {
            if (state.statsDeltaResyncPending === request) state.statsDeltaResyncPending = null;
          });
        }
        return;
      }
    } else {
      return;
    }
    // Local overlays and adopted reads update data independently of the
    // Hub SSE transport. Preserve its current Offline/error state until a
    // real stream status or remote stats event proves the connection changed.
    if (!['local', 'presentation', 'read'].includes(payload.data?.reason)) {
      state.streamConnected = true;
      state.streamFailure = null;
    }
    if (payload.data?.mode) state.mode = payload.data.mode;
    if (payload.data?.icloud) state.icloudStatus = payload.data.icloud;
    allTimeSessions.invalidate();
    state.stats = sessionStatsForDisplay(allTimeSessions.attach(incomingStats));
    observeDisplayLiveTokenRates(state.stats);
    if (typeof signalHibernateRevealIfReady === 'function') signalHibernateRevealIfReady();
    applyCodexActiveAccountFromStats();
    // Progressive mid-tick pushes never carry a fresh history scan (see
    // AGENTS.md collector notes), so only the final push can retire the
    // "just turned trends on" loading state without a flash back to empty.
    if (payload.data?.reason !== 'progress') state.trendsActivating = false;
  }
  if (payload.event === 'status') {
    if (isRendererWindowHidden()) statsRenderScheduler.request();
    else renderConnectionStatus();
  }
  if (incomingStats) {
    if (fixedPeriodRangesApi.isDerived(state.period)) {
      // Keep the currently rendered range stable while a new History revision is
      // fetched; repaint once with the coherent snapshot instead of flashing an
      // intermediate loading layout.
      if (fixedPeriodHistoryNeedsWarmup()) {
        if (syncedFixedPeriodKey() || canRenderNativeDevices()) statsRenderScheduler.request();
        void warmFixedPeriodHistory({ renderOnComplete: true });
      } else {
        statsRenderScheduler.request();
      }
    } else {
      statsRenderScheduler.request();
      void warmFixedPeriodHistory({ renderOnComplete: false });
    }
    maybeUpdateBarsIcon();
  }
  restartTimer();
});

function pickWorstProvider(stats) {
  return window.TokenMonitorTrayText.pickWorstLimitProvider(stats);
}

function pickWorstSessionProvider(stats) {
  return window.TokenMonitorTrayText.pickLimitProviderByKindPriority(stats, ['session', 'weekly']);
}

function pickWorstWeeklyProvider(stats) {
  return window.TokenMonitorTrayText.pickWorstLimitProvider(stats, { kind: 'weekly' });
}

function roundedRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

const trayProviderImages = {};
const trayProviderImageIds = new WeakMap();
const trayProviderImageOpticalSamples = new WeakMap();
const trayProviderIconsRequested = new Set();
let trayProviderIconsLoading = new Set();
const trayProviderIconDeliveryGuard = window.TokenMonitorTrayProviderIcons.createTrayProviderIconDeliveryGuard();
let customTrayClockTimer = null;

function providerImageOpticalSample(image) {
  const cached = trayProviderImageOpticalSamples.get(image);
  if (cached) return cached;

  const sampleSize = 128;
  const canvas = document.createElement('canvas');
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, sampleSize, sampleSize);

  let bounds = { x: 0, y: 0, width: sampleSize, height: sampleSize };
  // Whether the mark is drawn in one flat ink, i.e. authored `fill="currentColor"`
  // and meant to be re-inked, as opposed to brand artwork that must be left alone.
  // The rule itself lives in isFlatInkPixels so it can be tested against pixels
  // directly; pixels we cannot read back (a future non-local image) leave it
  // false, which means untinted.
  let flatInk = false;
  try {
    const pixels = ctx.getImageData(0, 0, sampleSize, sampleSize).data;
    flatInk = window.TokenMonitorTrayProviderIcons.isFlatInkPixels(pixels);
    let minX = sampleSize;
    let minY = sampleSize;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < sampleSize; y += 1) {
      for (let x = 0; x < sampleSize; x += 1) {
        if (pixels[(y * sampleSize + x) * 4 + 3] <= 12) continue;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
    if (maxX >= minX && maxY >= minY) {
      bounds = {
        x: minX,
        y: minY,
        width: maxX - minX + 1,
        height: maxY - minY + 1
      };
    }
  } catch (_) {
    // Keep the original frame if a future non-local image cannot be inspected.
  }

  const sample = { canvas, bounds, flatInk };
  trayProviderImageOpticalSamples.set(image, sample);
  return sample;
}

function paintProviderImage(ctx, image, x, y, size, templateColor = '', optical = {}) {
  const {
    trayProviderOpticalLayout,
    trayProviderOpticalRatio
  } = window.TokenMonitorTrayProviderIcons;
  const sample = providerImageOpticalSample(image);
  const opticalRatio = trayProviderOpticalRatio(trayProviderImageIds.get(image), optical);
  const layout = trayProviderOpticalLayout(sample.bounds, size, opticalRatio);
  const maskSize = Math.max(1, Math.round(size));
  const mask = document.createElement('canvas');
  mask.width = maskSize;
  mask.height = maskSize;
  const maskCtx = mask.getContext('2d');
  maskCtx.drawImage(
    sample.canvas,
    sample.bounds.x,
    sample.bounds.y,
    sample.bounds.width,
    sample.bounds.height,
    layout.x,
    layout.y,
    layout.width,
    layout.height
  );
  if (templateColor) {
    maskCtx.globalCompositeOperation = 'source-in';
    maskCtx.fillStyle = templateColor;
    maskCtx.fillRect(0, 0, maskSize, maskSize);
  }
  ctx.drawImage(mask, x, y, size, size);
}

// Which ink a provider mark is drawn in. An explicit colour always wins — the
// menubar previews and the floating bubble pass their own, and the bubble
// deliberately passes none to keep the artwork in colour. `trayInk` is set only
// by the two paths that hand a bitmap to the system tray, where a monochrome
// mark has to be re-inked for a dark taskbar (see trayProviderGlyphInk).
function trayGlyphInk(options, image) {
  if (options?.templateIconColor) return options.templateIconColor;
  if (options?.trayInk !== true || !image) return '';
  return window.TokenMonitorTrayText.trayProviderGlyphInk(
    state.appInfo?.platform,
    state.systemDarkUi,
    providerImageOpticalSample(image).flatInk
  );
}

function drawProviderImage(ctx, image, x, y, size, contrastHalo = false, templateColor = '', optical = {}) {
  if (contrastHalo) {
    const lightSurface = themePresetsApi.isLightHex(resolvedThemeColor('bg'));
    ctx.save();
    ctx.shadowColor = lightSurface ? 'rgba(0, 0, 0, 0.58)' : 'rgba(255, 255, 255, 0.82)';
    ctx.shadowBlur = Math.max(2, Math.round(size * 0.1));
    paintProviderImage(ctx, image, x, y, size, templateColor, optical);
    ctx.restore();
  }
  paintProviderImage(ctx, image, x, y, size, templateColor, optical);
}

function renderBarsIcon(stats, height = 44, picker = pickWorstProvider, colors = {}, options = {}) {
  const trackColor = colors.track || 'rgba(0, 0, 0, 0.32)';
  const fillColor = colors.fill || 'rgba(0, 0, 0, 1)';
  const selection = picker(stats);
  if (!selection) return null;
  const { providerRecord } = selection;
  const providerImage = trayProviderImages[providerRecord.provider];
  const { trayBarFillWidth, trayBarsLayout } = window.TokenMonitorTrayBars;
  const layout = trayBarsLayout(height);

  const canvas = document.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, layout.width, layout.height);

  if (providerImage) {
    drawProviderImage(
      ctx,
      providerImage,
      layout.padX,
      layout.iconY,
      layout.iconSize,
      options.providerContrastHalo === true,
      trayGlyphInk(options, providerImage)
    );
  }

  function drawBar(y, percent) {
    roundedRectPath(ctx, layout.barsX, y, layout.barsWidth, layout.barHeight, layout.radius);
    ctx.fillStyle = trackColor;
    ctx.fill();
    const fillW = trayBarFillWidth(limitFillPercent(percent, undefined, Boolean(state.settings?.showLimitUsed)), layout.barsWidth);
    if (!fillW) return;
    // Clip-to-track + flat fillRect: a rounded rect's tiny corners get lost when the icon is downscaled into the menubar.
    ctx.save();
    roundedRectPath(ctx, layout.barsX, y, layout.barsWidth, layout.barHeight, layout.radius);
    ctx.clip();
    ctx.fillStyle = fillColor;
    ctx.fillRect(layout.barsX, y, fillW, layout.barHeight);
    ctx.restore();
  }

  // Read the selection's resolved percentages, not the raw windows: a balance
  // window carries no wire percentage and would draw an empty (exhausted) bar.
  drawBar(layout.barsStartY, selection.primaryPercent);
  drawBar(layout.barsStartY + layout.barHeight + layout.barGap, selection.secondaryPercent);
  return canvas.toDataURL('image/png');
}

function pickConfiguredSessionProviders(stats, configOrder) {
  return window.TokenMonitorTrayText.pickConfiguredLimitProviders(stats, {
    limitProviderOrder: configOrder,
    limitProviders: configOrder,
    showLimitUsed: Boolean(state.settings?.showLimitUsed)
  });
}

function renderAllSessionsIcon(stats, height = 44, configOrder, colors = {}, options = {}) {
  const trackColor = colors.track || 'rgba(0, 0, 0, 0.32)';
  const fillColor = colors.fill || 'rgba(0, 0, 0, 1)';
  const picks = pickConfiguredSessionProviders(stats, configOrder);
  if (picks.length === 0) return null;
  // With one tool, preserve its canonical pair; a lone weekly/billing window is
  // promoted to the top lane and the lower lane remains an empty track.
  if (picks.length === 1) return renderBarsIcon(stats, height, () => picks[0], colors, options);

  const { trayBarFillWidth, trayBarsLayout } = window.TokenMonitorTrayBars;
  const layout = trayBarsLayout(height, { contentOnly: true });
  const canvas = document.createElement('canvas');
  canvas.width = layout.width;
  canvas.height = layout.height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, layout.width, layout.height);

  // No per-row icons — order in the dropdown identifies which row is which tool.
  // Keep the canvas to just the bars, so the tray does not reserve a blank icon area.
  function drawBar(y, percent) {
    roundedRectPath(ctx, layout.barsX, y, layout.barsWidth, layout.barHeight, layout.radius);
    ctx.fillStyle = trackColor;
    ctx.fill();
    const fillW = trayBarFillWidth(limitFillPercent(percent, undefined, Boolean(state.settings?.showLimitUsed)), layout.barsWidth);
    if (!fillW) return;
    ctx.save();
    roundedRectPath(ctx, layout.barsX, y, layout.barsWidth, layout.barHeight, layout.radius);
    ctx.clip();
    ctx.fillStyle = fillColor;
    ctx.fillRect(layout.barsX, y, fillW, layout.barHeight);
    ctx.restore();
  }

  // The picker's resolved remaining percentage, not the raw window: drawBar
  // applies the used-mode flip itself, and a balance window has no wire
  // percentage to read.
  drawBar(layout.barsStartY, picks[0].remaining);
  drawBar(layout.barsStartY + layout.barHeight + layout.barGap, picks[1].remaining);
  return canvas.toDataURL('image/png');
}

function renderLimitSessionsIcon(stats, height = 44, configOrder, colors = {}, options = {}) {
  const picks = pickConfiguredSessionProviders(stats, configOrder);
  if (picks.length === 0) return null;

  const textColor = colors.text || colors.fill || 'rgba(0, 0, 0, 1)';
  const { trayBarsLayout } = window.TokenMonitorTrayBars;
  const layout = trayBarsLayout(height);
  const iconSize = layout.iconSize;
  const gap = Math.max(3, Math.round(height * 0.1));
  const separator = ' · ';
  const padX = options.contentOnly === true ? 0 : layout.padX;
  const fontSize = Math.round(height * 0.68);
  const font = `500 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;

  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  measureCtx.font = font;
  // `percent` / `secondaryPercent` are already mode-adjusted by the picker and
  // handle balance windows, which carry no wire percentage of their own.
  const visiblePicks = picks.length === 1
    ? [{
        ...picks[0],
        text: [picks[0].percent, picks[0].secondaryPercent]
          .filter((percent) => percent !== null && percent !== undefined)
          .map((percent) => formatPercent(percent))
          .join(separator)
      }]
    : picks.map((pick) => ({
        ...pick,
        text: formatPercent(pick.percent)
      }));
  const entries = visiblePicks.map((pick) => {
    const text = pick.text;
    const image = trayProviderImages[pick.providerRecord.provider];
    const textWidth = Math.ceil(measureCtx.measureText(text).width);
    const iconWidth = image ? iconSize + gap : 0;
    return { pick, text, image, width: iconWidth + textWidth };
  }).filter((entry) => entry.text);
  if (entries.length === 0) return null;

  const separatorWidth = Math.ceil(measureCtx.measureText(separator).width);
  const width = Math.ceil(
    padX * 2 +
    entries.reduce((sum, entry) => sum + entry.width, 0) +
    separatorWidth * Math.max(0, entries.length - 1)
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textColor;

  let x = padX;
  const centerY = height / 2;
  entries.forEach((entry, index) => {
    if (entry.image) {
      drawProviderImage(ctx, entry.image, x, layout.iconY, iconSize,
        options.providerContrastHalo === true,
        trayGlyphInk(options, entry.image)
      );
      x += iconSize + gap;
    }
    ctx.fillText(entry.text, x, centerY + 1);
    x += Math.ceil(ctx.measureText(entry.text).width);
    if (index < entries.length - 1) {
      ctx.fillText(separator, x, centerY + 1);
      x += separatorWidth;
    }
  });
  return canvas.toDataURL('image/png');
}

function trayComposerSampleStats() {
  const resetSoon = new Date(Date.now() + 3 * 60 * 60 * 1000 + 7 * 60 * 1000).toISOString();
  const resetLater = new Date(Date.now() + 6 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000).toISOString();
  return {
    periods: {
      today: { totalTokens: 1_240_000, costUsd: 12.34 },
      month: { totalTokens: 18_600_000, costUsd: 184.2 },
      allTime: { totalTokens: 225_437_666, costUsd: 1502.72 }
    },
    limits: {
      providers: [
        {
          provider: 'codex',
          status: 'ok',
          accountKey: 'preview-codex',
          accountEmail: 'you@example.com',
          sourceDetail: 'app',
          windows: [
            { kind: 'session', label: '', remainingPercent: 64, resetsAt: resetSoon },
            { kind: 'weekly', label: '', remainingPercent: 42, resetsAt: resetLater }
          ]
        },
        {
          provider: 'claude',
          status: 'ok',
          accountKey: 'preview-claude',
          accountEmail: 'work@example.com',
          sourceDetail: 'oauth',
          windows: [
            { kind: 'session', label: '', remainingPercent: 78, resetsAt: resetSoon },
            { kind: 'weekly', label: '', remainingPercent: 57, resetsAt: resetLater }
          ]
        }
      ]
    }
  };
}

function statsForTrayComposer() {
  const sample = trayComposerSampleStats();
  const liveProviders = desktopSurfaceStats()?.limits?.providers;
  return {
    ...sample,
    ...desktopSurfaceStats(),
    periods: {
      ...sample.periods,
      ...(desktopSurfaceStats()?.periods || {})
    },
    limits: Array.isArray(liveProviders) && liveProviders.some((provider) => provider?.status === 'ok' && !provider?.stale)
      ? desktopSurfaceStats().limits
      : sample.limits
  };
}

function drawTrayFallbackMark(ctx, value, x, y, size, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `600 ${Math.round(size * 0.46)}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(value === 'app' ? 'Σ' : String(value || '?').slice(0, 1).toUpperCase(), x + size / 2, y + size / 2 + 1);
  ctx.restore();
}

function trayTextCanvasFont(item, fontSize, defaultWeight) {
  return window.TokenMonitorTrayTypography.font(item, fontSize, defaultWeight);
}

function trayTextHorizontalScale(item) {
  return window.TokenMonitorTrayTypography.horizontalScale(item);
}

function trayTextSpaceScale(item) {
  return window.TokenMonitorTrayTypography.spaceScale(item);
}

function trayTextRuns(ctx, text, item) {
  const spaceScale = trayTextSpaceScale(item);
  return (String(text).match(/\s+|\S+/g) || ['']).map((value) => {
    const blank = /^\s+$/.test(value);
    return {
      value,
      blank,
      width: ctx.measureText(value).width * (blank ? spaceScale : 1)
    };
  });
}

function measureTrayText(ctx, text, item, horizontalScale = 1) {
  return trayTextRuns(ctx, text, item)
    .reduce((width, run) => width + run.width, 0) * horizontalScale;
}

function drawTrayText(ctx, text, x, y, item, horizontalScale = 1) {
  const spaceScale = trayTextSpaceScale(item);
  if (spaceScale === 1 && horizontalScale === 1) {
    ctx.fillText(text, x, y);
    return;
  }

  const runs = trayTextRuns(ctx, text, item);
  const rawWidth = runs.reduce((width, run) => width + run.width, 0);
  const alignment = ctx.textAlign;
  const startX = alignment === 'right' || alignment === 'end'
    ? -rawWidth
    : alignment === 'center'
      ? -rawWidth / 2
      : 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(horizontalScale, 1);
  ctx.textAlign = 'left';
  let cursor = startX;
  for (const run of runs) {
    if (!run.blank) ctx.fillText(run.value, cursor, 0);
    cursor += run.width;
  }
  ctx.restore();
}

function drawCustomTrayProviderBadge(ctx, x, y, size, color) {
  const { trayProviderBadgeLayout } = window.TokenMonitorTrayProviderIcons;
  const layout = trayProviderBadgeLayout(size);
  const badgeX = x + layout.x;
  const badgeY = y + layout.y;
  const { badgeSize, radius, borderWidth } = layout;
  ctx.save();
  roundedRectPath(ctx, badgeX, badgeY, badgeSize, badgeSize, radius);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = borderWidth;
  ctx.strokeStyle = color;
  ctx.stroke();

  // Custom tray images remain macOS template images. Cut the sigma out of the
  // badge alpha so the mark survives the menu-bar tint as negative space.
  const left = badgeX + badgeSize * 0.29;
  const right = badgeX + badgeSize * 0.72;
  const top = badgeY + badgeSize * 0.27;
  const middle = badgeY + badgeSize * 0.5;
  const bottom = badgeY + badgeSize * 0.73;
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(right, top);
  ctx.lineTo(left, top);
  ctx.lineTo(badgeX + badgeSize * 0.56, middle);
  ctx.lineTo(left, bottom);
  ctx.lineTo(right, bottom);
  ctx.lineWidth = Math.max(1, badgeSize * 0.13);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#000000';
  ctx.stroke();
  ctx.restore();
}

function drawCustomTrayProviderImage(ctx, img, provider, x, y, size, options = {}) {
  const showBadge = options.showProviderBadge === true && provider && provider !== 'app';
  const inset = showBadge ? Math.max(1, Math.round(size * 0.07)) : 0;
  const imageSize = size - inset * 2;
  drawProviderImage(
    ctx,
    img,
    x + inset,
    y + inset,
    imageSize,
    options.providerContrastHalo === true,
    trayGlyphInk(options, img)
  );
  if (showBadge) {
    drawCustomTrayProviderBadge(
      ctx,
      x,
      y,
      size,
      options.templateIconColor || options.textColor || '#000000'
    );
  }
}

function renderCustomTrayItemCanvas(item, height = 44, colors = {}, options = {}) {
  const trackColor = colors.track || 'rgba(0, 0, 0, 0.32)';
  const fillColor = colors.fill || 'rgba(0, 0, 0, 1)';
  const textColor = colors.text || fillColor;
  const h = Math.max(16, Math.round(height));

  if (item.type === 'plugin') return renderPluginTrayItemCanvas(item, h, { trackColor, textColor });

  if (item.type === 'spacer') {
    const isDot = item.variant === 'dot';

    const canvas = document.createElement('canvas');
    canvas.width = window.TokenMonitorTrayTypography.spacerWidth(item, h);
    canvas.height = h;
    if (isDot) {
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = textColor;
      ctx.beginPath();
      ctx.arc(canvas.width / 2, h / 2, Math.max(1, h * 0.055), 0, Math.PI * 2);
      ctx.fill();
    } else if (options.spacerGuide) {
      const ctx = canvas.getContext('2d');
      ctx.strokeStyle = trackColor;
      ctx.setLineDash([1, 2]);
      ctx.beginPath();
      ctx.moveTo(0.5, h * 0.2);
      ctx.lineTo(0.5, h * 0.8);
      ctx.moveTo(canvas.width - 0.5, h * 0.2);
      ctx.lineTo(canvas.width - 0.5, h * 0.8);
      ctx.stroke();
    }
    return canvas;
  }

  if (item.type === 'icon') {
    const canvas = document.createElement('canvas');
    canvas.width = h;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const provider = item.provider || 'app';
    const providerImage = trayProviderImages[provider];
    if (providerImage) {
      drawCustomTrayProviderImage(
        ctx,
        providerImage,
        provider,
        0,
        0,
        h,
        { ...options, textColor }
      );
    } else {
      drawTrayFallbackMark(ctx, provider, 0, 0, h, textColor);
    }
    return canvas;
  }

  if (item.type === 'bars') {
    const { trayBarFillWidth, trayBarsLayout } = window.TokenMonitorTrayBars;
    const showIcon = item.icon !== 'none';
    const barLayout = trayBarsLayout(h, { contentOnly: !showIcon });
    const canvas = document.createElement('canvas');
    canvas.width = barLayout.width;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const rows = item.rows.length > 1 ? item.rows.slice(0, 2) : item.rows.slice(0, 1);
    const drawBar = (row, y) => {
      roundedRectPath(ctx, barLayout.barsX, y, barLayout.barsWidth, barLayout.barHeight, barLayout.radius);
      ctx.fillStyle = trackColor;
      ctx.fill();
      const fillWidth = trayBarFillWidth(row.percent, barLayout.barsWidth);
      if (!fillWidth) return;
      ctx.save();
      roundedRectPath(ctx, barLayout.barsX, y, barLayout.barsWidth, barLayout.barHeight, barLayout.radius);
      ctx.clip();
      ctx.fillStyle = fillColor;
      ctx.fillRect(barLayout.barsX, y, fillWidth, barLayout.barHeight);
      ctx.restore();
    };
    if (showIcon) {
      const preferredIndex = item.icon === 'second' ? 1 : 0;
      const provider = item.icon === 'app'
        ? 'app'
        : trayLayoutApi.preferredRowProvider(rows, preferredIndex);
      const providerImage = trayProviderImages[provider];
      if (providerImage) {
        drawCustomTrayProviderImage(
          ctx,
          providerImage,
          provider,
          barLayout.padX,
          barLayout.iconY,
          barLayout.iconSize,
          { ...options, textColor }
        );
      } else {
        drawTrayFallbackMark(ctx, provider || '?', barLayout.padX, barLayout.iconY, barLayout.iconSize, textColor);
      }
    }
    const ys = rows.length > 1
      ? [barLayout.barsStartY, barLayout.barsStartY + barLayout.barHeight + barLayout.barGap]
      : [Math.round((h - barLayout.barHeight) / 2)];
    rows.forEach((row, index) => {
      drawBar(row, ys[index]);
    });
    return canvas;
  }

  if (item.type === 'stack') {
    const rows = item.rows.slice(0, 2);
    const showIcon = item.icon !== 'none';
    const preferredIndex = item.icon === 'second' ? 1 : 0;
    const provider = item.icon === 'app'
      ? 'app'
      : trayLayoutApi.preferredRowProvider(rows, preferredIndex);
    const iconSize = h;
    const iconGap = window.TokenMonitorTrayTypography.iconGap(h);
    const fontSize = Math.max(8, Math.round(h * 0.43));
    const font = trayTextCanvasFont(item, fontSize, 600);
    const horizontalScale = trayTextHorizontalScale(item);
    const measure = document.createElement('canvas').getContext('2d');
    measure.font = font;
    const textWidth = Math.max(
      ...rows.map((row) => measureTrayText(measure, row.text || '--', item, horizontalScale)),
      1
    );
    const padX = Math.max(1, Math.round(h * 0.04));
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(textWidth) + padX * 2 + (showIcon ? iconSize + iconGap : 0);
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const alignment = item.alignment === 'left' ? 'left' : 'right';
    let textX = alignment === 'right' ? canvas.width - padX : padX;
    if (showIcon) {
      const providerImage = trayProviderImages[provider];
      if (providerImage) {
        drawCustomTrayProviderImage(
          ctx,
          providerImage,
          provider,
          0,
          0,
          iconSize,
          { ...options, textColor }
        );
      } else {
        drawTrayFallbackMark(ctx, provider || '?', 0, 0, iconSize, textColor);
      }
      if (alignment === 'left') textX += iconSize + iconGap;
    }
    ctx.font = font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = alignment;
    const textBaselineOffset = Math.max(1, Math.round(h * 0.025));
    rows.forEach((row, index) => {
      ctx.fillStyle = row.available === false ? trackColor : textColor;
      drawTrayText(
        ctx,
        row.text || '--',
        textX,
        h * (index === 0 ? 0.28 : 0.72) + textBaselineOffset,
        item,
        horizontalScale
      );
    });
    return canvas;
  }

  const text = item.text || '--';
  const fontSize = Math.round(h * 0.68);
  const font = trayTextCanvasFont(item, fontSize, 500);
  const horizontalScale = trayTextHorizontalScale(item);
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = font;
  const padX = Math.max(1, Math.round(h * 0.04));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(measureTrayText(measure, text, item, horizontalScale)) + padX * 2);
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = item.available === false ? trackColor : textColor;
  drawTrayText(ctx, text, padX, h / 2 + 1, item, horizontalScale);
  return canvas;
}

// Author drawing uses the App's bitmap composition; the OS still owns the menu.
function renderPluginTrayItemCanvas(item, h, { trackColor, textColor }) {
  const view = item.plugin;
  const canvas = document.createElement('canvas'); canvas.width = h; canvas.height = h;
  if (view?.entry && pluginViewHost?.renderTray(view, canvas, { height: h, textColor, trackColor })) return canvas;
  const size = Math.round(h * 0.7);
  pluginViewsApi.drawIcon(canvas.getContext('2d'), view?.icon || 'dot', {
    x: (h - size) / 2, y: (h - size) / 2, size, color: textColor
  });
  return canvas;
}

function renderCustomTrayLayout(stats, layout, height = 44, colors = {}, options = {}) {
  const codexProviders = (stats?.limits?.providers || []).filter((provider) => provider?.provider === 'codex');
  const selectedCodexKey = String(state.codexActiveAccount?.accountKey || '').trim();
  const detectedCodexKey = String(localLiveCodexProvider()?.accountKey || '').trim();
  const activeCodexKey = [selectedCodexKey, detectedCodexKey].find((accountKey) => (
    accountKey && codexProviders.some((provider) => provider.accountKey === accountKey)
  )) || '';
  const resolved = trayLayoutApi.resolveTrayLayout(layout, stats, {
    currency: currentCurrency(),
    ...compactTokenDisplayOptions(),
    nowMs: Date.now(),
    activeAccountKeys: activeCodexKey ? { codex: activeCodexKey } : {},
    availableProviderIds: Object.keys(trayProviderImages),
    liveTokenRates: options.liveTokenRates || displayLiveTokenRateSamples(),
    liveTokenRateFormatter: options.liveTokenRateFormatter || ((value) => formatLiveTokenRate(value)),
    pluginViews: pluginTrayViews(layout)
  });
  const items = resolved.items.filter(item => !item.omit && (item.type !== 'plugin' || item.available)).map((item) => (
    item.type === 'text'
      && item.metric === 'account'
      && state.settings?.maskLimitAccountEmails === true
      ? { ...item, text: accountIdentityApi.maskEmailAddress(item.text) }
      : item
  ));
  const segments = items.map((item) => renderCustomTrayItemCanvas(item, height, colors, options));
  if (!segments.length) return null;
  const gap = Math.max(1, Math.round(height * 0.03));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, segments.reduce((width, segment) => width + segment.width, 0) + gap * Math.max(0, segments.length - 1));
  canvas.height = Math.max(16, Math.round(height));
  const ctx = canvas.getContext('2d');
  let x = 0;
  for (const segment of segments) {
    ctx.drawImage(segment, x, 0);
    x += segment.width + gap;
  }
  return canvas.toDataURL('image/png');
}

function barsDataUrlForMode(mode, size = 44, colors, options = {}) {
  const stats = options.stats || desktopSurfaceStats();
  if (mode === 'barsAllSessions') return renderAllSessionsIcon(stats, size, configuredLimitProviderOrder(), colors, options);
  const pickers = { barsSession: pickWorstSessionProvider, barsWeekly: pickWorstWeeklyProvider };
  return renderBarsIcon(stats, size, pickers[mode] || pickWorstProvider, colors, options);
}

function liveTokenRateTrayLayout() {
  return {
    version: trayLayoutApi.VERSION,
    items: [
      trayLayoutApi.createTrayLayoutItem('appIcon', { idFactory: () => 'live-rate-app-icon' }),
      trayLayoutApi.createTrayLayoutItem('liveTokenRate', { idFactory: () => 'live-rate-value' })
    ]
  };
}

function trayDataUrlForMode(mode, size = 44, colors, options = {}) {
  if (mode === 'liveTokenRate') {
    return renderCustomTrayLayout(
      options.stats || desktopSurfaceStats() || statsForTrayComposer(),
      liveTokenRateTrayLayout(),
      size,
      colors,
      options
    );
  }
  if (mode === 'custom') {
    return renderCustomTrayLayout(
      options.stats || desktopSurfaceStats() || statsForTrayComposer(),
      options.layout || state.settings?.trayCustomLayout,
      size,
      colors,
      {
        showProviderBadge: state.settings?.showTrayProviderBadge === true,
        ...options
      }
    );
  }
  if (mode === 'limitsAllSessions') {
    return renderLimitSessionsIcon(options.stats || desktopSurfaceStats(), size, configuredLimitProviderOrder(), colors, options);
  }
  return barsDataUrlForMode(mode, size, colors, options);
}

async function maybeUpdateBarsIcon() {
  syncTrayProviderIconDemand();
  syncCustomTrayClockTimer();
  const mode = state.settings?.trayContent;
  if (!window.TokenMonitorTrayText.isGeneratedTrayIconMode(mode)) return;
  if (!window.tokenMonitor.setTrayIcons) return;
  // Ink follows the surface the shell will draw this on, not the app's own theme
  // (see trayGeneratedIconColors) — on a dark taskbar the historical black made
  // the icon invisible.
  const colors = window.TokenMonitorTrayText.trayGeneratedIconColors(state.appInfo?.platform, state.systemDarkUi);
  const dataUrl = trayDataUrlForMode(mode, 44, colors, { trayInk: true });
  try { await window.tokenMonitor.setTrayIcons({ [mode]: dataUrl || null }); } catch (_) {}
}

function syncCustomTrayClockTimer() {
  const clockNeeded = (
    state.settings?.trayContent === 'custom'
      && trayLayoutApi.trayLayoutNeedsClock(state.settings?.trayCustomLayout)
  ) || (
    state.settings?.floatingBubbleContent === 'custom'
      && trayLayoutApi.trayLayoutNeedsClock(state.settings?.floatingBubbleCustomLayout)
  );
  if (clockNeeded && !customTrayClockTimer) {
    customTrayClockTimer = setInterval(() => {
      void maybeUpdateBarsIcon({ refreshComposers: false });
      if (isRendererWindowHidden()) statsRenderScheduler.request();
      else renderFloatingBubbleContent();
    }, 30 * 1000);
  } else if (!clockNeeded && customTrayClockTimer) {
    clearInterval(customTrayClockTimer);
    customTrayClockTimer = null;
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`load failed: ${src}`));
    img.src = src;
  });
}

function providerImageToPngDataUrl(img, size, showBadge = false, options = {}) {
  const { trayProviderBadgeLayout } = window.TokenMonitorTrayProviderIcons;
  const layout = trayProviderBadgeLayout(size);
  const canvas = document.createElement('canvas');
  canvas.width = layout.iconSize;
  canvas.height = layout.iconSize;
  const ctx = canvas.getContext('2d');
  const imageInset = showBadge ? Math.max(1, Math.round(layout.iconSize * 0.07)) : 0;
  const imageSize = layout.iconSize - imageInset * 2;
  // Only the tray delivery marks itself standalone: there the mark is the whole
  // icon and Windows expects it to fill its cell. The composer's provider picker
  // renders previews through here too and keeps the composed optical inset.
  const optical = { standalone: options.standalone === true, platform: state.appInfo?.platform };
  if (showBadge) {
    ctx.save();
    ctx.shadowColor = 'rgba(255, 255, 255, 0.95)';
    ctx.shadowBlur = Math.max(2, Math.round(layout.iconSize * 0.1));
    paintProviderImage(ctx, img, imageInset, imageInset, imageSize, '', optical);
    ctx.restore();
  }
  drawProviderImage(
    ctx,
    img,
    imageInset,
    imageInset,
    imageSize,
    false,
    trayGlyphInk({ templateIconColor: options.templateColor, trayInk: options.trayInk }, img),
    optical
  );

  if (!showBadge) return canvas.toDataURL('image/png');

  const { x, y, badgeSize, radius, borderWidth } = layout;
  roundedRectPath(ctx, x, y, badgeSize, badgeSize, radius);
  ctx.fillStyle = '#1688f8';
  ctx.fill();
  ctx.lineWidth = borderWidth;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  // Draw the project's sigma mark as geometry so it remains crisp without a font dependency.
  const left = x + badgeSize * 0.29;
  const right = x + badgeSize * 0.72;
  const top = y + badgeSize * 0.27;
  const middle = y + badgeSize * 0.5;
  const bottom = y + badgeSize * 0.73;
  ctx.beginPath();
  ctx.moveTo(right, top);
  ctx.lineTo(left, top);
  ctx.lineTo(x + badgeSize * 0.56, middle);
  ctx.lineTo(left, bottom);
  ctx.lineTo(right, bottom);
  ctx.lineWidth = Math.max(2, badgeSize * 0.13);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
  return canvas.toDataURL('image/png');
}

function trayProviderIconDemand() {
  const demand = window.TokenMonitorTrayProviderIcons.trayProviderIconDemand({
    stats: state.stats,
    layouts: ['trayCustomLayout', 'floatingBubbleCustomLayout', 'notchCustomLayout']
      .map((key) => state.settings?.[key])
  });
  return [...demand].filter((id) => trayIconProviderIds.has(id));
}

// A provider that starts reporting usage after startup needs its mark delivered
// before the tray can pick it. An id counts as requested while the latest
// finished delivery sent its mark to main or failed to load it, so a failed
// mark cannot turn every stats push into another delivery, while one dropped
// by a superseded delivery, or left out of a later one, is asked for again.
// Ids the current delivery is still loading are left to it.
function syncTrayProviderIconDemand() {
  if (!state.settings || !window.tokenMonitor.setTrayIcons) return;
  if (trayProviderIconDemand().some((id) => !trayProviderIconsRequested.has(id) && !trayProviderIconsLoading.has(id))) {
    void deliverTrayProviderIcons();
  }
}

// Draws only ever read the 128 px optical sample, so keep that canvas as the
// provider's image and let the decoded SVG go.
async function loadTrayProviderMark(path) {
  const sample = providerImageOpticalSample(await loadImage(path));
  trayProviderImageOpticalSamples.set(sample.canvas, sample);
  return sample.canvas;
}

async function deliverTrayProviderIcons(showBadge = state.settings?.showTrayProviderBadge === true) {
  if (!window.tokenMonitor.setTrayIcons) return;
  const deliveryId = trayProviderIconDeliveryGuard.begin();
  const demand = trayProviderIconDemand();
  trayProviderIconsLoading = new Set(demand);
  const sources = window.TokenMonitorTrayProviderIcons.trayProviderIconSources(demand);
  sources.app = '../../../assets/icons/tray-token-monitor.png';
  const modules = state.pluginCatalog?.limits?.modules || [];
  for (const module of modules) {
    const icon = module.presentation?.icon;
    const source = icon?.data || (icon?.native ? window.TokenMonitorTrayProviderIcons.trayProviderIconSources([icon.native])[icon.native] : module.identityIcon);
    if (source) sources[module.id] = source;
  }
  for (const id of Object.keys(trayProviderImages)) if (id.startsWith('plugin:') && !sources[id]) delete trayProviderImages[id];
  const icons = {};
  const failed = [];
  for (const [id, path] of Object.entries(sources)) {
    try {
      // Built-in marks never change, so a redelivery for the badge or the system
      // theme repaints from the kept sample. Plugin icons can, so reload those.
      const img = id.startsWith('plugin:')
        ? await loadImage(path)
        : trayProviderImages[id] || await loadTrayProviderMark(path);
      if (!trayProviderIconDeliveryGuard.isCurrent(deliveryId)) return;
      trayProviderImages[id] = img;
      trayProviderImageIds.set(img, id);
      if (!id.startsWith('plugin:')) icons[id] = providerImageToPngDataUrl(img, 44, showBadge, { trayInk: true, standalone: true });
    } catch (_) {
      if (!trayProviderIconDeliveryGuard.isCurrent(deliveryId)) return;
      failed.push(id);
      if (id.startsWith('plugin:')) delete trayProviderImages[id];
    }
  }
  if (!trayProviderIconDeliveryGuard.isCurrent(deliveryId)) return;
  // Drop absent built-in bitmaps so main can use its fallback until a fresh
  // mark arrives, even if it changes providers while the renderer is hidden.
  const cleared = Object.fromEntries([...trayIconProviderIds].map((id) => [id, null]));
  await window.tokenMonitor.setTrayIcons({ ...cleared, ...icons });
  if (!trayProviderIconDeliveryGuard.isCurrent(deliveryId)) return;
  trayProviderIconsRequested.clear();
  for (const id of [...Object.keys(icons), ...failed]) trayProviderIconsRequested.add(id);
  trayProviderIconsLoading = new Set();
  // Provider images may unlock a richer bars icon now that they're cached.
  maybeUpdateBarsIcon({ refreshOpenPreview: true });
  renderFloatingBubbleContent();
}

// Account cards reflect THIS machine's configured credential, so read the
// local device's RAW limits from state.stats.devices — NOT the collapsed
// state.stats.limits.providers. In sync mode, aggregateLimits() collapses a
// local `unauthorized` row out in favor of a remote `ok` (providerCollapseKey
// for grok and keyless minimax rows is just the provider name;
// pickBetterProvider keeps the higher statusRank). Searching the aggregate
// would miss the local row and fall back to the remote `ok`, falsely reporting
// an invalid local key as Linked. Only legacy/non-aggregated stats without a
// `devices` array may fall back to the aggregate; once raw device rows are
// present they are authoritative.
function localDeviceLimitsProviders() {
  return accountIdentityApi.localDeviceLimitsProviders(
    state.stats,
    state.settings?.deviceId || ''
  );
}

const selectProviderIcons = new Map();
const appSelects = window.TokenMonitorAppSelects.mount({
  document, t, fonts: fontSettingsApi,
  providerIcon(id) {
    if (!limitMarksWithIcon.has(id)) return null;
    if (!selectProviderIcons.has(id)) selectProviderIcons.set(id, doc => {
      const icon = doc.createElement('span');
      icon.className = `limit-icon row-icon-${id}`;
      return icon;
    });
    return selectProviderIcons.get(id);
  }
});
window.addEventListener('unload', () => appSelects.destroy(), { once: true });
init();
