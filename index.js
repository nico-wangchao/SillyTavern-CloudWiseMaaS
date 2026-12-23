/**
 * CloudWise MaaS provider extension for SillyTavern.
 *
 * Adds CloudWise MaaS to the Chat Completion source list, in the "Custom Providers" group.
 * Under the hood it is a Custom (OpenAI-compatible) connection with the MaaS endpoint, model list
 * and request adjustments already filled in. The user picks the provider, enters a key and connects.
 *
 * CloudWise MaaS is an OpenAI-compatible relay serving third-party lab models (Zhipu GLM, DeepSeek,
 * Moonshot Kimi, Alibaba Qwen) through one endpoint, so the generic Custom path covers it. What this
 * extension adds over plain Custom (OpenAI-compatible) is the endpoint, the model suggestions, and the
 * two request fixes this host needs — see CUSTOMIZE 5.
 */

/* global SillyTavern */

/** @typedef {import('../../../custom-providers.js').CustomProviderDefaults} CustomProviderDefaults */
/** @typedef {import('../../../custom-providers.js').ModelSetup} ModelSetup */
/** @typedef {import('../../../custom-providers.js').AuthPolicy} AuthPolicy */
/** @typedef {import('../../../custom-providers.js').CustomProviderControls} CustomProviderControls */
/** @typedef {import('../../../custom-providers.js').Registration} Registration */

// ===== CUSTOMIZE 1: identity ================================================
const PROVIDER_ID = 'cloudwise-maas';
const PROVIDER_LABEL = 'CloudWise MaaS';

// ===== CUSTOMIZE 2: connection ==============================================
/** @type {CustomProviderDefaults} */
const CONNECTION = {
    // US region. The Hong Kong region is https://api.cloudwise.ai/api/v1.
    custom_url: 'https://api-us.cloudwise.ai/api/v1',

    // Model that is preselected. "glm-5.3" is the default in the host's own docs and the one the
    // provider catalog marks as the default.
    custom_model: 'glm-5.3',
    custom_include_headers: '',
    // The host ignores `max_tokens` and caps output through `max_completion_tokens`. SillyTavern
    // sends `max_tokens`, so block 5 renames it per request instead of dropping the user's value.
    custom_exclude_body: '',
    custom_include_body: '',
    custom_prompt_post_processing: '',
};

// ===== CUSTOMIZE 3: models, key and links ===================================
/** @type {ModelSetup} */
const MODELS = {
    // The host publishes GET /v1/models, so the real list appears after connecting.
    mode: 'discover',
    // Shown before the first connection. Context windows and output caps are separate limits on this
    // host, and both come from GET /v1/models.
    suggestions: [
        { id: 'glm-5.3', label: 'GLM-5.3' },
        { id: 'glm-5.3-flash', label: 'GLM-5.3 Flash' },
        { id: 'glm-5.2', label: 'GLM-5.2' },
        { id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro' },
        { id: 'deepseek-v4-flash', label: 'DeepSeek V4 Flash' },
        { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash' },
        { id: 'kimi-k3', label: 'Kimi K3' },
        { id: 'qwen3.7-max', label: 'Qwen3.7 Max' },
    ],
};

/** @type {AuthPolicy} */
const AUTH = { mode: 'bearer', required: true };

const LINKS = {
    documentationUrl: 'https://maas-us.cloudwise.ai/ai-agents/opencode/',
    supportUrl: 'https://maas-us.cloudwise.ai/',
    note: 'Get an API key from the CloudWise MaaS console, then paste it here.',
};

// ===== CUSTOMIZE 4: which SillyTavern settings your provider shows ==========
// The host accepts temperature, top_p, and for most models a reasoning effort. It takes no top_k:
// the catalog lists top_k for none of its chat models, and the gateway accepts the key without
// acting on it, so sending one would be a setting that does nothing.
/** @type {CustomProviderControls} */
const CONTROLS = {
    hide: ['top_k'],
    show: ['reasoning_effort'],
};

// ===== CUSTOMIZE 5: adjust each request =====================================
/**
 * Two fixes this host needs, both established by probing the live endpoint:
 *
 * 1. `max_tokens` is ignored. A request with max_tokens=8 and no max_completion_tokens returned
 *    78 tokens, so the field has to be renamed rather than left in place.
 * 2. `reasoning_effort` is only meaningful on the models that expose a reasoning toggle.
 *    glm-5.3 and glm-5.3-flash always think and reject thinking.type=disabled; qwen3.7-max takes
 *    enable_thinking + thinking_budget instead of an effort level. On those models an effort value
 *    would either be ignored or rejected, so it is dropped there.
 *
 * @param {object} request The Chat Completion request SillyTavern built
 * @param {object} settings This extension's saved settings (see block 6)
 */
function adjustRequest(request, settings) {
    if (request.max_tokens !== undefined) {
        request.max_completion_tokens = request.max_tokens;
        delete request.max_tokens;
    }

    if (request.reasoning_effort !== undefined && !modelTakesReasoningEffort(request.model)) {
        delete request.reasoning_effort;
    }

    if (settings.extraBody) {
        request.custom_include_body = [request.custom_include_body, settings.extraBody].filter(Boolean).join('\n');
    }
}

/**
 * Whether a model accepts `reasoning_effort`.
 *
 * False for the two always-thinking GLM models and for qwen3.7-max, which toggles through
 * enable_thinking instead. True for everything else, including models discovered later: an unknown
 * id is assumed to take the parameter, because dropping it silently would be the worse failure.
 *
 * @param {string} modelId
 */
function modelTakesReasoningEffort(modelId) {
    const noEffort = new Set(['glm-5.3', 'glm-5.3-flash', 'qwen3.7-max']);
    return !noEffort.has(modelId);
}

// ===== CUSTOMIZE 6: your own settings =======================================
// One free-text box for body fields the provider catalog adds later, so a new parameter does not
// need a new extension release.
const DEFAULT_SETTINGS = {
    extraBody: '',
};

const OWN_INPUTS = [
    {
        key: 'extraBody',
        label: 'Extra body fields (YAML)',
        textarea: true,
        placeholder: 'e.g.\nthinking:\n  type: disabled',
    },
];

// ===== You should not need to change anything below =========================

const SETTINGS_KEY = `provider_${PROVIDER_ID}`;
const LOG_PREFIX = `[Provider: ${PROVIDER_LABEL}]`;
/** @type {Registration|null} */
let registration = null;

function getSettings() {
    const { extensionSettings } = SillyTavern.getContext();
    // Keep the same object: the inputs hold a reference to it.
    const saved = extensionSettings[SETTINGS_KEY] ??= {};
    Object.assign(saved, { ...DEFAULT_SETTINGS, ...saved });
    return saved;
}

function isActive() {
    return Boolean(registration) && SillyTavern.getContext().customProviders.active() === registration.id;
}

/**
 * @param {object} request The request SillyTavern built
 * @param {{customProviderId: string|null}} [context] Says which provider the request was built for
 */
function onRequestReady(request, context) {
    if (registration && context?.customProviderId === registration.id) {
        adjustRequest(request, getSettings());
    }
}

function renderOwnInputs() {
    const slot = document.getElementById('custom_provider_extension_settings');
    if (!slot || !isActive() || slot.childElementCount) {
        return;
    }

    const settings = getSettings();
    for (const input of OWN_INPUTS) {
        const label = document.createElement('label');
        label.textContent = input.label;
        const field = document.createElement(input.textarea ? 'textarea' : 'input');
        field.className = 'text_pole';
        if (input.textarea) {
            field.rows = 4;
            field.placeholder = input.placeholder ?? '';
        } else {
            field.type = 'text';
        }
        field.value = settings[input.key] ?? '';
        field.addEventListener('input', () => {
            settings[input.key] = field.value;
            SillyTavern.getContext().saveSettingsDebounced();
        });
        label.append(field);
        slot.append(label);
    }
}

export function onActivate() {
    if (registration) {
        return;
    }

    const { customProviders, eventSource, eventTypes } = SillyTavern.getContext();
    if (!customProviders || customProviders.apiVersion !== 1) {
        console.warn(`${LOG_PREFIX} This SillyTavern version does not support Custom providers (API version 1). Nothing was added.`);
        return;
    }

    try {
        registration = customProviders.register(PROVIDER_ID, {
            label: PROVIDER_LABEL,
            defaults: CONNECTION,
            models: MODELS,
            auth: AUTH,
            controls: CONTROLS,
            ...LINKS,
        });
    } catch (error) {
        console.error(`${LOG_PREFIX} Could not register the provider:`, error);
        return;
    }

    eventSource.on(eventTypes.CHAT_COMPLETION_SETTINGS_READY, onRequestReady);
    eventSource.on(eventTypes.CUSTOM_CONNECTION_CHANGED, renderOwnInputs);
    eventSource.on(eventTypes.CHATCOMPLETION_SOURCE_CHANGED, renderOwnInputs);
    renderOwnInputs();
}

export function onDisable() {
    if (!registration) {
        return;
    }

    const { eventSource, eventTypes } = SillyTavern.getContext();
    eventSource.removeListener(eventTypes.CHAT_COMPLETION_SETTINGS_READY, onRequestReady);
    eventSource.removeListener(eventTypes.CUSTOM_CONNECTION_CHANGED, renderOwnInputs);
    eventSource.removeListener(eventTypes.CHATCOMPLETION_SOURCE_CHANGED, renderOwnInputs);
    registration.unregister();
    registration = null;
    document.getElementById('custom_provider_extension_settings')?.replaceChildren();
}
