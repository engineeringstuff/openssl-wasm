## Summary

Describe the change and the user-visible behavior.

## Verification

- [ ] `npm test` passes (or I documented which checks could not run).
- [ ] I ran `npm run test:esm` and relevant browser tests when glue/build changed.
- [ ] I ran `npm run preflight` when build, artifact, or release behavior changed.
- [ ] I updated tests, documentation, and `CHANGELOG.md` where needed.

## Release and security

- [ ] This does not force-move a published tag or reuse a published npm version.
- [ ] This does not add secrets, private keys, `node_modules/`, or generated
      tarballs.
- [ ] Security-sensitive changes follow [`SECURITY.md`](../SECURITY.md).
- [ ] I did not add a GitHub Actions workflow without an explicit project
      decision.
