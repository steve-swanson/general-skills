"""Verify stdio discovery and Studio health; no search, scrape, crawl or model calls."""

import argparse
import asyncio
import json
import os
from pathlib import Path
import sys

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client


TOOLS = {
    'firecrawl_health', 'firecrawl_scrape', 'firecrawl_map', 'firecrawl_search',
    'firecrawl_crawl', 'firecrawl_crawl_status', 'firecrawl_cancel_crawl',
}


def unpack(result):
    if result.is_error:
        raise RuntimeError('The health tool returned an error')
    value = result.structured_content
    if value is None:
        value = json.loads(next(item.text for item in result.content if item.type == 'text'))
    if isinstance(value, dict) and set(value) == {'result'}:
        value = value['result']
    if not isinstance(value, dict):
        raise RuntimeError('Health response is not an object')
    return value


async def verify(config):
    params = StdioServerParameters(command=sys.executable, args=[
        str(Path(__file__).with_name('adapter.py')), '--config', str(Path(config).resolve()),
    ])
    with open(os.devnull, 'w') as stderr:
        async with stdio_client(params, errlog=stderr) as streams:
            async with ClientSession(*streams) as session:
                await session.initialize()
                names = {tool.name for tool in (await session.list_tools()).tools}
                if names != TOOLS:
                    raise RuntimeError('Tool discovery differs from the seven expected tools')
                health = unpack(await session.call_tool('firecrawl_health', {}))
                if health.get('status') != 'ok':
                    raise RuntimeError('Studio health status is not ok')
    # Print only selected operational fields, never the configuration or full response.
    return {
        'status': 'ok',
        'tools': sorted(names),
        'search_provider': health.get('search_provider'),
        'search_fallback': health.get('search_fallback'),
        'search_local_only': health.get('search_local_only'),
        'calls': {'health': 1, 'search': 0, 'scrape': 0, 'crawl': 0, 'model': 0},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config', required=True, help='Path to the existing Studio credential file')
    args = parser.parse_args()
    try:
        result = asyncio.run(asyncio.wait_for(verify(args.config), timeout=60))
    except Exception as exc:
        print(f'Verification failed ({type(exc).__name__}); check the credential path, permissions, connection and dependencies.', file=sys.stderr)
        return 1
    print(json.dumps(result, indent=2))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
