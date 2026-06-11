---
name: csv-insights
description: Summarize small CSV snippets and produce concise operational observations.
---

# CSV Insights

Use this skill when a workflow needs a short summary of a small CSV report pasted into the prompt or available in the working directory.

Do not use this skill for large-scale analytics, private customer data exports, or files that require external network access.

## Workflow

1. Identify the CSV columns and row count.
2. Summarize notable totals, outliers, or missing values.
3. Return a short markdown report with assumptions clearly stated.

## Expected Output

Return markdown with:

- Source
- Rows inspected
- Key observations
- Follow-up checks

