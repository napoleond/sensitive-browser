# sensitive-browser

A CLI tool for executing sensitive browser actions (login, payments, form filling) with human review. Designed to integrate with agentic browsing workflows.

## Installation

```bash
npm install -g sensitive-browser
# or
npx sensitive-browser <task> [options]
```

## Prerequisites

- Node.js 18+
- `ANTHROPIC_API_KEY` environment variable set
- (Optional) [agent-browser](https://github.com/vercel-labs/agent-browser) for enhanced browser automation

## Usage

```bash
npx sensitive-browser <task> \
  --sensitive-data ./creds.json \
  --url https://example.com/login \
  --state ./session.json \
  --output ./session.json
```

### Options

| Option | Description |
|--------|-------------|
| `<task>` | The task to perform (e.g., "log in with credentials") |
| `-s, --state <path>` | Path to Playwright storage state JSON file |
| `-d, --sensitive-data <path>` | Path to sensitive data JSON file (required) |
| `-u, --url <url>` | Target URL to navigate to |
| `-o, --output <path>` | Output path for updated state (defaults to --state) |
| `--headless` | Run browser in headless mode |
| `--approve` | Auto-approve without human review (for testing) |

## Sensitive Data Format

Create a JSON file with your sensitive data:

```json
{
  "credentials": {
    "username": "user@example.com",
    "password": "secret"
  },
  "payment": {
    "cardNumber": "4111111111111111",
    "expiry": "12/28",
    "cvv": "123",
    "billingZip": "94102"
  },
  "personal": {
    "fullName": "Jane Doe",
    "phone": "+1-555-0123",
    "address": "123 Main St"
  }
}
```

## Workflow Integration

### With agent-browser

```bash
# Start a session with agent-browser
agent-browser --session myapp open https://example.com
agent-browser --session myapp state save ./session.json

# Hand off to sensitive-browser for login
npx sensitive-browser "log in with credentials" \
  --state ./session.json \
  --sensitive-data ./creds.json \
  --approve

# Continue with agent-browser
agent-browser --session myapp state load ./session.json
agent-browser --session myapp snapshot
```

### Standalone

```bash
npx sensitive-browser "fill out the checkout form with payment info" \
  --url https://store.example.com/checkout \
  --sensitive-data ./payment.json \
  --output ./checkout-state.json
```

## How It Works

1. **Load State**: Loads existing browser session from Playwright storage state
2. **Interpret Task**: Uses Claude API to understand the task and generate an action plan
3. **Human Review**: Shows the plan for approval (unless `--approve` is set)
4. **Execute**: Runs actions via agent-browser (if available) or Playwright
5. **Save State**: Exports updated session state for handoff

## Human Review

Before executing sensitive actions, the tool displays a review prompt:

```
============================================================
ACTION PLAN REVIEW
============================================================

Summary: Log in to the account using provided credentials

⚠️  This plan involves SENSITIVE DATA:
   - credentials.username
   - credentials.password

Actions to execute:
----------------------------------------
  1. [FILL] Enter username
     Target: #username
     Using: <credentials.username> (sensitive)

  2. [FILL] Enter password
     Target: #password
     Using: <credentials.password> (sensitive)

  3. [CLICK] Click login button
     Target: button[type='submit']

============================================================

Do you approve this action plan? [y/N]
```

## Security Notes

- Sensitive data is never logged or displayed in the review
- The tool shows which sensitive fields will be used, but not their values
- Use `--approve` only in trusted automation scenarios
- Store sensitive data files securely (consider using environment variables or secret managers)

## Development

```bash
# Install dependencies
npm install

# Build
npm run build

# Run locally
node dist/index.js "task" --sensitive-data ./test-creds.json --url https://example.com
```

## License

MIT
