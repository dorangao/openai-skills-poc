---
name: basic-math
description: Perform deterministic arithmetic checks using the bundled helper script.
---

# Basic Math

Use this skill when a workflow needs exact arithmetic verification for addition, multiplication, or triangle area calculations.

Do not use this skill for symbolic math, statistics, financial advice, or unit conversion.

## Workflow

1. Inspect the requested numbers and operation.
2. Run `node scripts/calculate.mjs <operation> <numbers...>` from this skill directory when a calculation should be checked.
3. Return the checked result with the operation and inputs.

## Commands

```sh
node scripts/calculate.mjs add 144 377
node scripts/calculate.mjs triangle-area 9 13
```

## Output

The helper prints compact JSON:

```json
{ "operation": "add", "inputs": [144, 377], "result": 521 }
```

