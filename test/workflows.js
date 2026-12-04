#!/usr/bin/env node
"use strict";

const assert = require("assert");
const manifest = require("../site/workflows.js");

assert.strictEqual(manifest.length, 13, "unexpected workflow count");
assert.strictEqual(new Set(manifest.map((workflow) => workflow.id)).size, manifest.length, "duplicate workflow id");
const expectedGroups = ["validate", "create", "sign", "pqc", "convert"];
assert.deepStrictEqual([...new Set(manifest.map((workflow) => workflow.group))], expectedGroups, "workflow group order drifted");
for (const workflow of manifest) {
  assert.ok(workflow.label, `${workflow.id} has no label`);
  assert.ok(workflow.description, `${workflow.id} has no description`);
  assert.ok(workflow.needs, `${workflow.id} has no needs text`);
  assert.ok(Array.isArray(workflow.outputs), `${workflow.id} outputs must be an array`);
  assert.ok(workflow.outputs.every((output) => /^[A-Za-z0-9._-]+$/.test(output)), `${workflow.id} has an invalid output path`);
}
console.log(`All ${manifest.length} workflow manifest checks passed`);
