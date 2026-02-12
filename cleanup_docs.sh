#!/bin/bash

echo "=== Documentation Cleanup Analysis ==="
echo ""

# Count files
echo "Total docs/*.md files: $(find docs -maxdepth 1 -name "*.md" | wc -l)"
echo "Total docs/tasks/*.md files: $(find docs/tasks -name "*.md" | wc -l)"
echo "Total docs/reports/*.md files: $(find docs/reports -name "*.md" | wc -l)"
echo ""

# Check for empty files
echo "=== Empty Files (0 bytes) ==="
find docs -name "*.md" -size 0
echo ""

# Check for old dated files (before Feb 10)
echo "=== Files older than Feb 10, 2026 ==="
find docs -maxdepth 1 -name "*.md" ! -newermt "2026-02-10" -exec ls -lh {} \; | head -20
