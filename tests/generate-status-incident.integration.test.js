'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const repositoryRoot = path.join(__dirname, '..');
const generator = path.join(
  repositoryRoot,
  '.github',
  'scripts',
  'generate-status-incident.js',
);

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

test('CLI creates an incident and updates the same file when the issue is edited', (t) => {
  const temporaryDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'status-incident-'),
  );
  t.after(() => fs.rmSync(temporaryDirectory, { recursive: true, force: true }));

  const eventPath = path.join(temporaryDirectory, 'event.json');
  const outputDirectory = path.join(temporaryDirectory, 'issues');
  const outputPath = path.join(outputDirectory, '2026-12-21-issue-42.md');

  function runGenerator(eventIssue) {
    fs.writeFileSync(
      eventPath,
      JSON.stringify({ issue: eventIssue }),
      'utf8',
    );

    const result = spawnSync(
      process.execPath,
      [generator, eventPath, outputDirectory],
      { cwd: repositoryRoot, encoding: 'utf8' },
    );

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, outputPath);
    assert.equal(result.stderr, '');
    assert.ok(fs.existsSync(outputPath));
  }

  runGenerator(issue);

  const firstContent = fs.readFileSync(outputPath, 'utf8');
  assert.match(firstContent, /^date: 2026-12-21 09:10:11 UTC$/m);
  assert.match(firstContent, /\[Initial message\]\nThe public cluster is currently unavailable\./);
  assert.match(firstContent, /resolved: false/);

  runGenerator({
    ...issue,
    title: 'Public Kubernetes cluster outage',
    body: 'The cluster is unavailable. We have identified the cause and are working on a fix.',
  });

  const updatedContent = fs.readFileSync(outputPath, 'utf8');
  assert.notEqual(updatedContent, firstContent);
  assert.match(updatedContent, /^title: "Public Kubernetes cluster outage"$/m);
  assert.match(
    updatedContent,
    /\[Initial message\]\nThe cluster is unavailable\. We have identified the cause and are working on a fix\./,
  );
  assert.doesNotMatch(updatedContent, /The public cluster is currently unavailable/);
  assert.deepEqual(fs.readdirSync(outputDirectory), ['2026-12-21-issue-42.md']);
});
