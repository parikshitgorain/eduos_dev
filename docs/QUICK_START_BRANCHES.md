# Quick Start - Production & Developer Branches

## ✅ Branches Created

You now have two main branches:

1. **`production`** - Stable, production-ready code
2. **`developer`** - Integration and testing environment

## 🚀 Next Steps

### 1. Configure Branch Protection on GitHub

Go to: **https://github.com/parikshitgorain/eduos_dev/settings/branches**

#### For `production` branch:

Click **Add branch protection rule** and configure:

```
Branch name pattern: production

☑ Require a pull request before merging
  ☑ Require approvals: 2

☑ Require status checks to pass before merging
  ☑ Require branches to be up to date before merging
  Status checks:
    ☑ Lint Code
    ☑ Security Scan
    ☑ Unit Tests
    ☑ Build Check

☑ Require conversation resolution before merging
☑ Do not allow bypassing the above settings
```

#### For `developer` branch:

Click **Add branch protection rule** and configure:

```
Branch name pattern: developer

☑ Require a pull request before merging
  ☑ Require approvals: 1

☑ Require status checks to pass before merging
  ☑ Require branches to be up to date before merging
  Status checks:
    ☑ Lint Code
    ☑ Security Scan
    ☑ Unit Tests
    ☑ Build Check

☑ Require conversation resolution before merging
```

### 2. Set Default Branch

Go to: **https://github.com/parikshitgorain/eduos_dev/settings**

Under **Default branch**, change from `main` to `developer`

### 3. Update Local Repository

```bash
# Fetch all branches
git fetch --all

# Switch to developer branch
git checkout developer
git pull origin developer

# Verify branches exist
git branch -a
```

## 📋 Daily Workflow

### Creating a New Feature

```bash
# 1. Start from developer
git checkout developer
git pull origin developer

# 2. Create feature branch
git checkout -b feature/my-new-feature

# 3. Make changes
# ... edit files ...

# 4. Commit and push
git add .
git commit -m "feat: add new feature"
git push origin feature/my-new-feature

# 5. Create PR on GitHub: feature/my-new-feature → developer
```

### Releasing to Production

```bash
# 1. Ensure developer is stable
git checkout developer
git pull origin developer

# 2. Create PR on GitHub: developer → production
# 3. Get 2 approvals
# 4. Merge to production
```

## 🔄 Branch Flow

```
feature/my-feature
    ↓ (PR + 1 approval)
developer
    ↓ (PR + 2 approvals)
production
```

## 📚 Full Documentation

- **Branch Strategy:** `docs/BRANCH_STRATEGY.md`
- **Branch Protection:** `docs/BRANCH_PROTECTION_SETUP.md`
- **CI/CD Fixes:** `docs/CI_CD_ESLINT_FIXES.md`

## ⚠️ Important Notes

1. **Never commit directly to `production`** - Always use PRs
2. **Never commit directly to `developer`** - Always use PRs from feature branches
3. **Delete feature branches** after merging
4. **Run tests locally** before pushing: `npm run lint && npm test`

## 🆘 Need Help?

Check the full documentation in `docs/BRANCH_STRATEGY.md` for:
- Detailed workflows
- Hotfix procedures
- Troubleshooting
- Best practices

---

**Created:** February 11, 2026
