# AI agents

Need has an MCP server. It gives an agent one short tool for each job you set up, not hundreds of endpoints.

## Connect an agent

Set up `need.json` first, as in [Get started](start.md). Then add the server. In Claude Code:

```sh
claude mcp add --env NEED_CONFIG=/path/to/need.json --transport stdio need -- npx -y @uniqueoss/needkit mcp
```

Other clients that read an `mcpServers` file take this:

```json
{
  "mcpServers": {
    "need": {
      "command": "npx",
      "args": ["-y", "@uniqueoss/needkit", "mcp"],
      "env": { "NEED_CONFIG": "/path/to/need.json" }
    }
  }
}
```

`NEED_CONFIG` is the full path to your settings. Keys are read from the environment, or from `.env` beside that file. If a client on Windows cannot start `npx`, use `cmd` as the command and put `/c` and `npx` first in `args`.

## What the agent sees

A job such as `message.send` becomes the tool `message_send`. The agent gets the names of your contacts, but never your keys.

- A job listed under `use` in `need.json` becomes a tool.
- A job that only reads, such as `web.search`, also becomes a tool when one of its services is ready.
- A job that sends something becomes a tool without `use` only if exactly one service has its key set.

## Payments stay off

Tools that move money are hidden unless you start the server with `--allow-money`:

```sh
npx -y @uniqueoss/needkit mcp --allow-money
```

## When a result is unclear

If a message may already have been sent, the tool tells the agent not to call it again before someone checks. If nothing was done, it says that too.

An agent can still send a wrong message, so give it only the jobs it should have. Read the [security notes](../SECURITY.md).
