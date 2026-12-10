# Studio Firecrawl MCP setup

The bundled [adapter](../scripts/adapter.py) exposes seven MCP tools over stdio and forwards their requests to the existing Studio Firecrawl service. Studio chooses SearXNG or Firecrawl Cloud fallback; the adapter does not run either search engine. Installing this skill includes the source files, but does not install Python packages, register an MCP server, or change the Studio service.

## Prepare the adapter

Use the newest Python 3 **already installed** on the machine. No particular Python release is pinned, and these steps do not download Python. Check the executable's `--version`; if `python3` or Windows `py -3` selects an older interpreter, use the absolute path to the newest installed executable instead. The tested MCP library currently requires Python 3.10 or newer; dependency installation will report an incompatible interpreter rather than installing another Python.

Keep the virtual environment outside the installed skill directory so skill updates do not remove it. The [requirements file](../scripts/requirements.txt) pins the two direct libraries, not Python itself. Transitive dependencies are resolved during installation. The adapter has been checked with Python 3.15.2, `mcp` 2.3.0 and `httpx` 0.29.0; that is a tested combination, not an interpreter requirement.

On macOS/Linux, replace `skill_root` with the absolute skill folder in a repo checkout or installed skill. Choose a new `runtime_root` for a fresh setup; preserve an existing environment until its replacement is verified.

```sh
skill_root="/absolute/path/to/firecrawl"
runtime_root="$HOME/.local/share/local-inference/firecrawl-studio"
python3 --version
python3 -m venv "$runtime_root/.venv"
"$runtime_root/.venv/bin/python" -m pip install -r "$skill_root/scripts/requirements.txt"
"$runtime_root/.venv/bin/python" "$skill_root/scripts/adapter.py" --help
```

On Windows PowerShell:

```powershell
$skillRoot = 'C:\absolute\path\to\firecrawl'
$runtimeRoot = Join-Path $env:LOCALAPPDATA 'local-inference\firecrawl-studio'
py -3 --version
py -3 -m venv "$runtimeRoot\.venv"
& "$runtimeRoot\.venv\Scripts\python.exe" -m pip install -r "$skillRoot\scripts\requirements.txt"
& "$runtimeRoot\.venv\Scripts\python.exe" "$skillRoot\scripts\adapter.py" --help
```

## Use an existing credential file

Pass the absolute path to the machine's existing Studio JSON credential file with `--config`. Keep it outside the repo and skill directory; do not copy real credentials into prompts, documentation, or MCP registration entries.

The adapter reads `base_url`, `api_key`, `cf_client_id`, `cf_client_secret`, and `mcps.firecrawl`. The required non-secret service descriptor is:

```json
{
  "base_url": "https://studio-inference.dukebrother.com",
  "mcps": {
    "firecrawl": {
      "api_path": "/firecrawl",
      "mcp_path": "/firecrawl/mcp"
    }
  }
}
```

This fragment is not a complete credential file: it deliberately omits the three secret fields. Preserve all unrelated existing fields. On macOS/Linux the adapter rejects credential files readable or writable by group/others; use owner-only permissions (`chmod 600 /absolute/path/to/studio.config.json`). On Windows, restrict access using the file's ACL; POSIX permission bits are not checked there.

## Register the stdio connection

Use `local-studio-firecrawl` as the MCP registration name. Configure the client to launch the virtual environment's **absolute Python executable**, with the adapter and credential file as separate arguments. For example, the server entry in a client that accepts JSON stdio definitions is:

```json
{
  "local-studio-firecrawl": {
    "command": "/absolute/runtime/.venv/bin/python",
    "args": [
      "/absolute/path/to/firecrawl/scripts/adapter.py",
      "--config",
      "/absolute/path/to/studio.config.json"
    ]
  }
}
```

Use `.venv\Scripts\python.exe` and JSON-escaped Windows paths on Windows. The enclosing config shape depends on the client; this is a server entry, not a complete Codex/Claude/OpenCode/Pi configuration. Prefer the client's supported MCP configuration command or tool, preserving other registrations. For T3-managed connections, use its MCP server management tool. Reuse an existing registration instead of adding a duplicate. If an equivalent adapter is already installed, keep that working connection until the bundled replacement passes verification.

This adapter is launched as a stdio subprocess, not as an HTTP server or daemon. MCP registration and credentials remain machine-specific; installing or updating the skill alone does not change an active registration. Refresh the MCP connection or start a fresh client session after changing its adapter path or source, so cached tool descriptions are reloaded.

## Verify without searching or scraping

Run the bundled verifier with the same virtual environment and credential file that the client will use:

```sh
"$runtime_root/.venv/bin/python" "$skill_root/scripts/verify.py" --config "/absolute/path/to/studio.config.json"
```

On Windows:

```powershell
& "$runtimeRoot\.venv\Scripts\python.exe" "$skillRoot\scripts\verify.py" --config 'C:\absolute\path\to\studio.config.json'
```

Success reports seven discovered tools, Studio health `ok`, and the current search provider/fallback fields. It makes one health call and no search, scrape, crawl or model calls. This proves stdio discovery and health, not actual search/scrape success or that an already-open client has refreshed its tool catalog.

Search should normally report `local-searxng`; Cloud fallback may remain enabled. During actual searches, inspect `source`, `provider` and `cloud_fallback` in each response. Neither search nor scrape guarantees local-only processing when automatic fallback is enabled.

If startup fails, check the absolute paths, environment dependencies, credential-file permissions and Studio availability. Do not print the credential file or raw authentication headers to diagnose it.
