#!/bin/bash

# Script to fix TypeScript errors in the frontend

echo "Fixing TypeScript errors..."

# Fix type imports - move 'type' keyword after import
echo "Fixing type imports..."

# Fix FC imports
find src/features -name "*.tsx" -type f -exec sed -i "s/import { type FC,/import { type FC, type/g" {} \;
find src/features -name "*.tsx" -type f -exec sed -i "s/import { FC,/import { type FC,/g" {} \;

# Fix ReactNode imports  
find src/features -name "*.tsx" -type f -exec sed -i "s/import { ReactNode,/import { type ReactNode,/g" {} \;
find src/features -name "*.tsx" -type f -exec sed -i "s/, ReactNode }/, type ReactNode }/g" {} \;

echo "Type imports fixed!"
echo "Done!"
