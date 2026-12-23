# CloudWise MaaS — SillyTavern provider extension

Adds **CloudWise MaaS** to SillyTavern's Chat Completion source list under **Custom Providers**.
Pick it by name, paste a key, connect.

CloudWise MaaS is an OpenAI-compatible relay serving GLM, DeepSeek, Kimi and Qwen through one
endpoint, so it runs on SillyTavern's generic **Custom (OpenAI-compatible)** connection. What this
extension adds over typing that in by hand:

- the endpoint, the model suggestions and the default model are filled in
- the two request adjustments this host needs are applied automatically (below)
- the settings the host does not support are hidden instead of silently ignored

## Requirements

SillyTavern **1.20.0** or newer. The Custom provider API this extension registers against is not in
1.19.x. `custom-providers.js` ships in the 1.20.x releases.

## Install

1. In SillyTavern, open **Extensions > Install extension**.
2. Paste this repository's URL and confirm:
   `https://github.com/nico-wangchao/SillyTavern-CloudWiseMaaS`

## Connect

1. Open **API Connections** and set **API** to **Chat Completion**.
2. Under **Chat Completion Source**, pick **CloudWise MaaS** in the **Custom Providers** group.
3. Enter your API key, or pick one you saved before.
4. Click **Connect**, then choose a model.

## Getting a key

Keys come from the CloudWise MaaS console. Endpoint:

| Region | Base URL |
| --- | --- |
| US | `https://api-us.cloudwise.ai/api/v1` |
| Hong Kong | `https://api.cloudwise.ai/api/v1` |

This extension defaults to the US region. Switch the URL in the provider card for Hong Kong.

## Two request adjustments

Both were established by probing the live endpoint, not by reading the lab model cards, because the
host does not always expose the same surface as the labs it relays.

**1. `max_tokens` → `max_completion_tokens`.** The host ignores `max_tokens`. A request carrying
`max_tokens: 8` and no `max_completion_tokens` came back with 78 completion tokens. SillyTavern sends
`max_tokens`, so the extension renames it per request rather than dropping the user's value.

**2. `reasoning_effort` is dropped where it cannot work.** Reasoning controls differ per model on
this host:

| Model | Toggle | `reasoning_effort` |
| --- | --- | --- |
| `glm-5.3`, `glm-5.3-flash` | none — `thinking.type=disabled` is rejected | not sent |
| `qwen3.7-max` | `enable_thinking` + `thinking_budget` | not sent |
| `glm-5.2`, `deepseek-v4-*`, `kimi-k3` | `thinking.type` | sent |

An unknown model id keeps the parameter: dropping it silently would be the worse failure for a model
the host adds after this extension ships.

## Context window vs output cap

The host publishes both limits and they differ, so a model that reads 1M tokens may return far fewer:

| Model | Context | Max output |
| --- | --- | --- |
| `qwen3.7-max` | 1,000,000 | 131,072 |
| `deepseek-v4-pro` | 1,048,576 | 393,216 |
| `kimi-k3` | 1,048,576 | 943,718 |
| `glm-5.3` | 1,048,576 | 943,718 |

SillyTavern reads the model list from `GET /v1/models` after connecting, so a newly published model
appears without an extension update.

## Extra body fields

If the host adds a parameter this extension does not know about, the **Extra body fields (YAML)** box
in the provider card sends it with every request:

```yaml
thinking:
  type: disabled
```

## Tests

The request adjustments are covered by unit tests that need no SillyTavern runtime:

```sh
node --test logic.test.mjs
```

`logic.mjs` holds the two functions extracted verbatim from `index.js`.

## Notes

- The extension never connects on its own and never stores or reads a key. The key goes into
  SillyTavern's own key picker.
- Removing the extension does not break a saved connection: endpoint, model and key choice stay.
  Only the per-request adjustments stop applying.
- No `top_k`: the host's catalog lists it for none of its chat models.
