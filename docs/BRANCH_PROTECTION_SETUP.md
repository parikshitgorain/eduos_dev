# Branch Protection Setup Guide

## Overview
This guide explains how to configure branch protection to ensure only clean, tested code can be merged to your main branches.

## Branch Strategy

```
main (production)
  ↑
develop (staging)
  ↑
feature/*, EduOS_v3 (development)
```

## Step-by-Step Setup

### 1. Configure Branch Protection Rules on GitHub

#### For `main` branch (Production):

1. Go to: **Repository → Settings → Branches**
2. Click **Add branch protection rule**
3. Configure:

```
Branch name pattern: main

☑ Require a pull request before merging
  ☑ Require approvals: 2
  ☑ Dismiss stale pull request approvals when new commits are pushed
  ☑ Require review from Code Owners

☑ Require status checks to pass before merging
  ☑ Require branches to be up to date before merging
  Status checks that are required:
    ☑ Lint Code
    ☑ Security Scan
    ☑ Unit Tests
    ☑ Build Check
    ☑ All Checks Passed

☑ Require conversation resolution before merging

☑ Require signed commits

☑ Require linear history

☑ Do not allow bypassing the above settings

☑ Restrict who can push to matching branches
  Add: Your admin team
```

#### For `develop` branch (Staging):

```
Branch name pattern: develop

☑ Require a pull request before merging
  ☑ Require approvals: 1

☑ Require status checks to pass before merging
  ☑ Require branches to be up to date before merging
  Status checks that are required:
    ☑ Lint Code
    ☑ Security Scan
    ☑ Unit Tests
    ☑ Build Check
    ☑ All Checks Passed

☑ Require conversation resolution before merging

☑ Do not allow bypassing the above settings
```

### 2. Workflow for Developers

#### Creating a Feature Branch

```bash
# Start from develop
git checkout develop
git pull origin develop

# Create feature branch
git checkout -b feature/my-new-feature

# Make changes and commit
git add .
git commit -m "feat: add new feature"

# Push to remote
git push origin feature/my-new-feature
```

#### Creating a Pull Request

1. Go to GitHub repository
2. Click **Pull requests** → **New pull request**
3. Set:
   - Base: `develop`
   - Compare: `feature/my-new-feature`
4. Fill in PR template
5. Click **Create pull request**

#### CI/CD Checks Run Automatically

The pipeline will run these checks:
- ✅ Lint Code (ESLint)
- ✅ Security Scan (npm audit)
- ✅ Unit Tests (Jest with coverage)
- ✅ Build Check (Dockerfile validation)

#### If Checks Fail

```bash
# Pull latest changes
git pull origin feature/my-new-feature

# Fix issues locally
npm run lint -- --fix
npm test

# Commit fixes
git add .
git commit -m "fix: resolve linting errors"
git push origin feature/my-new-feature
```

The CI/CD pipeline will run again automatically.

#### If Checks Pass

1. Request review from team members
2. Address review comments
3. Once approved and all checks pass, click **Merge pull request**
4. Delete the feature branch

### 3. Merging to Production

```bash
# Create PR from develop to main
Base: main
Compare: develop

# Requires:
- 2 approvals
- All CI/CD checks passing
- All conversations resolved
- Signed commits
```

## Workflow Diagram

```
┌─────────────────┐
│ Developer       │
│ Creates Feature │
│ Branch          │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Push to GitHub  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ CI/CD Pipeline  │
│ Runs            │
│ - Lint          │
│ - Security      │
│ - Tests         │
│ - Build         │
└────────┬────────┘
         │
    ┌────┴────┐
    │         │
    ▼         ▼
  PASS      FAIL
    │         │
    │         └──► Fix Issues ──┐
    │                           │
    │         ┌─────────────────┘
    │         │
    ▼         ▼
┌─────────────────┐
│ Create PR to    │
│ develop         │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Code Review     │
│ + Approval      │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Merge to        │
│ develop         │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Create PR to    │
│ main            │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ 2 Approvals +   │
│ All Checks Pass │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Merge to main   │
│ (Production)    │
└─────────────────┘
```

## Required Status Checks

These checks MUST pass before merging:

| Check | Description | Blocking |
|-------|-------------|----------|
| Lint Code | ESLint validation | ✅ Yes |
| Security Scan | npm audit (high severity) | ✅ Yes |
| Unit Tests | Jest tests with 70% coverage | ✅ Yes |
| Build Check | Dockerfile validation | ✅ Yes |
| All Checks Passed | Summary check | ✅ Yes |

## Coverage Requirements

- **Minimum:** 70% code coverage
- **Target:** 80% code coverage
- **Ideal:** 90% code coverage

## Bypassing Protection (Emergency Only)

Only repository admins can bypass protection rules. This should only be used for:
- Critical production hotfixes
- Security patches
- Emergency rollbacks

**Process:**
1. Create hotfix branch from main
2. Fix issue
3. Get emergency approval from 2 admins
4. Admin merges with bypass
5. Create follow-up PR to add tests

## Troubleshooting

### "Required status check is missing"

The CI/CD pipeline hasn't run yet. Push a commit to trigger it:
```bash
git commit --allow-empty -m "chore: trigger CI"
git push
```

### "Branch is out of date"

Update your branch with the latest from base:
```bash
git checkout feature/my-branch
git pull origin develop
git push origin feature/my-branch
```

### "Merge conflicts"

Resolve conflicts locally:
```bash
git checkout feature/my-branch
git pull origin develop
# Resolve conflicts in your editor
git add .
git commit -m "chore: resolve merge conflicts"
git push origin feature/my-branch
```

## Best Practices

1. **Small PRs:** Keep PRs focused and under 400 lines
2. **Descriptive commits:** Use conventional commits (feat:, fix:, chore:)
3. **Test locally:** Run `npm run lint` and `npm test` before pushing
4. **Update regularly:** Pull from develop frequently to avoid conflicts
5. **Review thoroughly:** Review your own PR before requesting reviews
6. **Respond quickly:** Address review comments promptly

## Git Hooks (Optional)

Add pre-commit hooks to catch issues early:

```bash
# Install husky
npm install --save-dev husky

# Initialize husky
npx husky install

# Add pre-commit hook
npx husky add .husky/pre-commit "npm run lint"
npx husky add .husky/pre-commit "npm test"
```

## Summary

With branch protection enabled:
- ✅ Only clean code reaches main/develop
- ✅ All code is reviewed before merging
- ✅ Tests must pass before merging
- ✅ Security vulnerabilities are caught early
- ✅ Code quality is maintained automatically

---

**Last Updated:** February 11, 2026  
**Maintained By:** DevOps Team
