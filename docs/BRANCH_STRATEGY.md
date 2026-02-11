# Branch Strategy - Production & Developer Workflow

## Branch Structure

```
production (stable, production-ready code)
    ↑
    │ PR with 2 approvals + all checks
    │
developer (integration, testing)
    ↑
    │ PR with 1 approval + all checks
    │
feature/* (new features)
hotfix/* (urgent production fixes)
```

## Branch Descriptions

### 1. `production` Branch
- **Purpose:** Production-ready code deployed to live environment
- **Protection:** Highest level
- **Deployment:** Automatic to production servers
- **Merge From:** `developer` branch only
- **Requirements:**
  - 2 code reviews/approvals
  - All CI/CD checks pass
  - All conversations resolved
  - Up-to-date with base branch

### 2. `developer` Branch
- **Purpose:** Integration and testing environment
- **Protection:** Medium level
- **Deployment:** Automatic to staging/dev servers
- **Merge From:** `feature/*` and `hotfix/*` branches
- **Requirements:**
  - 1 code review/approval
  - All CI/CD checks pass
  - All conversations resolved

### 3. `feature/*` Branches
- **Purpose:** New feature development
- **Naming:** `feature/feature-name` (e.g., `feature/user-authentication`)
- **Created From:** `developer` branch
- **Merged To:** `developer` branch
- **Lifespan:** Deleted after merge

### 4. `hotfix/*` Branches
- **Purpose:** Urgent production bug fixes
- **Naming:** `hotfix/issue-description` (e.g., `hotfix/payment-error`)
- **Created From:** `production` branch
- **Merged To:** Both `production` AND `developer` branches
- **Lifespan:** Deleted after merge

## Workflow Examples

### Feature Development Workflow

```bash
# 1. Start from developer branch
git checkout developer
git pull origin developer

# 2. Create feature branch
git checkout -b feature/add-payment-gateway

# 3. Make changes and commit
git add .
git commit -m "feat: add payment gateway integration"

# 4. Push to remote
git push origin feature/add-payment-gateway

# 5. Create PR on GitHub: feature/add-payment-gateway → developer
# 6. Wait for CI/CD checks to pass
# 7. Get 1 approval
# 8. Merge to developer
# 9. Delete feature branch
```

### Release to Production Workflow

```bash
# 1. Ensure developer branch is stable
git checkout developer
git pull origin developer

# 2. Run final tests locally
npm run lint
npm test

# 3. Create PR on GitHub: developer → production
# 4. Wait for CI/CD checks to pass
# 5. Get 2 approvals from senior developers
# 6. Merge to production
# 7. Production deployment happens automatically
```

### Hotfix Workflow

```bash
# 1. Start from production branch
git checkout production
git pull origin production

# 2. Create hotfix branch
git checkout -b hotfix/fix-payment-crash

# 3. Fix the issue
git add .
git commit -m "fix: resolve payment processing crash"

# 4. Push to remote
git push origin hotfix/fix-payment-crash

# 5. Create PR: hotfix/fix-payment-crash → production
# 6. Get emergency approval (can be 1 approval for critical issues)
# 7. Merge to production

# 8. Also merge hotfix to developer
git checkout developer
git pull origin developer
git merge hotfix/fix-payment-crash
git push origin developer

# 9. Delete hotfix branch
```

## CI/CD Pipeline Configuration

### Triggers

```yaml
on:
  push:
    branches: [ production, developer, 'feature/**', 'hotfix/**' ]
  pull_request:
    branches: [ production, developer ]
```

### Required Checks

All branches must pass:
- ✅ Lint Code (ESLint)
- ✅ Security Scan (npm audit)
- ✅ Unit Tests (70% coverage minimum)
- ✅ Build Check

## Branch Protection Rules

### For `production` Branch

**GitHub Settings → Branches → Add Rule:**

```
Branch name pattern: production

☑ Require a pull request before merging
  ☑ Require approvals: 2
  ☑ Dismiss stale pull request approvals when new commits are pushed
  ☑ Require review from Code Owners (if configured)

☑ Require status checks to pass before merging
  ☑ Require branches to be up to date before merging
  Required status checks:
    ☑ Lint Code
    ☑ Security Scan
    ☑ Unit Tests
    ☑ Build Check

☑ Require conversation resolution before merging

☑ Require linear history

☑ Include administrators (recommended)

☑ Restrict who can push to matching branches
  Add: Senior developers/DevOps team only
```

### For `developer` Branch

```
Branch name pattern: developer

☑ Require a pull request before merging
  ☑ Require approvals: 1

☑ Require status checks to pass before merging
  ☑ Require branches to be up to date before merging
  Required status checks:
    ☑ Lint Code
    ☑ Security Scan
    ☑ Unit Tests
    ☑ Build Check

☑ Require conversation resolution before merging

☑ Allow force pushes: Everyone (for rebasing)
```

## Commit Message Convention

Use conventional commits format:

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting)
- `refactor`: Code refactoring
- `test`: Adding or updating tests
- `chore`: Maintenance tasks
- `perf`: Performance improvements
- `ci`: CI/CD changes

### Examples:

```bash
feat(auth): add OAuth2 authentication
fix(payment): resolve transaction timeout issue
docs(api): update API documentation
chore(deps): update dependencies
```

## Deployment Strategy

### Developer Branch → Staging Environment
- **Trigger:** Automatic on merge to `developer`
- **Environment:** https://staging.eduos.dev
- **Purpose:** Testing and QA

### Production Branch → Production Environment
- **Trigger:** Automatic on merge to `production`
- **Environment:** https://eduos.dev
- **Purpose:** Live production

## Version Tagging

Tag production releases:

```bash
# After merging to production
git checkout production
git pull origin production

# Create version tag
git tag -a v1.2.3 -m "Release version 1.2.3"
git push origin v1.2.3
```

### Semantic Versioning

- **MAJOR** (v1.0.0): Breaking changes
- **MINOR** (v1.1.0): New features (backward compatible)
- **PATCH** (v1.1.1): Bug fixes

## Quick Reference Commands

### Setup Local Environment

```bash
# Clone repository
git clone https://github.com/parikshitgorain/eduos_dev.git
cd eduos_dev

# Fetch all branches
git fetch --all

# List all branches
git branch -a
```

### Switch Between Branches

```bash
# Switch to developer
git checkout developer
git pull origin developer

# Switch to production
git checkout production
git pull origin production
```

### Create New Feature

```bash
git checkout developer
git pull origin developer
git checkout -b feature/my-feature
# ... make changes ...
git push origin feature/my-feature
```

### Update Feature Branch

```bash
git checkout feature/my-feature
git pull origin developer
git push origin feature/my-feature
```

### Delete Old Branches

```bash
# Delete local branch
git branch -d feature/old-feature

# Delete remote branch
git push origin --delete feature/old-feature
```

## Troubleshooting

### Merge Conflicts

```bash
# Update your branch with latest developer
git checkout feature/my-feature
git pull origin developer

# Resolve conflicts in your editor
# Then:
git add .
git commit -m "chore: resolve merge conflicts"
git push origin feature/my-feature
```

### Failed CI/CD Checks

```bash
# Run checks locally
npm run lint
npm run lint -- --fix  # Auto-fix issues
npm test

# Commit fixes
git add .
git commit -m "fix: resolve linting errors"
git push origin feature/my-feature
```

### Accidentally Committed to Wrong Branch

```bash
# If not pushed yet
git reset --soft HEAD~1  # Undo last commit, keep changes
git stash                # Save changes
git checkout correct-branch
git stash pop            # Apply changes

# If already pushed
# Create new branch from correct base and cherry-pick
```

## Best Practices

1. **Always pull before creating new branches**
   ```bash
   git checkout developer
   git pull origin developer
   git checkout -b feature/new-feature
   ```

2. **Keep feature branches small and focused**
   - One feature per branch
   - Aim for < 400 lines changed

3. **Commit frequently with clear messages**
   ```bash
   git commit -m "feat(auth): add login validation"
   ```

4. **Test locally before pushing**
   ```bash
   npm run lint
   npm test
   ```

5. **Keep branches up-to-date**
   ```bash
   git pull origin developer  # Daily
   ```

6. **Delete merged branches**
   - Keeps repository clean
   - Reduces confusion

7. **Use draft PRs for work in progress**
   - Mark PR as draft on GitHub
   - Convert to ready when complete

## Summary

| Branch | Purpose | Merge From | Approvals | Deployment |
|--------|---------|------------|-----------|------------|
| `production` | Live production | `developer` | 2 | Production |
| `developer` | Integration/Testing | `feature/*`, `hotfix/*` | 1 | Staging |
| `feature/*` | New features | - | 0 | None |
| `hotfix/*` | Urgent fixes | - | 1 | Both |

---

**Created:** February 11, 2026  
**Last Updated:** February 11, 2026  
**Maintained By:** DevOps Team
