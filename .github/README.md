# GitHub Workflows & Configuration

This directory contains GitHub Actions workflows and configuration files for the Klipshot project.

## Workflows

### 1. Release Workflow (`workflows/release.yml`)
Automatically builds and releases Klipshot for all platforms when you push a version tag.

**Trigger:** Push a tag matching `v*.*.*` (e.g., `v1.0.0`)

**What it does:**
- Builds Windows installers (x64, arm64, universal)
- Builds macOS DMG installer
- Builds Linux packages (AppImage, deb, rpm)
- Creates a GitHub Release with all installers attached
- Generates release notes automatically

**How to use:**
```bash
# Create and push a version tag
git tag v1.0.0
git push origin v1.0.0
```

Or manually trigger from GitHub Actions tab.

### 2. CI Workflow (`workflows/ci.yml`)
Runs continuous integration tests on every push and pull request.

**Trigger:** Push or PR to `main`, `master`, or `develop` branches

**What it does:**
- Tests build on Windows, macOS, and Linux
- Runs tests (if available)
- Ensures code builds successfully

## Configuration Files

### `dependabot.yml`
Automatically checks for dependency updates weekly and creates pull requests.

### `FUNDING.yml`
Configure sponsorship/funding options (currently commented out - uncomment and add your details).

## Issue Templates

### Bug Report (`ISSUE_TEMPLATE/bug_report.md`)
Template for users to report bugs with all necessary information.

### Feature Request (`ISSUE_TEMPLATE/feature_request.md`)
Template for users to suggest new features.

## Pull Request Template

`pull_request_template.md` - Standard template for all pull requests with checklist.

## Setup Requirements

For the workflows to work properly, ensure:

1. **Repository Secrets:** No additional secrets needed - uses `GITHUB_TOKEN` automatically
2. **Permissions:** Enable "Read and write permissions" in Settings → Actions → General → Workflow permissions
3. **Releases:** Enable releases in your repository settings

## Building Locally

To test builds locally before pushing:

```bash
# Windows
npm run build:win

# macOS (requires macOS)
npm run build:mac

# Linux (requires Linux)
npm run build:linux

# All platforms (on respective OS)
npm run build:all
```

## Notes

- Windows builds run on Windows runners
- macOS builds require macOS runners (for DMG creation and code signing)
- Linux builds run on Ubuntu runners
- All builds use Node.js 18
- Artifacts are kept for 5 days after build
