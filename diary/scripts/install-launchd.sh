#!/usr/bin/env bash
set -euo pipefail

here="$(cd "$(dirname "$0")/.." && pwd)"
agents="$HOME/Library/LaunchAgents"
uid="$(id -u)"
path="$HOME/.local/bin:$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
mkdir -p "$agents" "$HOME/.work-diary/logs"

write_plist() {
  local kind="$1" intervals="$2" label="com.work-diary.$1"
  cat > "$agents/$label.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key>
  <array><string>$here/scripts/run.sh</string><string>$kind</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$path</string></dict>
  <key>StartCalendarInterval</key>
  <array>$intervals</array>
  <key>StandardErrorPath</key><string>$HOME/.work-diary/logs/launchd-$kind.err</string>
</dict>
</plist>
PLIST
  launchctl bootout "gui/$uid/$label" 2>/dev/null || true
  launchctl bootstrap "gui/$uid" "$agents/$label.plist"
  echo "installed $label"
}

daily=""
for wd in 1 2 3 4 5; do
  daily+="<dict><key>Weekday</key><integer>$wd</integer><key>Hour</key><integer>18</integer><key>Minute</key><integer>0</integer></dict>"
done
weekly="<dict><key>Weekday</key><integer>5</integer><key>Hour</key><integer>18</integer><key>Minute</key><integer>30</integer></dict>"

write_plist daily "$daily"
write_plist weekly "$weekly"
