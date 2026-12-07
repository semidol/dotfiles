# Pi

Personal Pi configuration: settings, package declarations, custom themes,
skills and extensions.

## Setup

The VM bootstrap configures Pi automatically:

```sh
~/dotfiles/lima/bootstrap-dotfiles.sh
```

To configure only Pi:

```sh
mkdir -p ~/.pi/agent
cp ~/dotfiles/pi/settings.json ~/.pi/agent/settings.json
cp ~/dotfiles/pi/compact-tools.json ~/.pi/agent/compact-tools.json
rm -rf ~/.pi/agent/themes
ln -sfn ~/dotfiles/pi/themes ~/.pi/agent/themes
rm -rf ~/.pi/agent/skills
ln -sfn ~/dotfiles/pi/skills ~/.pi/agent/skills
mkdir -p ~/.pi/agent/extensions
for extension in ~/dotfiles/pi/extensions/*.ts; do
  ln -sf "$extension" ~/.pi/agent/extensions/$(basename "$extension")
done
pi update --extensions
```

Only selected configuration entries are linked or copied into the application
directory. The rest of `~/.pi/agent` remains writable runtime state.

- `settings.json` is **copied**, because Pi rewrites it at runtime. After
  changing settings through `/settings`, copy them back into this directory to
  save the changes.
- `compact-tools.json` is **copied** for the same reason: `/compact-tools`
  saves the selected style into it. It keeps compact tool rows while leaving
  Pi's native thinking display and working indicator (`thinking: false`,
  `working: false`).
- `themes/` is **symlinked**, so theme edits immediately live in the repo. Use
  `/reload` after changes if needed.
- `skills/` contains Pi's personal skills, available as `/skill:<name>`; run
  `/reload` after adding or changing a skill.
- `extensions/` contains Pi extensions and is linked one file at a time, so
  extensions that exist only on one machine can live in
  `~/.pi/agent/extensions` next to them. `context-tokens.ts` replaces the
  footer's context percentage with token counts (`18k/500k`); it is a port of
  Pi's built-in footer, so check it when a new Pi version changes
  `dist/modes/interactive/components/footer.js`. Run `/reload` after changes.
- Packages are declared in `settings.json`; `pi update --extensions` installs
  or reconciles them. Their npm files and `node_modules` are not tracked.

Credentials in `auth.json`, sessions, caches and other runtime files stay out
of the repository.
