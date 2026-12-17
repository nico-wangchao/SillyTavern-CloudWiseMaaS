import assert from "node:assert/strict";
import { test } from "node:test";
import { adjustRequest, modelTakesReasoningEffort } from "./logic.mjs";

test("renames max_tokens to max_completion_tokens", () => {
    // The host ignores max_tokens: a call with max_tokens=8 and no
    // max_completion_tokens returned 78 tokens, so the field must be renamed,
    // not merely left in place.
    const req = { model: "glm-5.3", max_tokens: 512 };
    adjustRequest(req, {});
    assert.equal(req.max_completion_tokens, 512);
    assert.equal(req.max_tokens, undefined);
});

test("keeps max_completion_tokens when max_tokens is absent", () => {
    const req = { model: "glm-5.3", max_completion_tokens: 256 };
    adjustRequest(req, {});
    assert.equal(req.max_completion_tokens, 256);
    assert.equal(req.max_tokens, undefined);
});

test("drops reasoning_effort on models with no effort knob", () => {
    // glm-5.3 rejects thinking.type=disabled and always thinks; there is no
    // effort level to set.
    for (const model of ["glm-5.3", "glm-5.3-flash", "qwen3.7-max"]) {
        const req = { model, reasoning_effort: "high" };
        adjustRequest(req, {});
        assert.equal(req.reasoning_effort, undefined, model);
    }
});

test("keeps reasoning_effort on models that accept it", () => {
    for (const model of ["glm-5.2", "deepseek-v4-pro", "deepseek-v4-flash", "deepseek-v4.1-flash", "kimi-k3"]) {
        const req = { model, reasoning_effort: "high" };
        adjustRequest(req, {});
        assert.equal(req.reasoning_effort, "high", model);
    }
});

test("assumes an unknown model accepts reasoning_effort", () => {
    // Dropping the parameter silently would be the worse failure for a model
    // added to the host after this extension shipped.
    assert.equal(modelTakesReasoningEffort("some-new-model"), true);
    const req = { model: "some-new-model", reasoning_effort: "low" };
    adjustRequest(req, {});
    assert.equal(req.reasoning_effort, "low");
});

test("appends extra body fields without clobbering existing ones", () => {
    const req = { model: "glm-5.3", custom_include_body: "temperature: 0.7" };
    adjustRequest(req, { extraBody: "thinking:\n  type: disabled" });
    assert.equal(
        req.custom_include_body,
        "temperature: 0.7\nthinking:\n  type: disabled",
    );
});

test("leaves the request untouched when extraBody is empty", () => {
    const req = { model: "glm-5.3" };
    adjustRequest(req, { extraBody: "" });
    assert.equal(req.custom_include_body, undefined);
});

test("applies both fixes in one pass", () => {
    // A request from a model that takes no effort still needs the token rename.
    const req = { model: "glm-5.3-flash", max_tokens: 100, reasoning_effort: "max" };
    adjustRequest(req, { extraBody: "top_p: 0.9" });
    assert.equal(req.max_completion_tokens, 100);
    assert.equal(req.max_tokens, undefined);
    assert.equal(req.reasoning_effort, undefined);
    assert.equal(req.custom_include_body, "top_p: 0.9");
});
