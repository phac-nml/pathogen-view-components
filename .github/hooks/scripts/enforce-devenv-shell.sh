#!/usr/bin/env bash
# preToolUse hook: deny `bash` tool calls that invoke a devenv-managed
# toolchain binary (git, gh, bundle, rails, rake, rspec, pnpm, node, herb,
# i18n-tasks, bin/*) without being wrapped in `devenv shell --`, per
# AGENTS.md's Environment & devenv.sh rules.
#
# Fails open (allows the tool call) on any parsing problem or missing
# interpreter, so this never blocks unrelated tool use just because the
# hook itself couldn't run.
set -u

input="$(cat)"

if ! command -v python3 >/dev/null 2>&1; then
  printf '{}'
  exit 0
fi

python3 - "$input" <<'PYEOF'
import json
import re
import sys

try:
    event = json.loads(sys.argv[1])
except Exception:
    print("{}")
    sys.exit(0)

tool_name = event.get("toolName") or event.get("tool_name") or ""
if tool_name != "bash":
    print("{}")
    sys.exit(0)

tool_args = event.get("toolArgs")
if tool_args is None:
    tool_args = event.get("tool_input")

command = None
if isinstance(tool_args, dict):
    command = tool_args.get("command")
elif isinstance(tool_args, str):
    try:
        parsed = json.loads(tool_args)
        command = parsed.get("command") if isinstance(parsed, dict) else tool_args
    except Exception:
        command = tool_args

if not command:
    print("{}")
    sys.exit(0)

if "devenv shell" in command:
    print("{}")
    sys.exit(0)

NEEDS_DEVENV = re.compile(
    r"^(git|gh|bundle|rails|rake|rspec|ruby|pnpm|node|herb|i18n-tasks|"
    r"bin/[^/\s]+|"
    r"devenv\s+tasks\s+run)\b"
)

for segment in re.split(r"&&|\|\||;|\|", command):
    segment = segment.strip()
    segment = re.sub(r"^([A-Za-z_][A-Za-z0-9_]*=\S+\s+)+", "", segment)
    segment = re.sub(r"^\./", "", segment)
    match = NEEDS_DEVENV.match(segment)
    if match:
        binary = segment.split()[0] if segment.split() else match.group(1)
        reason = (
            "This command invokes a devenv-managed toolchain binary ('" + binary + "') "
            "directly instead of through devenv. Per AGENTS.md's environment rules, "
            "prefix it with `AI_AGENT=1 devenv shell --` (e.g. "
            "`AI_AGENT=1 devenv shell -- " + segment + "`)."
        )
        print(json.dumps({
            "permissionDecision": "deny",
            "permissionDecisionReason": reason,
        }))
        sys.exit(0)

print("{}")
PYEOF
