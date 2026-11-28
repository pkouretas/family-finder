#!/bin/sh
# Uses the JavaScript engine built into macOS, so nothing needs installing.
cd "$(dirname "$0")/.." || exit 1
exec /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc js/kinship.js js/tree.js js/i18n.js tests/kinship.test.js tests/tree.test.js tests/i18n.test.js
