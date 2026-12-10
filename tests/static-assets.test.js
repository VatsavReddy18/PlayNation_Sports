import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { createApplication } from '../server.mjs';

const routes = ['/', '/app', '/login', '/signup', '/discover', '/tournaments/test-event', '/live', '/rankings', '/courts', '/dashboard', '/host', '/profile', '/host/register', '/__not_found__'];
const projectRoot = new URL('../', import.meta.url);

describe('all served HTML pages load their local assets', () => {
  let directory;
  let app;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'playnation-static-assets-'));
    app = createApplication({ dbPath: join(directory, 'test.sqlite') });
  });

  afterAll(async () => {
    app?.close();
    await rm(directory, { recursive: true, force: true });
  });

  test('each local script, stylesheet, and module import returns the right content type', async () => {
    const assets = new Map();
    for (const route of routes) {
      const page = await request(app.server).get(route);
      expect([200,404]).toContain(page.status);
      expect(page.headers['content-type']).toMatch(/text\/html/);
      const refs = [...page.text.matchAll(/<(?:script)[^>]*src=["']([^"']+)["'][^>]*>|<link[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>|<img[^>]*src=["']([^"']+)["'][^>]*>/gi)];
      for (const match of refs) {
        const ref = match[1] || match[2] || match[3];
        if (ref.startsWith('/') && !ref.startsWith('//')) assets.set(ref, 'page reference');
      }
    }

    const visited = new Set();
    while (assets.size) {
      const [assetPath] = assets.keys();
      assets.delete(assetPath);
      if (visited.has(assetPath)) continue;
      visited.add(assetPath);
      const response = await request(app.server).get(assetPath);
      expect(response.status).toBe(200);
      if (assetPath.endsWith('.css')) expect(response.headers['content-type']).toMatch(/text\/css/);
      if (assetPath.endsWith('.webp')) {
        expect(response.headers['content-type']).toMatch(/image\/webp/);
        expect(response.body.length).toBeGreaterThan(10_000);
      }
      if (assetPath.endsWith('.js')) {
        expect(response.headers['content-type']).toMatch(/javascript/);
        const sourcePath = new URL(`.${assetPath}`, projectRoot);
        const source = await readFile(sourcePath, 'utf8');
        for (const match of source.matchAll(/(?:from\s*|import\s*)["']([^"']+)["']/g)) {
          const specifier = match[1];
          if (!specifier.startsWith('.') && !specifier.startsWith('/')) continue;
          const child = specifier.startsWith('/') ? specifier : new URL(specifier, sourcePath).pathname;
          if (child.startsWith('/playnation_all_in_one_app/components/')) assets.set(child, 'module import');
        }
      }
    }
  }, 15_000);
});
