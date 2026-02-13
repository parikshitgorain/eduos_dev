# MCP Servers Configuration Guide

## ✅ Enabled Servers (Ready to Use)

### 1. **fetch** - Web Content Fetching
- Fetch and extract content from URLs
- Download documentation, API specs, etc.
- No configuration needed

### 2. **aws-diagram** - Architecture Diagrams
- Generate AWS architecture diagrams
- Create flow diagrams, sequence diagrams
- Supports multiple cloud providers
- No configuration needed

### 3. **filesystem** - File Operations
- Read files, list directories
- Safe file system access
- Auto-approved: read_file, list_directory

### 4. **postgres** - Database Access
- Query your PostgreSQL database
- List tables, describe schemas
- Connection: `postgresql://postgres:postgres@localhost:5432/eduos_db`
- Auto-approved: query, list_tables, describe_table

### 5. **docker** - Container Management
- List containers and images
- Inspect container logs
- Manage Docker resources
- Auto-approved: list_containers, list_images

### 6. **playwright** - E2E Testing
- Browser automation for testing
- Screenshot generation
- Web scraping capabilities
- Perfect for testing your React frontend

### 7. **puppeteer** - Browser Automation
- Headless Chrome automation
- PDF generation
- Advanced web scraping
- Complementary to Playwright

### 8. **git** - Version Control
- Git status, diff, log operations
- Commit history analysis
- Branch management
- Auto-approved: git_status, git_diff, git_log

### 9. **sequential-thinking** - Complex Problem Solving
- Break down complex tasks
- Step-by-step reasoning
- Enhanced AI decision making

## 🔒 Disabled Servers (Require Configuration)

### 10. **github** - GitHub Integration
**Status**: Disabled (needs token)

To enable:
1. Create a GitHub Personal Access Token at https://github.com/settings/tokens
2. Add token to config:
   ```json
   "GITHUB_PERSONAL_ACCESS_TOKEN": "ghp_your_token_here"
   ```
3. Change `"disabled": true` to `"disabled": false`

**Capabilities**:
- Manage issues and PRs
- Review code
- Create branches
- Commit and push changes

### 11. **brave-search** - Web Search
**Status**: Disabled (needs API key)

To enable:
1. Get API key from https://brave.com/search/api/
2. Add key to config:
   ```json
   "BRAVE_API_KEY": "your_api_key_here"
   ```
3. Change `"disabled": true` to `"disabled": false`

**Capabilities**:
- Web search for documentation
- Research latest technologies
- Find code examples

## 🚀 Usage Examples

### Query Database
```
"Show me all tables in the database"
"Query the students table for records created this month"
"Describe the schema of the users table"
```

### Generate Diagrams
```
"Create an AWS architecture diagram for our EduOS system"
"Generate a flow diagram showing the authentication process"
```

### Docker Operations
```
"List all running containers"
"Show me the logs for the postgres container"
"What Docker images do we have?"
```

### Testing with Playwright
```
"Create a test that navigates to the login page and submits credentials"
"Take a screenshot of the dashboard page"
"Test the student registration form"
```

### Git Operations
```
"Show me the git status"
"What files have changed since last commit?"
"Show me the commit history for the last week"
```

### File Operations
```
"Read the package.json file"
"List all TypeScript files in the client/src directory"
"Show me the contents of the README"
```

## 📝 Adding More Servers

To add additional MCP servers, edit `~/.kiro/settings/mcp.json`:

```json
{
  "mcpServers": {
    "server-name": {
      "command": "uvx",
      "args": ["package-name"],
      "env": {
        "ENV_VAR": "value"
      },
      "disabled": false,
      "autoApprove": ["safe_operation"]
    }
  }
}
```

## 🔄 Reconnecting Servers

Servers reconnect automatically when you:
- Save changes to mcp.json
- Restart Kiro

Manual reconnection:
1. Open MCP Server view in Kiro feature panel
2. Find the server
3. Click reconnect button

## 🛡️ Security Notes

- **autoApprove**: Only approve safe, read-only operations
- **Credentials**: Never commit tokens/passwords to git
- **Database**: Use read-only credentials for production databases
- **File Access**: Filesystem server is restricted to workspace directory

## 📚 Popular Additional Servers

Consider adding these based on your needs:

- **Kubernetes**: `uvx kubernetes-mcp-server`
- **MongoDB**: `uvx mcp-database-server`
- **Slack**: `uvx @modelcontextprotocol/server-slack`
- **Notion**: `uvx mcp-server-notion`
- **AWS Services**: `uvx awslabs.aws-documentation-mcp-server`

## 🐛 Troubleshooting

### Server won't connect
1. Check if `uv` and `uvx` are installed: `which uvx`
2. Verify package name is correct
3. Check environment variables are set
4. Look for errors in Kiro's MCP Server view

### Permission errors
1. Ensure credentials are correct
2. Check network connectivity
3. Verify firewall settings

### Performance issues
1. Disable unused servers
2. Reduce autoApprove list
3. Check server logs for errors

## 📞 Support

- MCP Documentation: https://modelcontextprotocol.io
- Server Registry: https://mcpservers.org
- Kiro Documentation: Check command palette for "MCP" commands
