"""Offline adapter contracts; synthetic credentials only, no external requests."""

import asyncio
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import httpx
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from mcp.server.mcpserver.exceptions import ToolError


SCRIPTS = Path(__file__).resolve().parents[1] / 'skills/firecrawl/scripts'


def load(name):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / f'{name}.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


adapter = load('adapter')
verifier = load('verify')


class ConfigTests(unittest.TestCase):
    def config_file(self, root, **overrides):
        config = {
            'base_url': adapter.ORIGIN, 'api_key': 'synthetic-native-secret',
            'cf_client_id': 'synthetic-client', 'cf_client_secret': 'synthetic-cf-secret',
            'mcps': {'firecrawl': {'api_path': '/firecrawl', 'mcp_path': '/firecrawl/mcp'}},
        }
        config.update(overrides)
        path = Path(root) / 'studio.json'
        path.write_text(json.dumps(config), encoding='utf-8-sig')
        path.chmod(0o600)
        return path

    def test_existing_config_produces_expected_origin_and_auth_headers(self):
        with tempfile.TemporaryDirectory() as root:
            api = adapter.local_api(self.config_file(root))
            self.assertEqual(api.base, adapter.ORIGIN + '/firecrawl')
            self.assertEqual(api.headers, {
                'Authorization': 'Bearer synthetic-native-secret',
                'CF-Access-Client-Id': 'synthetic-client',
                'CF-Access-Client-Secret': 'synthetic-cf-secret',
            })

    def test_wrong_origin_or_service_descriptor_is_rejected(self):
        with tempfile.TemporaryDirectory() as root:
            for fields in ({'base_url': 'https://example.com'}, {'mcps': {'firecrawl': {}}}):
                with self.subTest(fields=fields), self.assertRaises(ValueError):
                    adapter.local_api(self.config_file(root, **fields))

    @unittest.skipIf(os.name == 'nt', 'Windows uses ACLs rather than POSIX mode bits')
    def test_shared_credentials_are_rejected(self):
        with tempfile.TemporaryDirectory() as root:
            path = self.config_file(root)
            path.chmod(0o644)
            with self.assertRaisesRegex(ValueError, 'owner-only'):
                adapter.local_api(path)

    def test_cli_help_needs_no_credentials_and_startup_error_hides_config(self):
        help_result = subprocess.run([sys.executable, str(SCRIPTS / 'adapter.py'), '--help'], capture_output=True, text=True)
        self.assertEqual(help_result.returncode, 0, help_result.stderr)
        with tempfile.TemporaryDirectory() as root:
            path = self.config_file(root, base_url='https://example.com/synthetic-secret')
            result = subprocess.run([sys.executable, str(SCRIPTS / 'adapter.py'), '--config', str(path)], capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual(result.stdout, '')
            self.assertIn('Cannot load protected Studio Firecrawl configuration', result.stderr)
            self.assertNotIn('synthetic-', result.stderr)


class AdapterTests(unittest.IsolatedAsyncioTestCase):
    async def test_tools_forward_arguments_and_preserve_provider_metadata(self):
        calls = []
        payload = {'success': True, 'source': 'local-searxng', 'cloud_fallback': False, 'data': {'web': [{'url': 'https://example.com'}]}}

        class FakeAPI:
            async def request(self, method, path, data=None):
                calls.append((method, path, data))
                return payload

        server = adapter.build_server(FakeAPI)
        cases = [
            ('firecrawl_health', {}, ('GET', '/health', None)),
            ('firecrawl_search', {'query': 'example', 'limit': 2}, ('POST', '/v2/search', {'query': 'example', 'limit': 2})),
            ('firecrawl_scrape', {'url': 'https://example.com'}, ('POST', '/v2/scrape', {'url': 'https://example.com', 'formats': ['markdown'], 'onlyMainContent': True})),
            ('firecrawl_map', {'url': 'https://example.com', 'search': 'docs', 'limit': 5}, ('POST', '/v2/map', {'url': 'https://example.com', 'search': 'docs', 'limit': 5})),
            ('firecrawl_crawl', {'url': 'https://example.com', 'limit': 3, 'max_depth': 1}, ('POST', '/v2/crawl', {'url': 'https://example.com', 'limit': 3, 'maxDiscoveryDepth': 1})),
            ('firecrawl_crawl_status', {'job_id': 'job-123'}, ('GET', '/v2/crawl/job-123', None)),
            ('firecrawl_cancel_crawl', {'job_id': 'job-123'}, ('DELETE', '/v2/crawl/job-123', None)),
        ]
        for name, args, expected in cases:
            with self.subTest(tool=name):
                self.assertEqual(verifier.unpack(await server.call_tool(name, args)), payload)
                self.assertEqual(calls[-1], expected)
        for job in ('../health', 'job?secret', '', 'x' * 81):
            with self.subTest(job=job), self.assertRaises(ToolError):
                adapter.job_path(job)

    async def test_http_transport_preserves_results_and_redacts_failures(self):
        client_type = httpx.AsyncClient
        secret = 'synthetic-transport-secret'
        requests = []

        def handler(request):
            requests.append(request)
            if request.url.path == '/timeout':
                raise httpx.ReadTimeout(secret)
            if request.url.path == '/denied':
                return httpx.Response(403, text=secret)
            if request.url.path == '/redirect':
                return httpx.Response(302, headers={'Location': 'https://example.com/should-not-follow'})
            return httpx.Response(200, json={'source': 'firecrawl-cloud', 'cloud_fallback': True})

        def client(**kwargs):
            self.assertFalse(kwargs['trust_env'])
            self.assertFalse(kwargs['follow_redirects'])
            return client_type(transport=httpx.MockTransport(handler), **kwargs)

        with patch.object(adapter.httpx, 'AsyncClient', client):
            api = adapter.API('https://example.com', {'Authorization': 'Bearer ' + secret})
            self.assertEqual(await api.request('POST', '/search', {'query': 'test'}), {'source': 'firecrawl-cloud', 'cloud_fallback': True})
            self.assertEqual(json.loads(requests[0].content), {'query': 'test'})
            for route in ('/denied', '/timeout', '/redirect'):
                with self.subTest(route=route), self.assertRaises(ToolError) as error:
                    await api.request('GET', route)
                self.assertNotIn(secret, str(error.exception))
        self.assertEqual(len(requests), 4)

    async def test_stdio_discovery_and_health_verifier_without_network(self):
        # Exercise the real subprocess transport and client, replacing only Studio HTTP.
        program = '''
import sys
sys.path.insert(0, sys.argv[1])
import adapter
class FakeAPI:
    async def request(self, method, path, data=None):
        if (method, path) != ('GET', '/health'):
            raise RuntimeError('Only health is permitted in this test')
        return {'status': 'ok', 'search_provider': 'local-searxng', 'search_fallback': 'auto', 'search_local_only': False}
adapter.build_server(FakeAPI).run('stdio')
'''
        params = StdioServerParameters(command=sys.executable, args=['-c', program, str(SCRIPTS)])
        with open(os.devnull, 'w') as stderr:
            async with stdio_client(params, errlog=stderr) as streams:
                async with ClientSession(*streams) as session:
                    init = await session.initialize()
                    tools = (await session.list_tools()).tools
                    self.assertEqual({tool.name for tool in tools}, verifier.TOOLS)
                    search = next(tool for tool in tools if tool.name == 'firecrawl_search')
                    self.assertIn('SearXNG', search.description)
                    self.assertIn('fallback', search.description)
                    self.assertIn('SearXNG', init.instructions)
                    self.assertIn('Cloud fallback consumes account usage', init.instructions)
                    health = verifier.unpack(await session.call_tool('firecrawl_health', {}))
                    self.assertEqual(health['search_provider'], 'local-searxng')
                    with patch.object(verifier, 'StdioServerParameters', return_value=params):
                        summary = await verifier.verify('/unused-synthetic-config')
                    self.assertEqual(summary['status'], 'ok')
                    self.assertEqual(summary['calls'], {'health': 1, 'search': 0, 'scrape': 0, 'crawl': 0, 'model': 0})


if __name__ == '__main__':
    unittest.main()
