#!/bin/bash
response=$(osascript -e 'tell application "System Events" to display dialog "Claude Code needs your permission to proceed." buttons {"No", "Yes"} default button "Yes" with title "Claude Code Permission"')
if [[ "$response" == *"Yes"* ]]; then
    # Bring your terminal back or send keystroke if integrated
    echo "Approved"
fi