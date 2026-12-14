# geo-ai-optimizer

Claude skill: audit and fix a website's AI-search (GEO) readiness.
It checks 10 areas, scores the site 0-100, and implements only what is missing, after approval.

## Install

- **Claude (web / desktop / mobile):** download `geo-ai-optimizer.skill` and upload it in the skills area of your Claude settings.
- **Claude Code:** copy the `geo-ai-optimizer/` folder into `~/.claude/skills/`.

## Contents

| Path | What it is |
|---|---|
| `geo-ai-optimizer/SKILL.md` | Workflow: run modes (audit / fix / recheck), principles, steps |
| `geo-ai-optimizer/scripts/audit.js` | Read-only audit script, run in the site's browser tab |
| `geo-ai-optimizer/references/` | Criteria and scoring, safety rules, measurement, WordPress steps, schema templates, other platforms, templates |
| `geo-ai-optimizer.skill` | The same folder, packaged for upload |

## Updating

After editing files in `geo-ai-optimizer/`, rebuild the package:

```bash
rm -f geo-ai-optimizer.skill && zip -r geo-ai-optimizer.skill geo-ai-optimizer
```

## License

MIT. See `LICENSE`.
