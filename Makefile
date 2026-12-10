OMARCHY_SHELL ?= /usr/share/omarchy/shell
PLUGIN_ID     := audryus.audio
PLUGIN_DIR    := $(HOME)/.config/omarchy/plugins/$(PLUGIN_ID)

# Install: symlink this folder into the shell's plugin dir so edits reload live.
# Refuses a real directory there (e.g. from `omarchy plugin add`): ln would
# otherwise drop the link *inside* it. Remove that copy first.
install:
	@if [ -e $(PLUGIN_DIR) ] && [ ! -L $(PLUGIN_DIR) ]; then \
	  echo "$(PLUGIN_DIR) is a real directory; run: omarchy plugin remove $(PLUGIN_ID)" >&2; exit 1; fi
	ln -sfn $(CURDIR) $(PLUGIN_DIR)

uninstall:
	@if [ -e $(PLUGIN_DIR) ] && [ ! -L $(PLUGIN_DIR) ]; then \
	  echo "$(PLUGIN_DIR) is not a symlink; leaving it alone" >&2; exit 1; fi
	rm -f $(PLUGIN_DIR)

# Swap this clone into omarchy.audio's bar slot (the shell copies the slot's
# settings); `disable` puts the built-in back in the same place.
enable:
	omarchy plugin enable $(PLUGIN_ID)

disable:
	omarchy plugin disable $(PLUGIN_ID)

# Dev-only symlinks so qs/the editor resolve "import qs.Commons" / "qs.Ui".
# Not committed (the plugin validator rejects symlinks); inside Omarchy the
# shell provides these imports itself.
links:
	ln -sfn $(OMARCHY_SHELL)/Commons Commons
	ln -sfn $(OMARCHY_SHELL)/Ui Ui
	mkdir -p qs
	ln -sfn $(OMARCHY_SHELL) qs/shell

unlinks:
	rm -f Commons Ui qs/shell
	rmdir qs 2>/dev/null || true

# Render the widget on a strip of bar with the current theme.
run: unlinks
	omarchy agent look plugin .

test:
	node --test tests/*.test.js

validate: unlinks
	omarchy plugin validate .

rescan:
	omarchy-shell shell rescanPlugins

restart:
	omarchy restart shell

.PHONY: install uninstall enable disable links unlinks run test validate rescan restart
