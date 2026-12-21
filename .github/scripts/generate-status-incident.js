#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const STATUS_LABEL = 'status:incident';
const SEVERITIES = new Set(['down', 'disrupted', 'notice']);

function fail(message) {
  throw new Error(message);
}

function getSupportedServices(config) {
  const systemsStart = config.search(/^  systems:\s*$/m);
  if (systemsStart < 0) {
    fail('Could not find params.systems in config.yml');
  }

  const remainder = config.slice(systemsStart);
  const systemsEnd = remainder.search(/^  # What date format/m);
  const systems = systemsEnd < 0 ? remainder : remainder.slice(0, systemsEnd);
  return new Set([...systems.matchAll(/^    - name:\s*([^\s#]+)\s*$/gm)].map((match) => match[1]));
}

function renderIncident(issue, config) {
  if (!issue || !Number.isInteger(issue.number) || issue.number < 1) {
    fail('Issue payload is missing a valid issue number');
  }
  if (!issue.title || !issue.title.trim()) {
    fail(`Issue #${issue.number} has an empty title`);
  }

  const labels = (issue.labels || []).map((label) => typeof label === 'string' ? label : label.name);
  if (!labels.includes(STATUS_LABEL)) {
    fail(`Issue #${issue.number} is not opted in with the ${STATUS_LABEL} label`);
  }

  const severityLabels = labels.filter((label) => label.startsWith('severity:'));
  if (severityLabels.length !== 1) {
    fail(`Issue #${issue.number} must have exactly one severity:* label`);
  }
  const severity = severityLabels[0].slice('severity:'.length);
  if (!SEVERITIES.has(severity)) {
    fail(`Unsupported severity '${severity}'. Expected one of: ${[...SEVERITIES].join(', ')}`);
  }

  const serviceLabels = labels.filter((label) => label.startsWith('service:'));
  if (serviceLabels.length === 0) {
    fail(`Issue #${issue.number} must have at least one service:* label`);
  }
  const supportedServices = getSupportedServices(config);
  const services = [...new Set(serviceLabels.map((label) => label.slice('service:'.length)))].sort();
  for (const service of services) {
    if (!service || !supportedServices.has(service)) {
      fail(`Unsupported service '${service}'. Service labels must match a system in config.yml`);
    }
  }

  if (!issue.created_at || Number.isNaN(Date.parse(issue.created_at))) {
    fail(`Issue #${issue.number} has an invalid created_at timestamp`);
  }
  if (!issue.html_url) {
    fail(`Issue #${issue.number} is missing its GitHub URL`);
  }
  if (!issue.body || !issue.body.trim()) {
    fail(`Issue #${issue.number} must have a non-empty description`);
  }

  const createdAt = new Date(issue.created_at);
  // Match the date format documented by the status repository README.
  const date = `${createdAt.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
  const day = date.slice(0, 10);
  const frontMatter = [
    '---',
    `title: ${JSON.stringify(issue.title.trim())}`,
    `date: ${date}`,
    'resolved: false',
    `severity: ${severity}`,
    'affected:',
    ...services.map((service) => `  - ${JSON.stringify(service)}`),
    'section: issue',
    '---',
    '',
    '[Initial message]',
    issue.body.trim(),
    '',
    `[GitHub issue](${issue.html_url})`,
    '',
  ];

  return {
    filename: `${day}-issue-${issue.number}.md`,
    content: frontMatter.join('\n'),
  };
}

function main() {
  const [eventPath, outputDirectory] = process.argv.slice(2);
  if (!eventPath || !outputDirectory) {
    fail('Usage: generate-status-incident.js <github-event.json> <output-directory>');
  }

  const event = JSON.parse(fs.readFileSync(eventPath, 'utf8'));
  const config = fs.readFileSync(path.resolve('config.yml'), 'utf8');
  const generated = renderIncident(event.issue, config);
  fs.mkdirSync(outputDirectory, { recursive: true });
  const outputPath = path.join(outputDirectory, generated.filename);
  fs.writeFileSync(outputPath, generated.content, 'utf8');
  process.stdout.write(outputPath);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`ERROR: ${error.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { getSupportedServices, renderIncident };
