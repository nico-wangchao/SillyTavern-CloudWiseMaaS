// Extracted verbatim from index.js for unit testing

function modelTakesReasoningEffort(modelId) {
    const noEffort = new Set(['glm-5.3', 'glm-5.3-flash', 'qwen3.7-max']);
    return !noEffort.has(modelId);
}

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

export { adjustRequest, modelTakesReasoningEffort };
