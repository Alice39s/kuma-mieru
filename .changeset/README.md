# Web releases

Run `bun run changeset` from the repository root. Select `@kuma-mieru/web`, choose the version bump and describe what changes for operators. Commit the Markdown entry with the feature.

1. Review the plan with `bun run changeset status --since=origin/main`.
2. Run `bun run version:packages`, then `bun install`. Check the generated changelog and the web package version. Commit the version change separately.
3. Put release copy in `.github/release-notes/vX.Y.Z.md` and screenshots in `docs/releases/vX.Y.Z/`. Commit the files before generating the preview.
4. Run `bun run release:notes -- --version X.Y.Z --from vPREVIOUS --to HEAD`. Check the images, upgrade instructions and version.
5. Sign the annotated version tag at the reviewed commit and push the tag and main branch together. A change to `apps/web/package.json` on main triggers the image and GitHub Release workflows.

Changesets versions the private web app. GitHub Actions publishes the release and the container images.
