'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { renderIncident, getSupportedServices } = require('../.github/scripts/generate-status-incident');

const config = fs.readFileSync(path.join(__dirname, '..', 'config.yml'), 'utf8');
const issue = {
  number: 42,
  title: 'Public Kubernetes cluster unavailable',
  body: 'The public cluster is currently unavailable.\n\nWe are investigating.',
  created_at: '2026-12-21T09:10:11Z',
  html_url: 'https://github.com/jenkins-infra/status/issues/42',
  labels: [
    { name: 'status:incident' },
    { name: 'severity:down' },
    { name: 'service:publick8s' },
  ],
};

test('reads supported services from config.yml', () => {
  const services = getSupportedServices(config);
  assert.ok(services.has('publick8s'));
  assert.ok(services.has('updates.jenkins.io'));
});

test('generates a valid unresolved status entry', () => {
  const result = renderIncident(issue, config);
  assert.equal(result.filename, '2026-12-21-issue-42.md');
  assert.match(result.content, /^---\ntitle: "Public Kubernetes cluster unavailable"\ndate: 2026-12-21 09:10:11 UTC\nresolved: false\nseverity: down\naffected:\n  - "publick8s"\nsection: issue\n---/);
  assert.match(result.content, /\[Initial message\]\nThe public cluster is currently unavailable\./);
  assert.match(result.content, /\[GitHub issue\]\(https:\/\/github.com\/jenkins-infra\/status\/issues\/42\)/);
});

test('sorts and deduplicates affected services', () => {
  const result = renderIncident({
    ...issue,
    labels: [...issue.labels, { name: 'service:updates.jenkins.io' }, { name: 'service:publick8s' }],
  }, config);
  assert.match(result.content, /affected:\n  - "publick8s"\n  - "updates\.jenkins\.io"/);
});

test('rejects ordinary issues', () => {
  assert.throws(() => renderIncident({ ...issue, labels: [] }, config), /not opted in/);
});

test('requires exactly one supported severity', () => {
  assert.throws(() => renderIncident({ ...issue, labels: issue.labels.filter((label) => !label.name.startsWith('severity:')) }, config), /exactly one severity/);
  assert.throws(() => renderIncident({ ...issue, labels: issue.labels.map((label) => label.name.startsWith('severity:') ? { name: 'severity:critical' } : label) }, config), /Unsupported severity/);
});

test('rejects unknown services', () => {
  assert.throws(() => renderIncident({
    ...issue,
    labels: [...issue.labels.filter((label) => !label.name.startsWith('service:')), { name: 'service:unknown.example' }],
  }, config), /Unsupported service/);
});

test('requires a non-empty issue description', () => {
  assert.throws(() => renderIncident({ ...issue, body: '  ' }, config), /non-empty description/);
});

test('escapes YAML title strings', () => {
  const result = renderIncident({ ...issue, title: 'Issue: "broken" \\ service' }, config);
  assert.match(result.content, /^title: "Issue: \\\"broken\\\" \\\\ service"$/m);
});
