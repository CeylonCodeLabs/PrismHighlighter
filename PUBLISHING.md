# 🚀 Developer Guide: How to Publish Prism Highlighter

This guide provides step-by-step instructions for packaging and publishing the **Prism Highlighter** extension to the **VS Code Marketplace** (Microsoft) and the **Open VSX Registry** (Eclipse Foundation).

---

## 📋 Prerequisites

Before publishing, ensure you have the following tools installed and accounts created:

1. **Node.js & NPM**: Installed on your development machine.
2. **VSCE CLI**: The VS Code Extension Manager (installed globally).
   ```bash
   npm install -g @vscode/vsce
   ```
3. **OVSX CLI**: The Open VSX command-line tool (installed globally, optional for alternative marketplaces).
   ```bash
   npm install -g ovsx
   ```

---

## 📦 Local Packaging (VSIX)

Before pushing to public marketplaces, it is highly recommended to build a local extension bundle (`.vsix`) and test it locally.

1. Navigate to the project root and compile the production bundle:
   ```bash
   npm run build
   ```
2. Build the `.vsix` package:
   ```bash
   vsce package
   ```
3. This creates a file named `prism-highlighter-1.0.0.vsix` in your root directory.
4. **Test the package locally**:
   - Open VS Code.
   - Go to the **Extensions** panel (`Cmd+Shift+X` / `Ctrl+Shift+X`).
   - Click the `...` menu in the top right.
   - Select **Install from VSIX...** and select the generated file.

---

## 🏪 Publishing to VS Code Marketplace (Microsoft)

The Microsoft VS Code Marketplace uses **Azure DevOps** for developer authentication.

### Step 1: Create an Azure DevOps Organization
1. Visit [Azure DevOps](https://dev.azure.com/) and sign in with your Microsoft account.
2. If you don't already have one, create a new Organization (e.g., `ceyloncodelabs`).

### Step 2: Generate a Personal Access Token (PAT)
1. In your Azure DevOps organization home page, click the **User Settings** (gear icon with a user) in the top-right corner.
2. Select **Personal Access Tokens**.
3. Click **New Token**.
4. Configure the token details:
   - **Name**: `PrismHighlighterPublishToken`
   - **Organization**: Select **All accessible organizations** (Crucial).
   - **Expiration**: Select a desired duration (e.g., 90 days or custom).
   - **Scopes**: Choose **Custom Defined** (at the bottom), click **Show all scopes**, find **Marketplace**, and check **Acquire** & **Manage**.
5. Click **Create** and **COPY** the token. *(You will not be able to see it again!)*

### Step 3: Register a Publisher Profile
1. Visit the [VS Code Marketplace Publisher Portal](https://marketplace.visualstudio.com/manage).
2. Sign in with the same Microsoft account.
3. Click **Create Publisher**.
4. Enter **CeylonCodeLabs** as the publisher ID and Name (matching `"publisher": "CeylonCodeLabs"` in your `package.json` exactly).

### Step 4: Login and Publish via CLI
1. Open your terminal in the project directory and log in:
   ```bash
   vsce login CeylonCodeLabs
   ```
2. Paste the **Personal Access Token (PAT)** you copied earlier when prompted.
3. Once logged in, publish the extension:
   ```bash
   vsce publish
   ```

---

## 🌐 Publishing to Open VSX Registry (Alternative IDEs)

Open VSX powers extensions for alternative IDEs such as VSCodium, Eclipse Theia, and Gitpod.

1. Visit [Open VSX Registry](https://open-vsx.org/) and sign in (via GitHub or Google).
2. Go to your user profile settings -> **Access Tokens** and generate a new token.
3. Register your namespace `CeylonCodeLabs` if it isn't registered yet.
4. Log in and publish:
   ```bash
   npx ovsx publish -p <YOUR_OPEN_VSX_TOKEN>
   ```

---

## 🤖 Automating Publishing with GitHub Actions (CI/CD)

Since your code resides at `https://github.com/CeylonCodeLabs/PrismHighlighter.git`, you can automate publishing every time you push a git tag (e.g. `v1.0.0`) by adding a GitHub Actions workflow.

Create a `.github/workflows/publish.yml` file with this template:

```yaml
name: Publish Extension

on:
  push:
    tags:
      - 'v*'

jobs:
  publish:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Code
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 18
          cache: 'npm'

      - name: Install Dependencies
        run: npm ci

      - name: Run Build
        run: npm run build

      - name: Publish to VS Code Marketplace
        run: npx @vscode/vsce publish -p ${{ secrets.VSCE_PAT }}
        env:
          VSCE_PAT: ${{ secrets.VSCE_PAT }}

      - name: Publish to Open VSX
        run: npx ovsx publish -p ${{ secrets.OVSX_TOKEN }}
        env:
          OVSX_TOKEN: ${{ secrets.OVSX_TOKEN }}
```

### Setting up Secrets:
1. Go to your GitHub repository: `https://github.com/CeylonCodeLabs/PrismHighlighter`.
2. Click **Settings** -> **Secrets and variables** -> **Actions**.
3. Add two repository secrets:
   - `VSCE_PAT`: Your Azure DevOps Personal Access Token.
   - `OVSX_TOKEN`: Your Open VSX Registry access token.

Now, whenever you run:
```bash
git tag v1.0.0
git push origin v1.0.0
```
Your extension will compile, package, and publish to both marketplaces automatically!
